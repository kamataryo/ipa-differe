# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["torch", "transformers", "numpy", "onnx", "onnxruntime", "onnxscript"]
#
# [tool.uv]
# exclude-newer = "2026-11-13T00:00:00Z"
# ///
"""モデルを ONNX（int8）に変換し、録音で PyTorch 版と認識結果を比べる。

    uv run verify/export_onnx.py fr recordings/*.m4a
"""

import argparse
import hashlib
import json
import shutil
import subprocess
from pathlib import Path

import numpy as np
import onnxruntime as ort
import torch
from onnxruntime.quantization import QuantType, quantize_dynamic
from transformers import AutoModelForCTC
from transformers.utils import cached_file

ROOT = Path(__file__).resolve().parent.parent
PART_SIZE = 20 * 1024 * 1024


def load_audio(path: Path) -> np.ndarray:
    cmd = ["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", "16000", "-f", "f32le", "-"]
    return np.frombuffer(subprocess.run(cmd, check=True, capture_output=True).stdout, dtype=np.float32)


class Logits(torch.nn.Module):
    def __init__(self, model):
        super().__init__()
        self.model = model

    def forward(self, audio):
        return self.model(audio).logits


def collapse(logits: np.ndarray) -> list[int]:
    ids = logits[0].argmax(-1)
    return ids[np.insert(ids[1:] != ids[:-1], 0, True)].tolist()


def publish(model: Path, lang: str, vocab: str) -> None:
    """配信用に分ける。Cloudflare の静的配信は 1 ファイル 25 MiB までなので"""
    out = ROOT / "public" / "models" / lang
    shutil.rmtree(out, ignore_errors=True)
    (out / "parts").mkdir(parents=True)
    data = model.read_bytes()
    name = hashlib.sha256(data).hexdigest()[:12]
    parts = [f"parts/{name}.{i}" for i in range(-(-len(data) // PART_SIZE))]
    for i, part in enumerate(parts):
        (out / part).write_bytes(data[i * PART_SIZE : (i + 1) * PART_SIZE])
    (out / "model.json").write_text(json.dumps({"size": len(data), "parts": parts, "vocab": json.loads(vocab)}))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("lang")
    parser.add_argument("audio", type=Path, nargs="*")
    args = parser.parse_args()

    profile = json.loads((ROOT / "profiles" / f"{args.lang}.json").read_text())
    out = ROOT / "models" / args.lang
    out.mkdir(parents=True, exist_ok=True)
    fp32, int8 = out / "model.onnx", out / "model.int8.onnx"

    model = Logits(AutoModelForCTC.from_pretrained(profile["model"], attn_implementation="eager")).eval()
    torch.onnx.export(
        model, (torch.randn(1, 32_000),), str(fp32), dynamo=False, opset_version=17,
        input_names=["audio"], output_names=["logits"],
        dynamic_axes={"audio": {1: "samples"}, "logits": {1: "frames"}},
    )
    # チャネル単位にして出力層を外さないと、認識される音が数 % 変わる
    quantize_dynamic(
        fp32, int8, weight_type=QuantType.QInt8, per_channel=True,
        op_types_to_quantize=["MatMul"], nodes_to_exclude=["/model/lm_head/MatMul"],
    )
    publish(int8, args.lang, Path(cached_file(profile["model"], "vocab.json")).read_text())
    for path in (fp32, int8):
        print(f"{path.name}: {path.stat().st_size / 1e6:.0f} MB")

    sessions = {p.name: ort.InferenceSession(str(p)) for p in (fp32, int8)}
    for path in args.audio:
        audio = load_audio(path)
        audio = ((audio - audio.mean()) / np.sqrt(audio.var() + 1e-7))[None]
        with torch.no_grad():
            expected = model(torch.from_numpy(audio)).numpy()
        for name, session in sessions.items():
            actual = session.run(None, {"audio": audio})[0]
            same = (actual.argmax(-1) == expected.argmax(-1)).mean()
            print(
                f"{path.name} {name}: 最大差 {np.abs(actual - expected).max():.4f} / "
                f"フレーム一致 {same:.2%} / 音素列一致 {collapse(actual) == collapse(expected)}"
            )


if __name__ == "__main__":
    main()

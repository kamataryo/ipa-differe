import * as ort from 'onnxruntime-web/wasm'
import mjsUrl from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url'
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'

// 並列処理の子ワーカーは、このファイルではなく mjs から起動させる。まとめてビルドすると、子がここの onmessage まで実行して固まる
ort.env.wasm.wasmPaths = { mjs: new URL(mjsUrl, import.meta.url).href, wasm: new URL(wasmUrl, import.meta.url).href }

// ONNX Runtime は上限 4 GB の共有メモリを予約する。iOS では失敗するので、取れる大きさまで上限を下げる
const NativeMemory = WebAssembly.Memory
WebAssembly.Memory = new Proxy(NativeMemory, {
  construct(_, [descriptor]: [WebAssembly.MemoryDescriptor]) {
    for (let maximum = descriptor.maximum; ; maximum = maximum! / 2) {
      try {
        return new NativeMemory({ ...descriptor, maximum })
      } catch (error) {
        // 512 MB より小さいと、モデルが入らない
        if (!descriptor.shared || !maximum || maximum <= 8192) throw error
      }
    }
  },
})

let session: ort.InferenceSession

/** 音声を平均 0・分散 1 にそろえる（学習時の前処理と同じ） */
const standardize = (audio: Float32Array) => {
  const mean = audio.reduce((sum, x) => sum + x, 0) / audio.length
  const variance = audio.reduce((sum, x) => sum + (x - mean) ** 2, 0) / audio.length
  return audio.map((x) => (x - mean) / Math.sqrt(variance + 1e-7))
}

const recognize = async (audio: Float32Array) => {
  const tensor = new ort.Tensor('float32', standardize(audio), [1, audio.length])
  const { logits } = await session.run({ audio: tensor })
  const [, frames, size] = logits.dims
  const data = logits.data as Float32Array
  return Array.from({ length: frames }, (_, f) => {
    const row = data.subarray(f * size, (f + 1) * size)
    return row.indexOf(Math.max(...row))
  })
}

onmessage = async ({ data }: MessageEvent<{ model: Uint8Array } | { audio: Float32Array }>) => {
  try {
    if ('model' in data) {
      session = await ort.InferenceSession.create(data.model, { executionProviders: ['wasm'] })
      postMessage({ ids: [] })
    } else {
      postMessage({ ids: await recognize(data.audio) })
    }
  } catch (error) {
    postMessage({ error: String(error) })
  }
}

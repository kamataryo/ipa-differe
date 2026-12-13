# IPA différé

フランス語の音読を録音し、手本の IPA と音素ごとに比べるアプリ。認識も IPA の生成もブラウザの中で行い、録音は端末の外に出しません。

名前は「IPA の diff」と、*en différé*（録音で）を掛けたものです。

## 開発

```sh
pnpm install
uv run verify/export_onnx.py fr   # モデルを変換して public/models/ に置く（初回だけ。ffmpeg は録音と比べるときだけ必要）
pnpm dev
pnpm test
```

- `cards/fr/*.txt`：カード。文章だけを書けば、IPA は espeak-ng が作る。開くたびに無作為に1枚出る
- `profiles/fr.json`：言語ごとの設定（モデル、同じとみなす音、リエゾンの規則、読み誤る語の発音、集計の項目）
- `profiles/fr.phones.json`：音素の説明

IPA は `‿z` が必ずするリエゾン、`(‿z)` がしてもよいリエゾン、`(ə)` が読んでも読まなくてもよい音です。

### 分かっている制限

- 「Aujourd'hui」で始まる文は、モデルが文全体を誤認識する
- アンシェヌマンは音素が変わらないので、できたかどうかは判定しない
- h ミュエの前でリエゾンを忘れても、モデルが補って聞き、見逃すことがある（合成音声では20回中12回）

### 画像

アイコンは `public/icon.svg`、OGP は `scripts/images.ts` が描く SVG が元。直したら `node scripts/images.ts` で PNG を作り直す（macOS と Google Chrome が必要）。

## 公開

Cloudflare Workers の静的配信を使う。モデルはリポジトリに入れていないので、変換済みの手元から公開する。

```sh
pnpm run deploy
```

## ライセンス

GPL-3.0-or-later（[eSpeak NG](https://github.com/espeak-ng/espeak-ng) を組み込んでいるため）。

音素認識モデルは [Cnam-LMSSC/wav2vec2-french-phonemizer](https://huggingface.co/Cnam-LMSSC/wav2vec2-french-phonemizer)（MIT）を変換したもので、元になった [facebook/wav2vec2-base-fr-voxpopuli-v2](https://huggingface.co/facebook/wav2vec2-base-fr-voxpopuli-v2) は CC BY-NC 4.0 です。モデルは非商用でだけ使えます。詳しくは [public/licenses.txt](public/licenses.txt)。

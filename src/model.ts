type Manifest = { size: number; parts: string[]; vocab: Record<string, number> }

const CACHE = 'ipa-differe:models'

/** 分割して置いたモデルを集める。一度読んだ分は端末に残し、次からは通信しない */
export const loadModel = async (base: URL, onProgress: (loaded: number, size: number) => void) => {
  const { size, parts, vocab }: Manifest = await fetch(new URL('model.json', base)).then((r) => r.json())
  const urls = parts.map((part) => new URL(part, base).href)
  const cache = 'caches' in globalThis ? await caches.open(CACHE) : undefined
  // 古いモデルを消す
  for (const { url } of (await cache?.keys()) ?? []) {
    if (url.startsWith(base.href) && !urls.includes(url)) await cache!.delete(url)
  }

  const model = new Uint8Array(size)
  let offset = 0
  // メモリを抑えるため、1つずつ読む
  for (const url of urls) {
    const cached = await cache?.match(url)
    const response = cached ?? (await fetch(url))
    if (!response.ok || !response.body) throw new Error(`モデルを読み込めませんでした（${response.status}）`)
    const start = offset
    const reader = response.body.getReader()
    for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
      model.set(chunk.value, offset)
      offset += chunk.value.length
      if (!cached) onProgress(offset, size)
    }
    // 空き容量が足りなければ残さないだけで、続ける
    if (!cached) await cache?.put(url, new Response(model.slice(start, offset))).catch(() => {})
  }
  if (offset !== size) throw new Error('モデルの読み込みが途中で切れました。再読み込みしてください')
  return { model, vocab }
}

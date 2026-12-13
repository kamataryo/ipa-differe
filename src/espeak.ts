import ESpeakNg from 'espeak-ng'

export type Espeak = (text: string, lang: string) => Promise<string[]>

/**
 * 句ごとに IPA を返す。空行で区切れば、必ず別の句になる。
 * コマンドライン版をそのまま呼ぶので、呼ぶたびに 32 MB を確保する。スマホでは、まとめて呼ばないとメモリが足りなくなる
 */
export const createEspeak = (wasm: WebAssembly.Module): Espeak => async (text, lang) => {
  const espeak = await ESpeakNg({
    instantiateWasm: (imports: WebAssembly.Imports, done: (instance: WebAssembly.Instance) => void) => {
      WebAssembly.instantiate(wasm, imports).then(done)
      return {}
    },
    print: () => {},
    printErr: () => {},
    arguments: ['--phonout', 'ipa.txt', '-q', '-b', '1', '--ipa', '-v', lang, text],
  })
  const output: string = espeak.FS.readFile('ipa.txt', { encoding: 'utf8' })
  return output
    .replace(/\([^)]*\)|[ˈˌ-]/g, '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
}

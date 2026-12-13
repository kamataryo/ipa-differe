import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createEspeak } from './espeak.ts'
import { createPhonemizer, splitSentences, splitWords } from './phonemize.ts'

const root = new URL('../', import.meta.url)
const profile = JSON.parse(readFileSync(new URL('profiles/fr.json', root), 'utf8'))
const wasm = readFileSync(new URL('node_modules/espeak-ng/dist/espeak-ng.wasm', root))
const phonemize = createPhonemizer(createEspeak(await WebAssembly.compile(wasm)), profile)
const ipa = async (text: string) => (await phonemize([text]))[0].ipa.join(' ')

test('文と語に分ける', () => {
  assert.deepEqual(splitSentences('Il dort. « Viens ! » Elle part.\nM. Girard rit ?'), [
    'Il dort.', '« Viens ! »', 'Elle part.', 'M. Girard rit ?',
  ])
  assert.deepEqual(splitWords('Où vas-tu ? « Ici ! »'), ['Où', 'vas-tu ?', '« Ici ! »'])
})

test('必ずするリエゾンと、してもよいリエゾン', async () => {
  assert.equal(await ipa('Ils habitent dans une maison.'), 'il‿z abit(ə) dɑ̃‿z yn(ə) mɛzɔ̃')
  assert.equal(await ipa('Les enfants arrivent.'), 'le‿z ɑ̃fɑ̃(‿z) aʁiv(ə)')
  assert.equal(await ipa('un grand homme'), 'œ̃ ɡʁɑ̃‿t ɔm(ə)')
  assert.equal(await ipa('Les héros aiment les hôtels.'), 'le eʁo(‿z) ɛm(ə) le‿z otɛl')
})

test('つながって出力される語も分ける', async () => {
  assert.equal(await ipa('tout le monde'), 'tu lə mɔ̃d(ə)')
})

test('espeak が読み誤る語を直す', async () => {
  assert.equal(await ipa('Les écoles ferment.'), 'le‿z ekol(ə) fɛʁm(ə)')
  assert.equal(await ipa('Les lumières s’éteignent à Cologne.'), 'le lymjɛʁ(ə) setɛɲ(ə)(‿t) a kolɔɲ(ə)')
  assert.equal(await ipa('Ils jouent au parc.'), 'il ʒu(‿t) o paʁk')
})

test('カードのすべての語に IPA が付く', async () => {
  const dir = new URL('cards/fr/', root)
  for (const file of readdirSync(dir)) {
    for (const line of await phonemize(splitSentences(readFileSync(new URL(file, dir), 'utf8')))) {
      assert.ok(line.ipa.every(Boolean), `${line.words.join(' ')} / ${line.ipa.join(' ')}`)
      if (process.env.SHOW) console.log(JSON.stringify(['CARD', file, line]))
    }
  }
})

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createEspeak } from './espeak.ts'

const wasm = readFileSync(new URL('../node_modules/espeak-ng/dist/espeak-ng.wasm', import.meta.url))
const espeak = createEspeak(await WebAssembly.compile(wasm))
const plain = (s: string) => s.normalize('NFD').replace(/\s/g, '')

// 新しい版の espeak-ng（Python）で得た結果
const expected = {
  'Samedi matin, les enfants arrivent chez leurs grands-parents.': 'samdi matɛ̃ lez ɑ̃fɑ̃z aʁiv ʃe lœʁ ɡʁɑ̃paʁɑ̃',
  'Ils habitent dans une petite maison à la campagne.': 'ilz abit dɑ̃z yn pətit mɛzɔ̃ a la kɑ̃paɲ',
  'Après le déjeuner, ils vont au marché avec un ami et ils achètent des oranges.':
    'apʁɛ lə deʒøne il vɔ̃t o maʁʃe avɛk œ̃n ami e ilz aʃɛt dez oʁɑ̃ʒ',
  'Le soir, tout le monde est heureux.': 'lə swaʁ tulmɔ̃d ɛt øʁø',
  'Les poules du couvent couvent.': 'le pul dy kuvɑ̃ kuv',
  'Les héros aiment les hôtels.': 'le eʁoz ɛm lez otɛl',
  "C'est un grand homme.": 'sɛt œ̃ ɡʁɑ̃t ɔm',
  'Nous avons six amis et dix livres.': 'nuz avɔ̃ siz ami e di livʁ',
  'Vous êtes chez elle en été.': 'vuz ɛt ʃez ɛl ɑ̃n ete',
}
for (const [text, ipa] of Object.entries(expected)) {
  test(text, async () => assert.equal(plain((await espeak(text, 'fr-fr')).join('')), plain(ipa)))
}


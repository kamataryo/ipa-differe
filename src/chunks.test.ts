import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { align, groupByWord } from './align.ts'
import { chunkWords } from './chunks.ts'
import { parseLines, segment } from './phones.ts'

const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))
const profile = read('../profiles/fr.json')

const chunks = (text: string, ipa: string, heard?: string) => {
  const words = text.split(' ')
  const targets = parseLines([{ words, ipa: ipa.split(' ') }], profile)
  const ops = heard
    ? align(targets, segment(heard).map((p) => ({ ipa: p, start: 0, end: 0 })), profile)
    : []
  return chunkWords(words, Map.groupBy(targets, (t) => t.word), groupByWord(ops), 0, profile).map((c) =>
    c.words.map((w, i) => words[w] + ({ liaison: '‿', enchainement: '⁀' }[c.links[i]] ?? '')).join(''),
  )
}

test('リエゾンとアンシェヌマンをまとめる', () => {
  assert.deepEqual(chunks('Les enfants arrivent avec un ami.', 'le‿z ɑ̃fɑ̃(‿z) aʁiv(ə) avɛk œ̃‿n ami'), [
    'Les‿enfants', 'arrivent⁀avec⁀un‿ami.',
  ])
})

test('記号をはさむ所と、つなげない語の前では切る', () => {
  assert.deepEqual(chunks('Pour elle, une heure, vers onze heures', 'puʁ ɛl yn(ə) œʁ(ə) vɛʁ ɔ̃z(ə) œʁ(ə)'), [
    'Pour⁀elle,', 'une⁀heure,', 'vers', 'onze⁀heures',
  ])
})

test('してもよいリエゾンは、したときだけまとめる', () => {
  assert.deepEqual(chunks('Ils vont au marché.', 'il vɔ̃(‿t) o maʁʃe'), ['Ils', 'vont', 'au', 'marché.'])
  assert.deepEqual(chunks('Ils vont au marché.', 'il vɔ̃(‿t) o maʁʃe', 'ilvɔ̃tomaʁʃe'), ['Ils', 'vont‿au', 'marché.'])
})

test('生成しうる音には、すべて説明がある', () => {
  const guide = read('../profiles/fr.phones.json')
  const known = new Set(Object.keys(guide).map((k) => k.normalize('NFD')))
  for (const p of segment('iyueøoɛœɔaɑəjwpbtdkɡfvszʃʒmnɲŋlʁɑ̃ɛ̃ɔ̃œ̃')) assert.ok(known.has(p), p)
})

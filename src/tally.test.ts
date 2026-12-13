import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { align } from './align.ts'
import { parseLines, segment } from './phones.ts'
import { tally } from './tally.ts'

const profile = JSON.parse(readFileSync(new URL('../profiles/fr.json', import.meta.url), 'utf8'))
const count = (text: string, ipa: string, heard: string) => {
  const words = text.split(' ')
  const targets = parseLines([{ words, ipa: ipa.split(' ') }], profile)
  return tally(align(targets, segment(heard).map((p) => ({ ipa: p, start: 0, end: 0 })), profile), words, profile)
}

test('リエゾンの抜けと -ent を数える', () => {
  const result = count('Ils habitent souvent ici.', 'il‿z abit(ə) suvɑ̃(‿t) isi', 'ilabitɑ̃suvɑ̃isi')
  assert.deepEqual(result['リエゾン'], [1, 1])
  assert.deepEqual(result['-ent'], [1, 1]) // souvent は数えない
  assert.deepEqual(result['鼻母音'], [0, 1])
  assert.deepEqual(result['余分な音'], [0, 4])
  assert.deepEqual(result['PER'], [2, 14])
})

test('音の種類ごとに数える', () => {
  const result = count('tout rouge', 'tu ʁuʒ(ə)', 'tɔluzi')
  assert.deepEqual(result['u y ø'], [1, 2])
  assert.deepEqual(result['ʁ'], [1, 1])
  assert.deepEqual(result['ʒ ʃ'], [1, 1])
  assert.deepEqual(result['余分な音'], [1, 2])
})

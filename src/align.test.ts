import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { align, errorRate, groupByWord, isError } from './align.ts'
import { decode, parseLines, segment } from './phones.ts'

const load = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))
const profile = load('../profiles/fr.json')

const diff = (text: string, ipa: string, heard: string) => {
  const words = text.split(' ')
  const targets = parseLines([{ words, ipa: ipa.split(' ') }], profile)
  const ops = align(targets, segment(heard).map((p) => ({ ipa: p, start: 0, end: 0 })), profile)
  const errors = [...groupByWord(ops)].flatMap(([w, ops]) =>
    ops.filter(isError).map((op) =>
      [words[w], op.kind, 'target' in op ? op.target.ipa : '', 'heard' in op ? op.heard.ipa : ''].join(' ').trim(),
    ),
  )
  return { errors, per: errorRate(ops, targets) }
}
const nfd = (s: string) => s.normalize('NFD')

test('正しく読めば誤りなし', () => {
  assert.deepEqual(diff('Ils habitent', 'il‿z abit', 'ilzabit'), { errors: [], per: 0 })
})

test('リエゾンの抜けと -ent の発音', () => {
  assert.deepEqual(diff('Ils habitent', 'il‿z abit', 'ilabitɑ̃').errors, ['Ils del z', nfd('habitent ins  ɑ̃')])
})

test('ゆれる音、ə の脱落、任意のリエゾンは誤りにしない', () => {
  assert.deepEqual(diff('petite maison', 'pətit mɛzɔ̃', 'ptitmezɔ̃').errors, [])
  assert.deepEqual(diff('ils vont au', 'il vɔ̃(‿t) o', 'ilvɔ̃o').errors, [])
  assert.deepEqual(diff('ils vont au', 'il vɔ̃(‿t) o', 'ilvɔ̃to').errors, [])
})

test('途中の文だけでも、先頭の余分な音はその文の語に付く', () => {
  const lines = [{ words: ['a'], ipa: ['a'] }, { words: ['la'], ipa: ['la'] }]
  const targets = parseLines(lines, profile).filter((t) => t.line === 1)
  const ops = align(targets, ['s', 'l', 'a'].map((ipa) => ({ ipa, start: 0, end: 0 })), profile)
  assert.deepEqual([...groupByWord(ops).keys()], [1])
})

test('読まなくてもよい音は、別の音に置き換わったとみなさない', () => {
  assert.deepEqual(diff('Ils habitent', 'il‿z abit(ə)', 'ilzabitɑ̃').errors, [nfd('habitent ins  ɑ̃')])
})

test('近い子音どうしをそろえる', () => {
  assert.deepEqual(diff('ils vont', 'il vɔ̃', 'efɔ̃').errors, ['ils sub i e', 'ils del l', 'vont sub v f'])
})

test('CTC の繰り返しと鼻母音をまとめる', () => {
  const vocab = { '|': 0, ɔ: 1, '̃': 2, t: 3, '[PAD]': 4 }
  const phones = decode([4, 1, 1, 2, 4, 0, 3, 4, 3], 0.02, vocab, profile)
  assert.deepEqual(phones.map((p) => p.ipa), [nfd('ɔ̃'), 't', 't'])
  assert.equal(phones[0].end, 0.08)
})

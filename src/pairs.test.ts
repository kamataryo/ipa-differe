import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { align, groupByWord } from './align.ts'
import { chunkWords } from './chunks.ts'
import { cells, toPairs } from './pairs.ts'
import { parseLines, segment } from './phones.ts'

const profile = JSON.parse(readFileSync(new URL('../profiles/fr.json', import.meta.url), 'utf8'))

const rows = (text: string, ipa: string, heard?: string) => {
  const words = text.split(' ')
  const targets = parseLines([{ words, ipa: ipa.split(' ') }], profile)
  const byWord = Map.groupBy(targets, (t) => t.word)
  const ops = heard && align(targets, segment(heard).map((p) => ({ ipa: p, start: 0, end: 0 })), profile)
  const chunks = chunkWords(words, byWord, groupByWord(ops || []), 0, profile)
  const pairs = chunks.flatMap((c) => toPairs(c, words, byWord, profile, ops || undefined)).map(cells)
  const row = (key: 'top' | 'bottom') => pairs.map((p) => (p[key] || '_').normalize('NFC')).join(' ')
  return [row('top'), row('bottom')]
}

test('手本と聞こえた音を、同じ列にそろえる', () => {
  assert.deepEqual(rows('Ils habitent', 'il‿z abit(ə)', 'ilabitɑ̃'), [
    'i l ‿ z a b i t _',
    'i l _ – a b i t ɑ̃',
  ])
  assert.deepEqual(rows('Ils habitent', 'il‿z abit(ə)', 'ilzabit'), ['i l ‿ z a b i t', 'i l ‿ z a b i t'])
})

test('してもよいリエゾンは、したときだけ出す', () => {
  assert.deepEqual(rows('vont au', 'vɔ̃(‿t) o', 'vɔ̃o')[0], 'v ɔ̃ o')
  assert.deepEqual(rows('vont au', 'vɔ̃(‿t) o', 'vɔ̃to')[0], 'v ɔ̃ ‿ t o')
})

test('読む前は手本だけを出す', () => {
  assert.deepEqual(rows('avec un ami', 'avɛk œ̃‿n ami'), ['a v ɛ k ‿ œ̃ ‿ n a m i', '_ _ _ _ _ _ _ _ _ _ _'])
})

test('h の扱いを誤ったときは、理由を付ける', () => {
  const reasons = (text: string, ipa: string, heard: string) => {
    const words = text.split(' ')
    const targets = parseLines([{ words, ipa: ipa.split(' ') }], profile)
    const byWord = Map.groupBy(targets, (t) => t.word)
    const ops = align(targets, segment(heard).map((p) => ({ ipa: p, start: 0, end: 0 })), profile)
    return chunkWords(words, byWord, groupByWord(ops), 0, profile)
      .flatMap((c) => toPairs(c, words, byWord, profile, ops))
      .flatMap(({ h }) => (h ? [`${h.type} ${h.word}`] : []))
  }
  assert.deepEqual(reasons('les héros', 'le eʁo', 'lezeʁo'), ['aspire héros'])
  assert.deepEqual(reasons('les héros', 'le eʁo', 'leeʁo'), [])
  assert.deepEqual(reasons('les hôtels', 'le‿z otɛl', 'leotɛl'), ['muet hôtels'])
  assert.deepEqual(reasons('les hôtels', 'le‿z otɛl', 'lezotɛl'), [])
})

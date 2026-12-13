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

const reasons = (text: string, ipa: string, heard: string) => {
  const words = text.split(' ')
  const targets = parseLines([{ words, ipa: ipa.split(' ') }], profile)
  const byWord = Map.groupBy(targets, (t) => t.word)
  const ops = align(targets, segment(heard).map((p) => ({ ipa: p, start: 0, end: 0 })), profile)
  return chunkWords(words, byWord, groupByWord(ops), 0, profile)
    .flatMap((c) => toPairs(c, words, byWord, profile, ops))
    .flatMap(({ reason }) => (reason ? [`${reason.type} ${reason.word}`] : []))
}

test('h の扱いを誤ったときは、理由を付ける', () => {
  assert.deepEqual(reasons('les héros', 'le eʁo', 'lezeʁo'), ['aspire héros'])
  assert.deepEqual(reasons('les héros', 'le eʁo', 'leeʁo'), [])
  assert.deepEqual(reasons('les hôtels', 'le‿z otɛl', 'leotɛl'), ['muet hôtels'])
  assert.deepEqual(reasons('les hôtels', 'le‿z otɛl', 'lezotɛl'), [])
})

test('読まない語尾を読んだときは、理由を付ける', () => {
  assert.deepEqual(reasons('lisent ou', 'liz(ə)(‿t) u', 'lizɛu'), ['silent lisent'])
  assert.deepEqual(reasons('lisent ou', 'liz(ə)(‿t) u', 'liztu'), [])
  // -ent を鼻母音で読む語。余分なのは語末の t だけ
  assert.deepEqual(reasons('souvent là', 'suvɑ̃ la', 'suvɑ̃tla'), ['consonant souvent'])
})

test('違う音でも、母音どうしを同じ列に置く', () => {
  assert.deepEqual(rows('sept heures', 'sɛt œʁ(ə)', 'sɛtta'), ['s ɛ t _ ‿ œ ʁ', 's ɛ t t _ a –'])
})

test('子音のあとに母音を足したときは、理由を付ける', () => {
  assert.deepEqual(reasons('avec moi', 'avɛk mwa', 'avɛkumwa'), ['vowel avec'])
  assert.deepEqual(reasons('petite maison', 'pətit(ə) mɛzɔ̃', 'pətitomɛzɔ̃'), ['vowel petite'])
  assert.deepEqual(reasons('un train', 'œ̃ tʁɛ̃', 'œ̃toʁɛ̃'), ['vowel train'])
  // 軽い ə は読んでもよいので、誤りではない
  assert.deepEqual(reasons('petite maison', 'pətit(ə) mɛzɔ̃', 'pətitəmɛzɔ̃'), [])
})

test('読まない語末の子音を読んだときは、理由を付ける', () => {
  assert.deepEqual(reasons('petit chat', 'pəti ʃa', 'pətitʃa'), ['consonant petit'])
  assert.deepEqual(reasons('vous parlez', 'vu paʁle', 'vuzpaʁle'), ['consonant vous'])
  assert.deepEqual(reasons('petits chats', 'pəti ʃa', 'pətitʃa'), ['consonant petits'])
  // つづりと関係のない子音は、理由を決めつけない
  assert.deepEqual(reasons('la vie', 'la vi', 'lakvi'), [])
})

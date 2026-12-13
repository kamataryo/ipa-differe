import { segment, type Heard, type Profile, type Target } from './phones.ts'

export type Op =
  | { kind: 'ok' | 'sub'; target: Target; heard: Heard }
  | { kind: 'del' | 'skip'; target: Target }
  | { kind: 'ins'; heard: Heard }

export const VOWELS = new Set('aeiouyøœɐɑɒɔəɛɜɨɪʊʌ')
// 聞き違えやすい子音の組。整列の位置を決めるためだけに使い、誤りとしては数える
const CLOSE = new Set(
  ['pb', 'td', 'kɡ', 'fv', 'sz', 'ʃʒ', 'sʃ', 'zʒ', 'ʁl', 'nɲ', 'bv'].flatMap(([a, b]) => [a + b, b + a]),
)

/** Needleman–Wunsch。skip は読まなくてよい音の脱落 */
export const align = (targets: Target[], heard: Heard[], profile: Profile): Op[] => {
  const groups = profile.equivalents.map((g) => new Set(g.flatMap(segment)))
  const same = (a: string, b: string) => a === b || groups.some((g) => g.has(a) && g.has(b))
  const substitution = ({ ipa: a, optional }: Target, b: string) => {
    if (a === b) return 0
    if (same(a, b)) return 0.1
    if (CLOSE.has(a + b) || a[0] === b[0]) return 0.7
    // 母音と子音、読まなくてもよい音は、置換より「脱落＋挿入」に寄せる
    if (optional || VOWELS.has(a[0]) !== VOWELS.has(b[0])) return 2.1
    // 同点なら、母音どうしを同じ列に置く
    return VOWELS.has(a[0]) ? 0.9 : 1
  }
  const canSkip = (t: Target) => t.optional || profile.droppable.includes(t.ipa)
  const deletion = (t: Target) => (canSkip(t) ? 0.1 : 1)

  const cost = [Array.from({ length: heard.length + 1 }, (_, j) => j)]
  targets.forEach((t, i) => {
    const row = [cost[i][0] + deletion(t)]
    heard.forEach((h, j) => {
      row.push(Math.min(cost[i][j] + substitution(t, h.ipa), cost[i][j + 1] + deletion(t), row[j] + 1))
    })
    cost.push(row)
  })

  const near = (a: number, b: number) => Math.abs(a - b) < 1e-6
  const ops: Op[] = []
  let i = targets.length
  let j = heard.length
  while (i || j) {
    // 同点なら脱落・挿入を先に取る（後ろから辿るので、余分な音が語の末尾側に寄る）
    if (j && near(cost[i][j], cost[i][j - 1] + 1)) {
      ops.push({ kind: 'ins', heard: heard[--j] })
    } else if (i && near(cost[i][j], cost[i - 1][j] + deletion(targets[i - 1]))) {
      const target = targets[--i]
      ops.push({ kind: canSkip(target) ? 'skip' : 'del', target })
    } else {
      const target = targets[--i]
      const h = heard[--j]
      ops.push({ kind: same(target.ipa, h.ipa) ? 'ok' : 'sub', target, heard: h })
    }
  }
  return ops.reverse()
}

export const isError = (op: Op) => op.kind !== 'ok' && op.kind !== 'skip'

export const errorRate = (ops: Op[], targets: Target[]) =>
  ops.filter(isError).length / targets.filter((t) => !t.optional).length

/** 挿入は直前の語に付ける。先頭の挿入は最初の語に付ける */
export const groupByWord = (ops: Op[]): Map<number, Op[]> => {
  const words = new Map<number, Op[]>()
  let word = ops.find((op) => op.kind !== 'ins')?.target.word ?? 0
  for (const op of ops) {
    if (op.kind !== 'ins') word = op.target.word
    words.set(word, [...(words.get(word) ?? []), op])
  }
  return words
}

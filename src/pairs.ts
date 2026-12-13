import { groupByWord, type Op } from './align.ts'
import type { Chunk } from './chunks.ts'
import { spelling } from './phonemize.ts'
import type { Profile, Target } from './phones.ts'

/** 手本と聞こえた音を上下に並べるときの 1 列 */
export type Pair = {
  kind: 'ref' | 'ok' | 'sub' | 'del' | 'ins' | 'skip' | 'liaison' | 'enchainement'
  target?: string
  heard?: string
  optional?: boolean
  /** h の扱いを誤ったとき。つなげてしまった（aspire）か、つなげなかった（muet）か */
  h?: { type: 'aspire' | 'muet'; word: string }
}

const toPair = (op: Op): Pair | undefined => {
  switch (op.kind) {
    case 'ins':
      return { kind: 'ins', heard: op.heard.ipa }
    case 'del':
      return { kind: 'del', target: op.target.ipa }
    case 'skip':
      // 読まなくてもよい音のうち、もともと手本にある ə だけ残す
      return op.target.optional ? undefined : { kind: 'skip', target: op.target.ipa, optional: true }
    default:
      return { kind: op.kind, target: op.target.ipa, heard: op.heard.ipa, optional: op.target.optional }
  }
}

/** まとまりを列に並べる。ops がなければ（読む前）手本だけ */
export const toPairs = (
  chunk: Chunk,
  words: string[],
  targets: Map<number, Target[]>,
  profile: Profile,
  ops?: Op[],
): Pair[] => {
  const byWord = ops && groupByWord(ops)
  const noLink = new RegExp(profile.noLink)

  const checkH = (word: number, op: Op, after: boolean): Pair['h'] => {
    const next = words[word + 1]
    if (!next || /[^\p{L}\p{N}]$/u.test(words[word]) || !spelling(next).startsWith('h')) return
    const aspire = noLink.test(spelling(next))
    if (aspire && after && op.kind === 'ins' && profile.liaison.consonants.includes(op.heard.ipa)) {
      return { type: 'aspire', word: next }
    }
    if (!aspire && op.kind === 'del' && op.target.liaison) return { type: 'muet', word: next }
  }

  return chunk.words.flatMap((word, i) => {
    const link = chunk.links[i]
    const pairs: Pair[] = []
    let tied = false
    const tie = (realized: boolean) => {
      pairs.push({ kind: link, target: '‿', ...(realized ? { heard: '‿' } : {}) })
      tied = true
    }
    if (byWord) {
      const own = byWord.get(word) ?? []
      const last = own.findLastIndex((op) => op.kind !== 'ins' && !op.target.optional)
      own.forEach((op, at) => {
        const pair = toPair(op)
        if (!pair) return
        if (link === 'liaison' && !tied && op.kind !== 'ins' && op.target.liaison) tie(op.kind !== 'del')
        const h = checkH(word, op, at > last)
        pairs.push(h ? { ...pair, h } : pair)
      })
    } else {
      for (const { ipa, liaison, optional } of targets.get(word) ?? []) {
        if (liaison && optional) continue
        if (link === 'liaison' && !tied && liaison) tie(false)
        pairs.push({ kind: 'ref', target: ipa, optional })
      }
    }
    // つながったかどうかは音素からは分からないので、手本の側にだけ出す
    if (link && !tied) tie(false)
    return pairs
  })
}

export const isWrong = ({ kind }: Pair) => kind === 'sub' || kind === 'del' || kind === 'ins'

/** 上の段と下の段の文字。空いた所は線で示す */
export const cells = ({ kind, target, heard }: Pair) => ({
  top: kind === 'skip' ? `(${target})` : (target ?? ''),
  bottom: heard ?? (kind === 'del' ? '–' : ''),
})

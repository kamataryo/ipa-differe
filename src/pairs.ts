import { groupByWord, VOWELS, type Op } from './align.ts'
import type { Chunk } from './chunks.ts'
import { spelling } from './phonemize.ts'
import type { Profile, Target } from './phones.ts'

/** 手本と聞こえた音を上下に並べるときの 1 列 */
export type Pair = {
  kind: 'ref' | 'ok' | 'sub' | 'del' | 'ins' | 'skip' | 'liaison' | 'enchainement'
  target?: string
  heard?: string
  optional?: boolean
  reason?: Reason
}

/** 音の出し方ではなく、規則の誤りだと分かるとき */
export type Reason =
  /** h の前でつなげてしまった（aspire）、つなげなかった（muet） */
  | { type: 'aspire' | 'muet'; word: string }
  /** 読まない語尾を読んだ。coda で止め、next があればつなげる */
  | { type: 'silent'; word: string; coda: string; next?: string }
  /** 子音のあとに母音を足した。語の途中なら before がすぐ後ろの子音 */
  | { type: 'vowel'; word: string; coda: string; before?: string; next?: string }
  /** 読まない語末の子音を読んだ */
  | { type: 'consonant'; word: string; letter: string }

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

  const silentEndings = profile.categories.flatMap((c) => (c.silentEnding ? [new RegExp(c.silentEnding)] : []))

  const isVowel = (ipa: string) => VOWELS.has(ipa[0])

  /** own[at] が余分な音のとき、その理由。last は語の最後の（必ず読む）音 */
  const checkExtra = (word: number, own: Op[], at: number, last: number, link?: number): Reason | undefined => {
    const op = own[at]
    const coda = own[last]
    if (op.kind !== 'ins' || !coda || coda.kind === 'ins') return
    const text = words[word]
    const key = spelling(text)
    const next = link === undefined ? {} : { next: words[link] }

    if (at > last) {
      // souvent のように終わりを読む語（鼻母音で終わる）は除く
      if (silentEndings.some((ending) => ending.test(key)) && !/\p{M}/u.test(coda.target.ipa)) {
        return { type: 'silent', word: text, coda: coda.target.ipa, ...next }
      }
      // petits のような複数の s の前も見る
      const letter = [key.at(-1)!, ...(/[sx]$/.test(key) ? [key.at(-2) ?? ''] : [])].find((c) =>
        profile.silentFinals[c]?.includes(op.heard.ipa),
      )
      if (letter) return { type: 'consonant', word: text, letter }
    }

    // 子音のすぐあとに母音が入った（読まなかった任意の ə は飛ばして見る）
    const before = own.slice(0, at).findLast((o) => o.kind !== 'skip')
    if (!isVowel(op.heard.ipa) || !before || !('heard' in before) || isVowel(before.heard.ipa) || before.kind === 'ins') return
    if (at > last) return { type: 'vowel', word: text, coda: before.target.ipa, ...next }
    const after = own.slice(at + 1).find((o) => o.kind !== 'ins')
    if (after && !isVowel(after.target.ipa)) {
      return { type: 'vowel', word: text, coda: before.target.ipa, before: after.target.ipa }
    }
  }

  const checkH = (word: number, op: Op, after: boolean): Reason | undefined => {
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
        const reason = checkH(word, op, at > last) ?? checkExtra(word, own, at, last, link && chunk.words[i + 1])
        pairs.push(reason ? { ...pair, reason } : pair)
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

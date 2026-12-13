import { groupByWord, isError, VOWELS, type Op } from './align.ts'
import { spelling } from './phonemize.ts'
import type { Profile, Target } from './phones.ts'

/** 種類ごとの [誤り, 出てきた回数] */
export type Tally = Record<string, [errors: number, total: number]>

export const ALL = 'PER'
const VOWEL = 'ほかの母音'
const CONSONANT = 'ほかの子音'
const EXTRA = '余分な音'

/** 項目の説明 */
export const abouts = (profile: Profile): Record<string, string> => ({
  [ALL]: '音素誤り率（Phoneme Error Rate）。手本の音素の数に対して、違う音・抜けた音・余分な音がいくつあったかの割合です。0% に近いほど手本どおり。モデルの聞き違いも混ざるので、1% 前後は誤差です。',
  ...Object.fromEntries(profile.categories.map(({ label, about }) => [label, about])),
  [VOWEL]: 'ほかの項目に入らない母音（i、e、a、o など）。',
  [CONSONANT]: 'ほかの項目に入らない子音（v、t、l など）。',
  [EXTRA]: '手本にない音が入った語の割合です。avec を「アヴェクゥ」と読むように、子音のあとに母音を足すのがよくある例です。',
})

export const tally = (ops: Op[], words: string[], profile: Profile): Tally => {
  const result: Tally = {}
  const count = (label: string, error: boolean) => {
    const entry = (result[label] ??= [0, 0])
    if (error) entry[0]++
    entry[1]++
  }
  const category = ({ ipa, liaison }: Target) =>
    profile.categories.find((c) => (liaison ? c.liaison : c.phones?.some((p) => p.normalize('NFD') === ipa)))?.label ??
    (VOWELS.has(ipa[0]) ? VOWEL : CONSONANT)

  for (const [word, wordOps] of groupByWord(ops)) {
    const required = wordOps.findLastIndex((op) => op.kind !== 'ins' && !op.target.optional)
    const last = wordOps[required]
    // souvent のように終わりを読む語（鼻母音で終わる）は除く
    const silent = profile.categories.find(
      (c) => c.silentEnding && new RegExp(c.silentEnding).test(spelling(words[word])) &&
        last && last.kind !== 'ins' && !/\p{M}/u.test(last.target.ipa),
    )
    const extras = wordOps.flatMap((op, i) => (op.kind === 'ins' ? [i] : []))
    if (silent) count(silent.label, extras.some((i) => i > required))
    count(EXTRA, extras.some((i) => !silent || i < required))

    for (const op of wordOps) {
      if (op.kind !== 'ins' && (!op.target.optional || op.kind === 'sub')) count(category(op.target), isError(op))
    }
  }
  result[ALL] = [ops.filter(isError).length, ops.filter((op) => op.kind !== 'ins' && !op.target.optional).length]
  return result
}

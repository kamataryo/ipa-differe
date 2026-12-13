import { align, groupByWord, VOWELS } from './align.ts'
import type { Espeak } from './espeak.ts'
import { normalize, parseLines, segment, type Line, type Profile } from './phones.ts'

/** 改行と文末で区切る */
export const splitSentences = (text: string) =>
  text
    .split(/\n+|(?<=(?<!\b(?:M|MM|Mme|Mlle|Dr))[.!?…]["»”]?|[!?…]\s»)\s+(?=["«“—–]?\s?\p{Lu})/u)
    .map((s) => s.trim())
    .filter(Boolean)

/** 空白で区切る。離して書かれた記号（« や ?）は隣の語に付ける */
export const splitWords = (sentence: string) => {
  const words: string[] = []
  let opening = ''
  for (const token of sentence.split(/\s+/)) {
    if (/[\p{L}\p{N}]/u.test(token)) {
      words.push(opening + token)
      opening = ''
    } else if (!words.length || /^[«“—–]/.test(token)) opening += `${token} `
    else words[words.length - 1] += ` ${token}`
  }
  return words
}

/** 記号を除いた小文字のつづり */
export const spelling = (word: string) => word.toLowerCase().replaceAll('’', "'").replace(/[^\p{L}\p{N}'-]/gu, '')

export const startsWithVowel = (phone: string) => VOWELS.has(phone[0]) || 'jwɥ'.includes(phone[0])
const join = (phones: { ipa: string }[]) => phones.map((p) => p.ipa).join('').normalize('NFC')

const squash = (clauses: string[]) => clauses.join('').replace(/\s/g, '')

/**
 * 文の IPA を語ごとに分ける。
 * 語を単独で読んだ IPA と並べ、文の中でだけ語末に現れる子音をリエゾンとみなす
 */
export const createPhonemizer = (espeak: Espeak, profile: Profile) => {
  const muteE = new RegExp(profile.muteE)

  const readAlone = async (words: string[]) => {
    const bare = words.map((word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    const clauses = await espeak(bare.join('\n\n'), profile.espeak)
    if (clauses.length === words.length) return clauses.map((clause) => squash([clause]))
    // 1語が2句に分かれるなどして数が合わないときだけ、1語ずつ読む
    const result: string[] = []
    for (const word of bare) result.push(squash(await espeak(word, profile.espeak)))
    return result
  }

  return async (sentences: string[]): Promise<Line[]> => {
    const split = sentences.map(splitWords)
    const words = split.flat()
    const single = await readAlone(words)
    const whole = squash(await espeak(split.map((s) => s.join(' ')).join('\n\n'), profile.espeak))

    const heard = segment(whole).map((p) => ({ ipa: normalize(p, profile), start: 0, end: 0 }))
    const byWord = groupByWord(align(parseLines([{ words, ipa: single }], profile), heard, profile))
    const phones = words.map((_, i) =>
      (byWord.get(i) ?? []).flatMap((op) => {
        if ('heard' in op) return [{ ipa: op.heard.ipa, extra: op.kind === 'ins' }]
        // tout le → tul のような ə の脱落は手本に残す（読み飛ばしても誤りにはならない）
        return op.kind === 'skip' ? [{ ipa: op.target.ipa, extra: false }] : []
      }),
    )

    const ipa = phones.map((word, i) => {
      const key = spelling(words[i])
      const last = word.at(-1)
      const next = phones[i + 1]?.[0]?.ipa
      const beforeVowel = next !== undefined && startsWithVowel(next)
      const exception = profile.exceptions[key]
      if (exception) return beforeVowel ? exception : exception.replace(/\(?‿.*/, '')

      const liaison =
        last?.extra && beforeVowel && profile.liaison.consonants.includes(last.ipa) ? last.ipa : ''
      const stem = profile.rewrites.reduce(
        (text, { spelling, from, to }) => (key.includes(spelling) ? text.replaceAll(from, to) : text),
        join(liaison ? word.slice(0, -1) : word),
      )
      const schwa = muteE.test(key) && !startsWithVowel(segment(stem).at(-1)!) ? '(ə)' : ''
      const required = profile.liaison.requiredAfter.includes(key.replace(/^.*'/, ''))
      return stem + schwa + (liaison && (required ? `‿${liaison}` : `(‿${liaison})`))
    })
    let first = 0
    return split.map((words) => ({ words, ipa: ipa.slice(first, (first += words.length)) }))
  }
}

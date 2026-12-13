import { VOWELS, type Op } from './align.ts'
import { spelling, startsWithVowel } from './phonemize.ts'
import type { Profile, Target } from './phones.ts'

export type Link = 'liaison' | 'enchainement'

/** つなげて読む語のまとまり。links[i] は words[i] と words[i + 1] のつなぎ方 */
export type Chunk = { words: number[]; links: Link[] }

/** 読んだあとは、してもよいリエゾンも、実際にしていればつなげる */
export const chunkWords = (
  words: string[],
  targets: Map<number, Target[]>,
  ops: Map<number, Op[]>,
  first: number,
  profile: Profile,
): Chunk[] => {
  const noLink = new RegExp(profile.noLink)

  const linkAfter = (i: number): Link | undefined => {
    const text = words[i]
    const next = words[i + 1]
    if (next === undefined || /[^\p{L}\p{N}]$/u.test(text) || noLink.test(spelling(next))) return
    const onset = targets.get(first + i + 1)?.find((t) => !t.optional)
    if (!onset || !startsWithVowel(onset.ipa)) return

    const own = targets.get(first + i) ?? []
    const liaison = own.find((t) => t.liaison)
    const realized = ops.get(first + i)?.some((op) => 'target' in op && 'heard' in op && op.target === liaison)
    if (liaison && (!liaison.optional || realized)) return 'liaison'
    const coda = own.findLast((t) => !t.optional)
    return coda && !VOWELS.has(coda.ipa[0]) ? 'enchainement' : undefined
  }

  const chunks: Chunk[] = []
  let link: Link | undefined
  words.forEach((_, i) => {
    const last = chunks.at(-1)
    if (link && last) {
      last.words.push(first + i)
      last.links.push(link)
    } else chunks.push({ words: [first + i], links: [] })
    link = linkAfter(i)
  })
  return chunks
}

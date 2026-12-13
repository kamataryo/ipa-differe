import type { Op } from './align.ts'
import { el } from './dom.ts'
import type { Profile } from './phones.ts'
import { infoIcon } from './tip.ts'
import { abouts, ALL, tally } from './tally.ts'

/** 誤りの割合が高い順に並べる */
export const renderStats = (ops: Op[], words: string[], profile: Profile) => {
  const result = tally(ops, words, profile)
  const about = abouts(profile)
  const rate = (label: string) => result[label][0] / result[label][1]
  const order = Object.keys(about)
    .filter((label) => result[label]?.[1])
    .sort((a, b) => Number(b === ALL) - Number(a === ALL) || rate(b) - rate(a))

  return el(
    'div',
    'stats',
    ...order.map((label) =>
      el(
        'div',
        'stat',
        el('span', '', label),
        infoIcon(label, about[label]),
        el('span', 'rate', `${(rate(label) * 100).toFixed(label === ALL ? 1 : 0)}%`),
        el('span', 'count', result[label].join('/')),
      ),
    ),
  )
}

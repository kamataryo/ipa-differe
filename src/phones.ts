/** 集計する誤りの種類。silentEnding は、つづりの終わりを読まない語 */
export type Category = { label: string; about: string; liaison?: boolean; phones?: string[]; silentEnding?: string }

export type Profile = {
  lang: string
  espeak: string
  voice: { lang: string; name: string }
  normalize: Record<string, string>
  equivalents: string[][]
  droppable: string[]
  /** espeak が読み誤る語の発音。リエゾンは次の語が母音で始まるときだけ使う */
  exceptions: Record<string, string>
  /** つづりに応じた IPA の書き換え */
  rewrites: { spelling: string; from: string; to: string }[]
  /** 読まないことが多い語末の文字と、読んでしまったときの音 */
  silentFinals: Record<string, string[]>
  /** 子音で終わる語のうち、最後に軽く ə を添えてもよいつづり */
  muteE: string
  categories: Category[]
  /** つづりは母音や h で始まるが、前の語とつなげない語 */
  noLink: string
  liaison: { consonants: string[]; requiredAfter: string[] }
}

/** 一文。ipa は語ごと */
export type Line = { words: string[]; ipa: string[] }

/** 手本の音素 */
export type Target = { ipa: string; line: number; word: number; liaison: boolean; optional: boolean }

/** 認識された音素（秒） */
export type Heard = { ipa: string; start: number; end: number }

/** 結合文字と長音記号を前の文字にまとめ、音素の単位に切る */
export const segment = (text: string): string[] => {
  const phones: string[] = []
  for (const ch of text.normalize('NFD')) {
    if (phones.length && /[\p{M}ːʲ]/u.test(ch)) phones[phones.length - 1] += ch
    else phones.push(ch)
  }
  return phones
}

export const normalize = (phone: string, profile: Profile) => {
  const p = phone.normalize('NFD').replaceAll('ː', '')
  return profile.normalize[p] ?? p
}

/** 手本の IPA を読む。‿z はリエゾン、(…) は読んでも読まなくてもよい音 */
export const parseLines = (lines: Line[], profile: Profile): Target[] => {
  const targets: Target[] = []
  let word = 0
  lines.forEach(({ words, ipa }, line) => {
    if (words.length !== ipa.length) throw new Error(`語数が合いません: ${words.join(' ')} / ${ipa.join(' ')}`)
    for (const w of ipa) {
      let liaison = false
      let optional = false
      for (const p of segment(w)) {
        if (p === '‿') liaison = true
        else if (p === '(' || p === ')') optional = p === '('
        else targets.push({ ipa: normalize(p, profile), line, word, liaison, optional })
      }
      word++
    }
  })
  return targets
}

/** CTC のフレームごとの ID を音素列にする */
export const decode = (
  ids: ArrayLike<number>,
  secondsPerFrame: number,
  vocab: Record<string, number>,
  profile: Profile,
): Heard[] => {
  const symbols = new Map(
    Object.entries(vocab).filter(([s]) => [...s].length === 1 && s !== '|').map(([s, i]) => [i, s]),
  )
  const phones: Heard[] = []
  let previous = -1
  for (let frame = 0; frame < ids.length; frame++) {
    const id = ids[frame]
    const symbol = symbols.get(id)
    if (symbol !== undefined) {
      const end = (frame + 1) * secondsPerFrame
      const last = phones.at(-1)
      if (id === previous && last) last.end = end
      else if (last && /\p{M}/u.test(symbol)) {
        last.ipa += symbol
        last.end = end
      } else phones.push({ ipa: symbol, start: frame * secondsPerFrame, end })
    }
    previous = id
  }
  return phones.map((p) => ({ ...p, ipa: normalize(p.ipa, profile) })).filter((p) => p.ipa)
}

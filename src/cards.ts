/** 文章と、手で直したときだけ IPA（一文ごと、語は空白区切り） */
export type Card = { id: string; text: string; ipa?: string[] }

const KEY = 'ipa-differe:cards'

const files = import.meta.glob<string>('../cards/fr/*.txt', { eager: true, query: '?raw', import: 'default' })
const bundled: Card[] = Object.entries(files).map(([path, text]) => ({
  id: path.split('/').at(-1)!.replace('.txt', ''),
  text: text.trim(),
}))

const load = (): Card[] => JSON.parse(localStorage.getItem(KEY) ?? '[]')
const store = (cards: Card[]) => localStorage.setItem(KEY, JSON.stringify(cards))

/** 同梱のカードと自分のカード。同梱のものを直したら、直したほうを使う */
export const listCards = (): Card[] => {
  const saved = load()
  return [
    ...bundled.map((card) => saved.find(({ id }) => id === card.id) ?? card),
    ...saved.filter(({ id }) => !bundled.some((card) => card.id === id)),
  ]
}

export const isSaved = (id: string) => load().some((card) => card.id === id)

export const saveCard = (card: Card) => {
  const saved = load()
  const index = saved.findIndex(({ id }) => id === card.id)
  store(index < 0 ? [...saved, card] : saved.with(index, card))
}

/** 同梱のカードなら、元の文章に戻る */
export const removeCard = (id: string) => store(load().filter((card) => card.id !== id))

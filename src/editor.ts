import { saveCard, removeCard, isSaved, type Card } from './cards.ts'
import { splitSentences, splitWords } from './phonemize.ts'

const dialog = document.querySelector<HTMLDialogElement>('#editor')!
const form = dialog.querySelector('form')!
const text = form.querySelector<HTMLTextAreaElement>('[name=text]')!
const ipa = form.querySelector<HTMLTextAreaElement>('[name=ipa]')!
const remove = form.querySelector<HTMLButtonElement>('#remove')!

const rows = (value: string) => value.trim().split(/\s*\n\s*/)

/** 保存したカードの id を返す。削除したら undefined、やめたら null */
export const editCard = (card: Card | undefined, currentIpa: string[]) =>
  new Promise<string | undefined | null>((resolve) => {
    const before = currentIpa.join('\n')
    text.value = card?.text ?? ''
    ipa.value = before
    ipa.hidden = !card
    ipa.setCustomValidity('')
    text.setCustomValidity('')
    remove.hidden = !card || !isSaved(card.id)

    // 文章を変えたら IPA は作り直す
    text.oninput = () => {
      ipa.hidden = text.value !== card?.text
      text.setCustomValidity(/\p{L}/u.test(text.value) ? '' : '文章を入れてください')
      ipa.setCustomValidity('')
    }
    ipa.oninput = () => {
      const expected = splitSentences(text.value).map((s) => splitWords(s).length)
      const actual = rows(ipa.value).map((row) => row.split(/\s+/).length)
      const wrong = expected.findIndex((n, i) => n !== actual[i])
      ipa.setCustomValidity(
        wrong >= 0 ? `${wrong + 1} 行目を ${expected[wrong]} 語にしてください`
        : actual.length > expected.length ? `${expected.length} 行にしてください`
        : '',
      )
    }
    form.onsubmit = () => {
      const id = card?.id ?? crypto.randomUUID()
      const edited = !ipa.hidden && ipa.value !== before
      const kept = !ipa.hidden ? card?.ipa : undefined
      saveCard({ id, text: text.value.trim(), ipa: edited ? rows(ipa.value) : kept })
      resolve(id)
    }
    remove.onclick = () => {
      removeCard(card!.id)
      resolve(undefined)
      dialog.close()
    }
    form.querySelector<HTMLButtonElement>('#cancel')!.onclick = () => dialog.close()
    dialog.onclose = () => resolve(null)
    dialog.showModal()
  })

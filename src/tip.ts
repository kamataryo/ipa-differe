import { $, button } from './dom.ts'

const tip = $<HTMLElement>('#tip')
let owner: HTMLElement | undefined

const hide = () => {
  owner = undefined
  tip.hidePopover()
}

const show = (icon: HTMLElement, text: string) => {
  owner = icon
  tip.textContent = text
  tip.showPopover()
  // 画面からはみ出さないように、アイコンの下（入らなければ上）に置く
  const at = icon.getBoundingClientRect()
  const { offsetWidth: width, offsetHeight: height } = tip
  const below = at.bottom + 6
  tip.style.left = `${Math.min(Math.max(8, at.left - 12), innerWidth - width - 8)}px`
  tip.style.top = `${below + height < innerHeight - 8 ? below : Math.max(8, at.top - height - 6)}px`
}

addEventListener('pointerdown', (event) => {
  if (owner && !owner.contains(event.target as Node)) hide()
})
addEventListener('scroll', () => owner && hide(), { passive: true })

/** マウスなら重ねたとき、指なら押したときに説明を浮かせて出す */
export const infoIcon = (label: string, text: string) => {
  const icon = button('info', `${label}の説明`, () => {})
  icon.onpointerenter = (event) => {
    if (event.pointerType === 'mouse') show(icon, text)
  }
  icon.onpointerleave = (event) => {
    if (event.pointerType === 'mouse' && owner === icon) hide()
  }
  icon.onpointerup = (event) => {
    if (event.pointerType === 'mouse') return
    if (owner === icon) hide()
    else show(icon, text)
  }
  icon.onfocus = () => icon.matches(':focus-visible') && show(icon, text)
  icon.onblur = () => owner === icon && hide()
  return icon
}

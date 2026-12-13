import guide from '../profiles/fr.phones.json'
import { $, button, el } from './dom.ts'
import { cells, isWrong, type Pair } from './pairs.ts'

type Guide = { name: string; how: string; examples: string[] }
const guides = new Map<string, Guide>(Object.entries(guide).map(([ipa, g]) => [ipa.normalize('NFD'), g]))

const LINKS = {
  liaison: {
    name: 'リエゾン',
    how: '単独では読まない語末の子音が、次の語の母音の前で現れる。次の語の頭の音として、切れ目なく読む。',
  },
  enchainement: {
    name: 'アンシェヌマン',
    how: '語末のもともと読む子音を、次の語の母音につなげて読む。音は変わらず、音節の切れ目が移る。',
  },
}

const dialog = $<HTMLDialogElement>('#feature')
const words = $<HTMLElement>('h2', dialog)
const phones = $<HTMLElement>('.phones', dialog)
const detail = $<HTMLElement>('.detail', dialog)
const voices = $<HTMLElement>('.voices', dialog)
let say: (text: string) => void

$<HTMLButtonElement>('.close', dialog).onclick = () => dialog.close()
dialog.onclick = (event) => {
  if (event.target === dialog) dialog.close()
}

const describe = (ipa: string, status = '') => {
  const g = guides.get(ipa)
  return el(
    'div',
    'phone',
    el('div', 'symbol', ipa),
    el(
      'div',
      '',
      ...(status ? [el('div', 'status', status)] : []),
      el('div', 'name', g?.name ?? 'フランス語では使わない音'),
      ...(g ? [el('div', '', g.how)] : []),
      el(
        'div',
        'examples',
        ...(g?.examples ?? []).map((example) => {
          const [before, sound, after] = example.split(/[[\]]/)
          return button('', '', () => say(before + sound + after), before, el('mark', '', sound), after)
        }),
      ),
    ),
  )
}

const H = {
  aspire: {
    name: 'h アスピレ',
    how: (word: string) => `${word} の h は読まないが、子音があるように扱う。前の語とつなげず、切って読む。`,
  },
  muet: {
    name: 'h ミュエ',
    how: (word: string) => `${word} の h はないものとして扱う。母音で始まる語と同じように、前の語とつなげて読む。`,
  },
}

const note = (symbol: string, name: string, how: string) =>
  el('div', 'phone', el('div', 'symbol', symbol), el('div', '', el('div', 'name', name), el('div', '', how)))

const explain = (pair: Pair): Node[] => {
  const { h } = pair
  // 音そのものより、つなげるかどうかの理由を先に出す
  return h ? [note('h', H[h.type].name, H[h.type].how(h.word.replace(/[^\p{L}'’-]/gu, ''))), ...explainPhone(pair)] : explainPhone(pair)
}

const explainPhone = (pair: Pair): Node[] => {
  const { kind, target, heard, optional } = pair
  if (kind === 'liaison' || kind === 'enchainement') {
    const { name, how } = LINKS[kind]
    return [note('‿', name, how)]
  }
  if (kind === 'del') return [describe(target!, '聞こえなかった音')]
  if (kind === 'ins') return [describe(heard!, '手本にない音')]
  if (kind === 'sub') return [describe(target!, '手本'), describe(heard!, '聞こえた音')]
  // e と ɛ のように、違っても誤りにしない音
  if (heard && heard !== target) return [describe(target!, '手本'), describe(heard, '聞こえた音（どちらでもよい）')]
  return [describe(target!, optional ? '読まなくてもよい音' : '')]
}

/** まとまりを大きく出し、手本と聞こえた音を上下に並べて、音素ごとに説明する */
export const showFeature = (
  text: string[],
  pairs: Pair[],
  sayText: (text: string) => void,
  playOwn: (() => void) | undefined,
) => {
  say = sayText
  const read = pairs.some(({ kind }) => kind !== 'ref' && kind !== 'liaison' && kind !== 'enchainement')
  // 長いまとまりは、つなぎ目で折り返せるようにする
  words.textContent = text.join('‿\u200b')

  const panels = pairs.map((pair) => el('div', '', ...explain(pair)))
  const select = (index: number) => {
    panels.forEach((panel, i) => panel.classList.toggle('shown', i === index))
    ;[...phones.children].forEach((node, i) => node.setAttribute('aria-pressed', String(i === index)))
  }
  detail.replaceChildren(...panels)
  phones.replaceChildren(
    ...pairs.map((pair, i) => {
      const { top, bottom } = cells(pair)
      const rows = [el('span', '', top), ...(read ? [el('span', '', bottom)] : [])]
      const node = button(isWrong(pair) ? `${pair.kind} wrong` : pair.kind, '', () => select(i), ...rows)
      node.onfocus = () => select(i)
      node.onpointerenter = (event) => {
        if (event.pointerType === 'mouse') select(i)
      }
      return node
    }),
  )
  voices.replaceChildren(
    button('voice', '', () => say(text.join(' ')), '手本'),
    ...(playOwn ? [button('voice', '', playOwn, '自分')] : []),
  )

  select(Math.max(0, pairs.findIndex(isWrong)))
  dialog.showModal()
}

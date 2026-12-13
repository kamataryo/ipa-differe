import guide from '../profiles/fr.phones.json'
import { $, button, el } from './dom.ts'
import { cells, isWrong, type Pair, type Reason } from './pairs.ts'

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

const describe = (ipa: string, status = '', brief = false) => {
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
      ...(g && !brief ? [el('div', '', g.how)] : []),
      el(
        'div',
        'examples',
        ...(brief ? [] : (g?.examples ?? [])).map((example) => {
          const [before, sound, after] = example.split(/[[\]]/)
          return button('', '', () => say(before + sound + after), before, el('mark', '', sound), after)
        }),
      ),
    ),
  )
}

const note = (symbol: Node | string, name: string, how: string) =>
  el('div', 'phone', el('div', 'symbol', symbol), el('div', '', el('div', 'name', name), el('div', '', how)))

const bare = (word: string) => word.replace(/[^\p{L}'’-]/gu, '')

const explainReason = (reason: Reason) => {
  const word = bare(reason.word)
  switch (reason.type) {
    case 'aspire':
      return note('h', 'h アスピレ', `${word} の h は読まないが、子音があるように扱う。前の語とつなげず、切って読む。`)
    case 'muet':
      return note('h', 'h ミュエ', `${word} の h はないものとして扱う。母音で始まる語と同じように、前の語とつなげて読む。`)
    case 'silent':
      return note(
        el('s', 'ending', 'ent'),
        '読まない語尾',
        `${word} の -ent は動詞の語尾なので読まない。${reason.coda} のあとに母音を入れず、` +
          (reason.next ? `そのまま ${bare(reason.next)} につなげる。` : 'そこで止める。'),
      )
    case 'vowel':
      return note(
        reason.coda,
        '余分な母音',
        reason.before
          ? `${word} の ${reason.coda} と ${reason.before} は続けて出す。間に母音を入れない。`
          : reason.next
            ? `${word} は ${reason.coda} で終わる。母音を足さず、そのまま ${bare(reason.next)} につなげる。`
            : `${word} は ${reason.coda} で終わる。「ウ」や「オ」を足さず、子音だけで止める。`,
      )
    case 'consonant':
      return note(el('s', 'ending', reason.letter), '読まない子音', `${word} の語末の ${reason.letter} は、ここでは読まない。`)
  }
}

/** 規則の誤りなら、音の出し方より先に理由を出す。余分な音の出し方は、練習させないように省く */
const explain = (pair: Pair): Node[] => {
  if (!pair.reason) return explainPhone(pair)
  return [explainReason(pair.reason), ...(pair.kind === 'ins' ? [describe(pair.heard!, '手本にない音', true)] : explainPhone(pair))]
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

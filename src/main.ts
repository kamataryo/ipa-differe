import espeakUrl from 'espeak-ng/dist/espeak-ng.wasm?url'
import profile from '../profiles/fr.json'
import { align, groupByWord, isError, type Op } from './align.ts'
import { listCards, type Card } from './cards.ts'
import { chunkWords, type Chunk } from './chunks.ts'
import { $, button, el } from './dom.ts'
import { createEspeak } from './espeak.ts'
import { showFeature } from './feature.ts'
import { createPhonemizer, splitSentences, splitWords } from './phonemize.ts'
import { toPlayback } from './loudness.ts'
import { cells, isWrong, toPairs } from './pairs.ts'
import { parseLines, type Line, type Target } from './phones.ts'
import { createRecognizer } from './recognizer.ts'
import { startRecording } from './recorder.ts'
import { speak } from './speak.ts'

type Take = { ops: Op[]; audio: HTMLAudioElement }
/** 録音の範囲。文の番号か、カード全体 */
type Scope = number | 'all'

const SEEN = 'ipa-differe:seen'

const main = $('main')
const output = $<HTMLOutputElement>('footer output')
const recordAll = $<HTMLButtonElement>('#record')
const next = $<HTMLButtonElement>('#next')

let card: Card
let lines: Line[] = []
let targets: Target[] = []
let takes: (Take | undefined)[] = []
let rows: { text: HTMLElement; tools: HTMLElement; listen: HTMLButtonElement; record: HTMLButtonElement }[] = []
let state: 'idle' | 'recording' | 'analyzing' = 'idle'
let cardReady = false
let modelReady = false
let scope: Scope = 'all'

let playing: { audio: HTMLAudioElement; timer: number } | undefined
const silence = () => {
  speechSynthesis.cancel()
  playing?.audio.pause()
  clearInterval(playing?.timer)
}
const play = (audio: HTMLAudioElement, start: number, end: number) => {
  silence()
  const seek = () => (audio.currentTime = Math.max(0, start - 0.15))
  if (audio.readyState >= HTMLMediaElement.HAVE_METADATA) seek()
  else audio.addEventListener('loadedmetadata', seek, { once: true })
  // iOS では、押した直後に呼ばないと再生できない
  void audio.play()
  const timer = setInterval(() => {
    if (audio.currentTime < end + 0.15 && !audio.ended) return
    audio.pause()
    clearInterval(timer)
  }, 20)
  playing = { audio, timer }
}

const renderChunk = (chunk: Chunk, words: string[], byTarget: Map<number, Target[]>, take: Take | undefined) => {
  const byWord = groupByWord(take?.ops ?? [])
  const ops = chunk.words.map((word) => byWord.get(word) ?? [])
  const text = el('span', 'text')
  chunk.words.forEach((word, i) => {
    text.append(el('span', ops[i].some(isError) ? 'bad' : '', words[word]))
    // 読む前は、つなげる所を教えない
    if (chunk.links[i]) text.append(take ? el('span', 'tie', '‿') : el('span', 'space', ' '))
  })
  const ipa = el('span', 'ipa')
  if (take) {
    ipa.append(
      ...toPairs(chunk, words, byTarget, profile, take.ops).map((pair) => {
        const { top, bottom } = cells(pair)
        return el('span', isWrong(pair) ? 'pair wrong' : 'pair', el('span', '', top), el('span', '', bottom))
      }),
    )
  }

  const heard = ops.flat().flatMap((op) => ('heard' in op ? [op.heard] : []))
  const playOwn = take && heard.length ? () => play(take.audio, heard[0].start, heard.at(-1)!.end) : undefined
  const node = button('chunk', '', () => {
    const pairs = toPairs(chunk, words, byTarget, profile, take?.ops)
    showFeature(chunk.words.map((word) => words[word]), pairs, say, playOwn)
  }, text, ipa)
  node.disabled = !cardReady || state !== 'idle'
  return node
}

const render = () => {
  const idle = state === 'idle' && cardReady
  const paint = (node: HTMLButtonElement, own: Scope) => {
    const mine = scope === own
    const waiting = mine ? state === 'analyzing' : false
    node.dataset.state =
      mine && state === 'recording' ? 'recording'
      : waiting || (own === 'all' && state === 'idle' && !(cardReady && modelReady)) ? 'loading'
      : 'ready'
    node.disabled = !(idle && modelReady) && !(mine && state === 'recording')
    node.ariaLabel = mine && state === 'recording' ? '止める' : '録音'
  }
  paint(recordAll, 'all')
  next.disabled = !(idle && modelReady)
  // 読む準備ができるまで、文章は見せない
  document.body.classList.toggle('preparing', !(cardReady && modelReady))

  const words = lines.flatMap((line) => line.words)
  const byTarget = Map.groupBy(targets, (t) => t.word)
  let first = 0
  rows.forEach((row, line) => {
    const take = takes[line]
    const chunks = chunkWords(lines[line].words, byTarget, groupByWord(take?.ops ?? []), first, profile)
    first += lines[line].words.length
    row.text.replaceChildren(...chunks.map((chunk) => renderChunk(chunk, words, byTarget, take)))
    // 手本と録り直しは、一度読んだ文にだけ出す
    row.tools.hidden = !take && !(scope === line && state !== 'idle')
    row.listen.disabled = !idle
    paint(row.record, line)
  })

  // 1文だけ録り直す間も IPA の行の高さを保ち、画面が動かないようにする
  main.classList.toggle('read', (scope !== 'all' && state !== 'idle') || takes.some(Boolean))
}

const fail = (error: unknown) => {
  console.error(error)
  output.textContent = error instanceof Error ? error.message : String(error)
}

const clearTakes = (target: Scope) => {
  takes.forEach((take, line) => {
    if (target !== 'all' && target !== line) return
    takes[line] = undefined
    // 全体の録音は複数の文が共有している
    if (take && !takes.some((other) => other?.audio === take.audio)) URL.revokeObjectURL(take.audio.src)
  })
}

const say = (text: string) => {
  silence()
  speak(text, profile).catch(fail)
}

const recognizer = createRecognizer(profile, (loaded, size) => {
  output.textContent = `モデルを読み込み中 ${Math.floor(loaded / 1e6)} / ${Math.ceil(size / 1e6)} MB`
})
recognizer.then(() => {
  modelReady = true
  output.textContent = ''
  if (state === 'idle') render()
}, fail)

const phonemizer = WebAssembly.compileStreaming(fetch(espeakUrl)).then((wasm) =>
  createPhonemizer(createEspeak(wasm), profile),
)

/** 無作為に1枚選ぶ。全部出終わるまで、同じカードは出さない */
const pickCard = () => {
  const cards = listCards()
  const seen: string[] = JSON.parse(localStorage.getItem(SEEN) ?? '[]')
  const fresh = cards.filter(({ id }) => !seen.includes(id))
  // 一巡したら、直前の1枚だけ覚えておいて最初からやり直す
  const pool = fresh.length ? fresh : cards.filter(({ id }) => id !== seen.at(-1))
  const next = pool[Math.floor(Math.random() * pool.length)]
  localStorage.setItem(SEEN, JSON.stringify([...(fresh.length ? seen : seen.slice(-1)), next.id]))
  return next
}

const openCard = async (next: Card) => {
  card = next

  silence()
  clearTakes('all')
  const sentences = splitSentences(card.text)
  lines = sentences.map((s) => ({ words: splitWords(s), ipa: [] }))
  targets = []
  takes = lines.map(() => undefined)
  rows = sentences.map((sentence, line) => {
    const listen = button('icon listen', '手本', () => {
      say(sentence)
    })
    const record = button('record', '録音', () => toggle(line))
    return { text: el('p'), listen, record, tools: el('div', 'tools', listen, record) }
  })
  main.replaceChildren(...rows.map(({ text, tools }) => el('section', '', text, tools)))
  scope = 'all'
  cardReady = false
  render()

  try {
    if (card.ipa) lines = lines.map(({ words }, i) => ({ words, ipa: card.ipa![i].split(/\s+/) }))
    else {
      const phonemize = await phonemizer
      lines = await phonemize(sentences)
    }
    targets = parseLines(lines, profile)
    cardReady = true
    render()
  } catch (error) {
    fail(error)
  }
}

/** 全体の結果を文ごとに分ける。挿入は直前の音と同じ文に入れる */
const splitByLine = (ops: Op[]) => {
  const result = new Map<number, Op[]>()
  let line = ops.find((op) => op.kind !== 'ins')?.target.line ?? 0
  for (const op of ops) {
    if (op.kind !== 'ins') line = op.target.line
    result.set(line, [...(result.get(line) ?? []), op])
  }
  return result
}

let stop: (() => Promise<Blob>) | undefined

const toggle = async (target: Scope) => {
  let failure: unknown
  try {
    if (!stop) {
      silence()
      output.textContent = ''
      stop = await startRecording()
      scope = target
      state = 'recording'
      clearTakes(target)
      render()
      return
    }
    state = 'analyzing'
    render()
    const recording = await stop()
    const heard = await (await recognizer)(recording)
    const audio = await toPlayback(recording)
    const scoped = targets.filter((t) => scope === 'all' || t.line === scope)
    for (const [line, ops] of splitByLine(align(scoped, heard, profile))) takes[line] = { ops, audio }
  } catch (error) {
    failure = error
  }
  stop = undefined
  state = 'idle'
  render()
  if (failure) fail(failure)
}

recordAll.onclick = () => toggle('all')
next.onclick = () => {
  output.textContent = ''
  scrollTo(0, 0)
  openCard(pickCard())
}

// 下に続きがある間だけ、フッターを浮かせて見せる
const footer = $('footer')
const showMore = () => {
  const page = document.documentElement
  footer.classList.toggle('more', page.scrollHeight - page.clientHeight - scrollY > 8)
}
addEventListener('scroll', showMore, { passive: true })
addEventListener('resize', showMore)
new ResizeObserver(showMore).observe(main)

openCard(pickCard())

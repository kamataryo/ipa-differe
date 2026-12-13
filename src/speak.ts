import type { Profile } from './phones.ts'

// 一覧は遅れて届く。届く前に話すと、既定の声（日本語など）で読まれてしまう
const ready = new Promise<void>((resolve) => {
  if (speechSynthesis.getVoices().length) return resolve()
  speechSynthesis.addEventListener('voiceschanged', () => resolve(), { once: true })
  setTimeout(resolve, 3000)
})

/** 端末内の声を優先し、指定の名前、高品質版の順に選ぶ */
const findVoice = ({ voice }: Profile) => {
  const score = (v: SpeechSynthesisVoice) =>
    (v.localService ? 4 : 0) + (v.name.includes(voice.name) ? 2 : 0) + (/premium|enhanced/i.test(v.voiceURI) ? 1 : 0)
  return speechSynthesis
    .getVoices()
    .filter((v) => v.lang.replace('_', '-').toLowerCase() === voice.lang.toLowerCase())
    .sort((a, b) => score(b) - score(a))[0]
}

/** 手本を読み上げる */
export const speak = async (text: string, profile: Profile) => {
  speechSynthesis.cancel()
  if (!findVoice(profile)) await ready
  const voice = findVoice(profile)
  if (!voice) throw new Error('この端末にフランス語の読み上げ音声がありません。設定で追加してください')
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.voice = voice
  utterance.lang = voice.lang
  speechSynthesis.speak(utterance)
}

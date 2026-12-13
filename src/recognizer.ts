import { loadModel } from './model.ts'
import { decode, type Heard, type Profile } from './phones.ts'

const SAMPLE_RATE = 16_000

export const createRecognizer = async (profile: Profile, onProgress: (loaded: number, size: number) => void) => {
  const base = new URL(`/models/${profile.lang}/`, location.href)
  const worker = new Worker(new URL('./recognize.worker.ts', import.meta.url), { type: 'module' })
  const ask = (message: unknown, transfer: Transferable[] = []) =>
    new Promise<number[]>((resolve, reject) => {
      worker.onmessage = ({ data }) => (data.error ? reject(new Error(data.error)) : resolve(data.ids))
      worker.onerror = (event) => reject(new Error(event.message))
      worker.postMessage(message, transfer)
    })

  const { model, vocab } = await loadModel(base, onProgress)
  await ask({ model }, [model.buffer])

  return async (recording: Blob): Promise<Heard[]> => {
    // 16 kHz の OfflineAudioContext で読むと、その場で変換される
    const context = new OfflineAudioContext(1, 1, SAMPLE_RATE)
    const audio = (await context.decodeAudioData(await recording.arrayBuffer())).getChannelData(0)
    const ids = await ask({ audio })
    return decode(ids, audio.length / SAMPLE_RATE / ids.length, vocab, profile)
  }
}

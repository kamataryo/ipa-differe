/** 話している所だけの大きさ（RMS）。いちばん大きい所より 30 dB 以上小さい所は、間とみなして除く */
export const speechLevel = (samples: Float32Array, rate: number) => {
  const size = Math.round(rate * 0.02)
  const powers: number[] = []
  for (let i = 0; i + size <= samples.length; i += size) {
    let sum = 0
    for (let j = i; j < i + size; j++) sum += samples[j] ** 2
    powers.push(sum / size)
  }
  const gate = Math.max(...powers) / 1000
  const speech = powers.filter((p) => p > gate)
  return speech.length ? Math.sqrt(speech.reduce((a, b) => a + b, 0) / speech.length) : 0
}

/** 手本の声（macOS の Thomas）を同じ方法で測った大きさ */
const TARGET = 0.187
const KNEE = 0.7

/** 手本と同じ大きさにそろえる。はみ出す山は、割れないようになだらかに抑える */
export const matchLoudness = (samples: Float32Array, rate: number) => {
  const level = speechLevel(samples, rate)
  // 無音に近い録音の雑音を持ち上げすぎない
  const gain = level ? Math.min(TARGET / level, 10) : 1
  return samples.map((x) => {
    const y = Math.abs(x * gain)
    return Math.sign(x) * (y < KNEE ? y : KNEE + (1 - KNEE) * Math.tanh((y - KNEE) / (1 - KNEE)))
  })
}

const toWav = (samples: Float32Array, rate: number) => {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2))
  const text = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  view.setUint32(4, 36 + samples.length * 2, true)
  text(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, rate, true)
  view.setUint32(28, rate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  text(36, 'data')
  view.setUint32(40, samples.length * 2, true)
  samples.forEach((x, i) => view.setInt16(44 + i * 2, x * 0x7fff, true))
  return new Blob([view], { type: 'audio/wav' })
}

/** 録音を、手本と同じ大きさで再生できる形にする。音量は iOS では変えられないので、波形に掛けておく */
export const toPlayback = async (recording: Blob) => {
  const rate = 48_000
  const buffer = await new OfflineAudioContext(1, 1, rate).decodeAudioData(await recording.arrayBuffer())
  const audio = new Audio(URL.createObjectURL(toWav(matchLoudness(buffer.getChannelData(0), rate), rate)))
  audio.preload = 'auto'
  return audio
}

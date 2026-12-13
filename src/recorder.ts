/** 録音を始め、止める関数を返す */
export const startRecording = async () => {
  if (!navigator.mediaDevices) throw new Error('マイクは HTTPS のページでしか使えません')
  const stream = await navigator.mediaDevices.getUserMedia({
    // 通話用の加工は子音を削ることがあるので切る
    audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  })
  const recorder = new MediaRecorder(stream)
  const chunks: Blob[] = []
  recorder.ondataavailable = ({ data }) => chunks.push(data)
  recorder.start()

  return () =>
    new Promise<Blob>((resolve) => {
      recorder.onstop = () => {
        for (const track of stream.getTracks()) track.stop()
        resolve(new Blob(chunks, { type: recorder.mimeType }))
      }
      recorder.stop()
    })
}

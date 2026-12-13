import basicSsl from '@vitejs/plugin-basic-ssl'
import { defineConfig } from 'vite'

// WASM をマルチスレッドで動かすのに必要
const headers = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
}

export default defineConfig(({ mode }) => ({
  // マイクは HTTPS でないと使えないので、スマホで試すときだけ自己署名の証明書を使う
  plugins: mode === 'phone' ? [basicSsl()] : [],
  server: { headers },
  preview: { headers },
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['onnxruntime-web', 'espeak-ng'] },
}))

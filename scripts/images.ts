// OGP 画像とアイコンを SVG で描き、ブラウザのスクリーンショットで PNG にする（macOS の Google Chrome と sips を使う）
//   node scripts/images.ts
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const root = new URL('../', import.meta.url).pathname
const temp = mkdtempSync(join(tmpdir(), 'ipa-differe-'))

const screenshot = (svg: string, width: number, height: number, out: string) => {
  const page = join(temp, 'page.html')
  const sized = svg.replace('<svg ', `<svg width="${width}" height="${height}" `)
  writeFileSync(page, `<!doctype html><meta charset="utf-8"><style>body{margin:0}svg{display:block}</style>${sized}`)
  execFileSync(CHROME, [
    '--headless=new', '--hide-scrollbars', `--user-data-dir=${temp}/chrome`, `--window-size=${width},${height}`,
    `--screenshot=${out}`, `file://${page}`,
  ], { stdio: 'ignore' })
}

const icon = readFileSync(`${root}public/icon.svg`, 'utf8')
// 端末の側で角を丸めるので、PNG は四角いまま敷き詰める
screenshot(icon.replace(' rx="112"', ''), 512, 512, `${root}public/icon-512.png`)
for (const [size, name] of [[192, 'icon-192'], [180, 'apple-touch-icon']] as const) {
  execFileSync('sips', ['-z', `${size}`, `${size}`, `${root}public/icon-512.png`, '--out', `${root}public/${name}.png`], { stdio: 'ignore' })
}

// 手本と聞こえた音。空文字は何も置かない列
const top = ['l', 'e', '‿', 'z', 'ɑ̃', 'f', 'ɑ̃', ' ', 'a', 'ʁ', 'i', 'v', '']
const bottom = ['l', 'e', '', '–', 'ɑ̃', 'f', 'ɑ̃', ' ', 'a', 'ʁ', 'i', 'v', 'ɑ̃']
const widths = top.map((p) => ({ '‿': 44, ' ': 30 })[p] ?? 84)
const left = (i: number) => 80 + widths.slice(0, i).reduce((a, b) => a + b, 0)
const tile = (phone: string, i: number, y: number, wrong: boolean) => {
  if (top[i] === ' ') return ''
  const x = left(i)
  const box = top[i] === '‿' ? '' : `<rect x="${x}" y="${y}" width="76" height="96" rx="14" fill="${wrong ? '#4a2c17' : '#2c2c2c'}"/>`
  const center = x + (widths[i] - 8) / 2
  return `${box}<text x="${center}" y="${y + 66}" text-anchor="middle" font-size="54" ${wrong ? 'fill="#fb923c" font-weight="700"' : 'fill="#f2f2f2"'}>${phone}</text>`
}
const ogp = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" font-family="system-ui, sans-serif">
  <rect width="1200" height="630" fill="#121212"/>
  <svg x="76" y="62" width="112" height="112" viewBox="0 0 512 512">${icon.replace(/<\/?svg[^>]*>/g, '').replaceAll('#121212', '#2c2c2c')}</svg>
  <text x="216" y="144" font-size="72" font-weight="700" fill="#f2f2f2">IPA différé</text>
  <text x="80" y="306" font-size="84" fill="#f2f2f2">Les<tspan fill="#8a8a8a">‿</tspan>enfants arrivent</text>
  <path d="M80 322H204M522 322H784" stroke="#fb923c" stroke-width="6"/>
  <g>${top.map((p, i) => tile(p, i, 366, false)).join('')}</g>
  <g>${bottom.map((p, i) => tile(p, i, 472, p !== top[i] && p !== '')).join('')}</g>
</svg>
`
writeFileSync(`${root}design/ogp.svg`, ogp)
screenshot(ogp, 1200, 630, `${root}public/ogp.png`)
rmSync(temp, { recursive: true, force: true })

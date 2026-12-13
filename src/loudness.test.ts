import assert from 'node:assert/strict'
import { test } from 'node:test'
import { matchLoudness, speechLevel } from './loudness.ts'

const RATE = 16_000
// 1秒の声と、1秒の間
const voice = (amplitude: number) =>
  Float32Array.from({ length: RATE * 2 }, (_, i) => (i < RATE ? amplitude * Math.sin(i / 5) : 0))

test('小さい録音も大きい録音も、同じ大きさになる', () => {
  for (const amplitude of [0.05, 0.2, 0.6]) {
    const level = speechLevel(matchLoudness(voice(amplitude), RATE), RATE)
    assert.ok(Math.abs(level - 0.187) < 0.005, `${amplitude} → ${level}`)
  }
})

test('音割れせず、無音はそのまま', () => {
  const spiky = voice(0.05).map((x, i) => (i === 100 ? 0.9 : x))
  assert.ok(matchLoudness(spiky, RATE).every((x) => Math.abs(x) <= 1))
  assert.ok(matchLoudness(new Float32Array(RATE), RATE).every((x) => x === 0))
})

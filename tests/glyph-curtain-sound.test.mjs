import assert from "node:assert/strict"
import { test } from "node:test"

import { crossedStrands, stringPitch, VOICES } from "../components/ui/glyph-curtain-sound.ts"

const strands = [10, 20, 30].map((ax) => ({ ax, ay: 100, seg: 10, x: { length: 5 } }))
const sweep = (x0, x1, y = 120) => crossedStrands(strands, x0, y, x1, y)

test("sounds each string the pointer crosses, in travel order", () => {
  assert.deepEqual(sweep(0, 25), [0, 1])
  assert.deepEqual(sweep(35, 0), [2, 1, 0])
})

test("is silent above, below and between the strings", () => {
  assert.deepEqual(sweep(0, 35, 50), [])
  assert.deepEqual(sweep(0, 35, 200), [])
  assert.deepEqual(sweep(12, 18), [])
  assert.deepEqual(sweep(15, 15), [])
})

test("every voice climbs from its root, left to right, and sounds like no other", () => {
  for (const voice of Object.values(VOICES)) {
    const pitches = Array.from({ length: 40 }, (_, i) => stringPitch(voice, i, 40))
    assert.equal(pitches[0], voice.root)
    assert.deepEqual(pitches, pitches.toSorted((a, b) => a - b))
    assert.ok(pitches.at(-1) < 4000)
  }
  const tones = Object.values(VOICES).map((v) => JSON.stringify([v.wave, v.partials, v.decay]))
  assert.equal(new Set(tones).size, tones.length)
})

test("a move that lands on a string counts it once", () => {
  assert.deepEqual([...sweep(5, 10), ...sweep(10, 15)], [0])
})

import assert from "node:assert/strict"
import { test } from "node:test"

import { crossedStrands } from "../components/ui/glyph-curtain-sound.ts"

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

test("a move that lands on a string counts it once", () => {
  assert.deepEqual([...sweep(5, 10), ...sweep(10, 15)], [0])
})

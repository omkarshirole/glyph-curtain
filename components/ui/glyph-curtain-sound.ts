/** Sound for the Glyph Curtain: each string is a small chime, low on the left, high on the right. */

type HangingString = { ax: number; ay: number; seg: number; x: { length: number } }

/** Indices of the strings whose rest line the pointer's path crosses, in travel order. */
export function crossedStrands(strands: HangingString[], x0: number, y0: number, x1: number, y1: number): number[] {
  const hits: number[] = []
  strands.forEach((s, i) => {
    if ((x0 < s.ax) === (x1 < s.ax)) return
    const y = y0 + ((y1 - y0) * (s.ax - x0)) / (x1 - x0)
    if (y >= s.ay - s.seg / 2 && y <= s.ay + (s.x.length - 0.5) * s.seg) hits.push(i)
  })
  return x1 < x0 ? hits.reverse() : hits
}

const PENTATONIC = [0, 2, 4, 7, 9]
const NOTES = 15
const C4 = 261.63
const DECAY = 0.45
const STAGGER = 0.018
/** Keeps a trembling hand on one string from rattling it. */
const COOLDOWN = 0.09
const MAX_PER_MOVE = 4
const MAX_LIVE = 16

export type CurtainAudio = ReturnType<typeof createCurtainAudio>

export function createCurtainAudio(onRunning: () => void) {
  let ctx: AudioContext | null = null
  let out: GainNode | null = null
  let live = 0
  const lastPlayed = new Map<number, number>()

  const chime = (ctx: AudioContext, out: GainNode, freq: number, peak: number, at: number) => {
    const env = ctx.createGain()
    env.gain.setValueAtTime(0, at)
    env.gain.linearRampToValueAtTime(peak, at + 0.005)
    env.gain.exponentialRampToValueAtTime(0.0001, at + DECAY)
    env.connect(out)

    const body = ctx.createOscillator()
    body.frequency.value = freq
    body.connect(env)

    // An inharmonic overtone is what makes it a struck bead, not a beep.
    const ring = ctx.createOscillator()
    const ringGain = ctx.createGain()
    ring.frequency.value = freq * 2.76
    ringGain.gain.value = 0.25
    ring.connect(ringGain).connect(env)

    live++
    body.onended = () => {
      live--
      env.disconnect()
    }
    for (const osc of [body, ring]) {
      osc.start(at)
      osc.stop(at + DECAY)
    }
  }

  return {
    /** Browsers keep audio blocked until a click, tap or key press, so call this from one. */
    unlock() {
      if (!ctx) {
        const created = new AudioContext()
        created.onstatechange = () => {
          if (created.state === "running") onRunning()
        }
        out = created.createGain()
        out.gain.value = 0.5
        out.connect(created.createDynamicsCompressor()).connect(created.destination)
        ctx = created
      }
      if (ctx.state !== "running") ctx.resume().catch(() => {})
    },

    /** Speed is in px/ms: a faster hand strikes harder. */
    play(hits: number[], total: number, speed: number) {
      if (!ctx || !out || ctx.state !== "running") return
      const now = ctx.currentTime
      const ready = hits.filter((i) => now - (lastPlayed.get(i) ?? -1) >= COOLDOWN)
      const count = Math.min(ready.length, MAX_PER_MOVE, MAX_LIVE - live)
      const peak = 0.04 + 0.12 * Math.min(1, speed / 1.5)
      for (let k = 0; k < count; k++) {
        // a fast sweep crosses many strings: play a few, spread across the whole move
        const i = ready[count === 1 ? 0 : Math.round((k * (ready.length - 1)) / (count - 1))]
        const degree = Math.round((i / Math.max(1, total - 1)) * (NOTES - 1))
        const semitones = PENTATONIC[degree % 5] + 12 * Math.floor(degree / 5)
        chime(ctx, out, C4 * 2 ** (semitones / 12), peak, now + k * STAGGER)
        lastPlayed.set(i, now)
      }
    },

    close() {
      ctx?.close().catch(() => {})
      ctx = out = null
    },
  }
}

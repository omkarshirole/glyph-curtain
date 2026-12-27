/** Sound for the Glyph Curtain: each string plays one note, low on the left, high on the right. */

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

export interface CurtainVoice {
  /** Pitch of the leftmost string, in Hz. */
  root: number
  /** Semitones above the root, repeated each octave. */
  scale: number[]
  wave: OscillatorType
  /** Overtones as [multiple of the note, loudness]. Uneven multiples ring like metal or wood. */
  partials: [number, number][]
  /** Seconds for a note to die away. */
  decay: number
  /** Semitones the note slides up from when plucked. */
  bend?: number
  /** Quick repeats of each note, for a strummed tremolo. */
  strikes?: number
  /** Low-pass filter, as a multiple of the note: lower is woodier. */
  cutoff?: number
}

const CHIME: CurtainVoice = { root: 261.63, scale: [0, 2, 4, 7, 9], wave: "sine", partials: [[1, 1], [2.76, 0.25]], decay: 0.45 }

export const VOICES = {
  /** Vietnam: a short, dry knock like a t'rung, the bamboo xylophone. */
  bamboo: { root: 196, scale: [0, 3, 5, 7, 10], wave: "sine", partials: [[1, 1], [3.93, 0.4], [9.2, 0.12]], decay: 0.22 },
  /** China: a bright zither string that slides into its note. */
  guzheng: { root: 196, scale: [0, 2, 4, 7, 9], wave: "triangle", partials: [[1, 1], [2, 0.5], [3, 0.3], [5, 0.12]], decay: 0.95, bend: 0.8 },
  /** Japan: a slow bronze bell in the hirajoshi-like "in" scale. */
  templeBell: { root: 220, scale: [0, 1, 5, 7, 8], wave: "sine", partials: [[0.5, 0.4], [1, 1], [2.4, 0.45], [4.6, 0.15]], decay: 1.7 },
  /** Kazakhstan: a low, woody two-string lute. */
  dombra: { root: 146.83, scale: [0, 2, 3, 7, 10], wave: "sawtooth", partials: [[1, 1], [1.006, 0.6]], decay: 0.34, cutoff: 4 },
  /** Russia: a balalaika's fast strummed tremolo, in a minor key. */
  balalaika: { root: 246.94, scale: [0, 2, 3, 7, 8], wave: "triangle", partials: [[1, 1], [2, 0.55], [4, 0.2]], decay: 0.26, strikes: 3 },
  /** India: a sitar string, bent up into the note, in the raga Hamsadhwani. */
  sitar: { root: 138.59, scale: [0, 2, 4, 7, 11], wave: "sawtooth", partials: [[1, 1], [2.004, 0.5], [3.01, 0.35]], decay: 1.3, bend: 1.6, cutoff: 7 },
} satisfies Record<string, CurtainVoice>

const NOTES = 15

/** The pitch of string i of total, climbing the voice's scale from left to right. */
export function stringPitch(voice: CurtainVoice, i: number, total: number): number {
  const degree = Math.round((i / Math.max(1, total - 1)) * (NOTES - 1))
  const n = voice.scale.length
  return voice.root * 2 ** (voice.scale[degree % n] / 12 + Math.floor(degree / n))
}

const STRIKE_GAP = 0.075
const STAGGER = 0.018
/** Keeps a trembling hand on one string from rattling it. */
const COOLDOWN = 0.09
const MAX_PER_MOVE = 4
const MAX_LIVE = 32

export type CurtainAudio = ReturnType<typeof createCurtainAudio>

export function createCurtainAudio(onRunning: () => void) {
  let ctx: AudioContext | null = null
  let out: GainNode | null = null
  let live = 0
  const lastPlayed = new Map<number, number>()

  const strike = (ctx: AudioContext, out: GainNode, voice: CurtainVoice, freq: number, peak: number, at: number) => {
    const end = at + voice.decay
    const env = ctx.createGain()
    env.gain.setValueAtTime(0, at)
    env.gain.linearRampToValueAtTime(peak, at + 0.005)
    env.gain.exponentialRampToValueAtTime(0.0001, end)
    env.connect(out)

    let into: AudioNode = env
    if (voice.cutoff) {
      const filter = ctx.createBiquadFilter()
      filter.frequency.value = freq * voice.cutoff
      filter.connect(env)
      into = filter
    }

    const loudness = voice.partials.reduce((sum, [, gain]) => sum + gain, 0)
    const oscillators = voice.partials.map(([ratio, gain]) => {
      const osc = ctx.createOscillator()
      const level = ctx.createGain()
      osc.type = voice.wave
      osc.frequency.value = freq * ratio
      if (voice.bend) {
        osc.detune.setValueAtTime(-100 * voice.bend, at)
        osc.detune.linearRampToValueAtTime(0, at + 0.07)
      }
      level.gain.value = gain / loudness
      osc.connect(level).connect(into)
      osc.start(at)
      osc.stop(end)
      return osc
    })

    live++
    oscillators[0].onended = () => {
      live--
      env.disconnect()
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
    play(hits: number[], total: number, speed: number, voice: CurtainVoice = CHIME) {
      if (!ctx || !out || ctx.state !== "running") return
      const now = ctx.currentTime
      const strikes = voice.strikes ?? 1
      const ready = hits.filter((i) => now - (lastPlayed.get(i) ?? -1) >= COOLDOWN)
      const count = Math.min(ready.length, MAX_PER_MOVE, Math.floor((MAX_LIVE - live) / strikes))
      const peak = 0.06 + 0.16 * Math.min(1, speed / 1.5)
      for (let k = 0; k < count; k++) {
        // a fast sweep crosses many strings: play a few, spread across the whole move
        const i = ready[count === 1 ? 0 : Math.round((k * (ready.length - 1)) / (count - 1))]
        const pitch = stringPitch(voice, i, total)
        for (let n = 0; n < strikes; n++) strike(ctx, out, voice, pitch, peak * 0.75 ** n, now + k * STAGGER + n * STRIKE_GAP)
        lastPlayed.set(i, now)
      }
    },

    close() {
      ctx?.close().catch(() => {})
      ctx = out = null
    },
  }
}

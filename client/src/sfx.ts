/** Every sound effect is made here with Web Audio. There are no sound files. */
const MUTE_KEY = 'chot-muted'

let context: AudioContext | null = null
let output: GainNode | null = null
let muted = localStorage.getItem(MUTE_KEY) === 'yes'

export const isMuted = () => muted

export function setMuted(value: boolean): void {
  muted = value
  localStorage.setItem(MUTE_KEY, value ? 'yes' : 'no')
  if (output) output.gain.value = value ? 0 : 0.5
}

interface Tone {
  at?: number
  for: number
  from: number
  to?: number
  type?: OscillatorType
  gain?: number
  /** Wobbles the pitch, in Hz. */
  wobble?: number
  lowpass?: number
}

function tone(ctx: AudioContext, out: AudioNode, options: Tone): void {
  const { at = 0, for: length, from, to = from, type = 'triangle', gain = 0.3, wobble, lowpass } = options
  const start = ctx.currentTime + at
  const end = start + length
  const oscillator = ctx.createOscillator()
  oscillator.type = type
  oscillator.frequency.setValueAtTime(from, start)
  oscillator.frequency.exponentialRampToValueAtTime(to, end)
  const volume = ctx.createGain()
  volume.gain.setValueAtTime(0.0001, start)
  volume.gain.exponentialRampToValueAtTime(gain, start + Math.min(0.015, length / 4))
  volume.gain.exponentialRampToValueAtTime(0.0001, end)

  if (wobble) {
    const lfo = ctx.createOscillator()
    const depth = ctx.createGain()
    lfo.frequency.value = 7
    depth.gain.value = wobble
    lfo.connect(depth).connect(oscillator.frequency)
    lfo.start(start)
    lfo.stop(end)
  }
  if (lowpass) {
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = lowpass
    oscillator.connect(filter).connect(volume).connect(out)
  } else oscillator.connect(volume).connect(out)
  oscillator.start(start)
  oscillator.stop(end)
}

function noise(ctx: AudioContext, out: AudioNode, at: number, length: number, pitch: number, gain: number): void {
  const start = ctx.currentTime + at
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2
  const source = ctx.createBufferSource()
  source.buffer = buffer
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = pitch
  const volume = ctx.createGain()
  volume.gain.value = gain
  source.connect(filter).connect(volume).connect(out)
  source.start(start)
}

type Player = (ctx: AudioContext, out: AudioNode) => void

const coins: Player = (ctx, out) => {
  for (let i = 0; i < 14; i++) {
    const from = 1700 + Math.random() * 1600
    tone(ctx, out, { at: 0.45 + i * 0.065, for: 0.16, from, type: 'square', gain: 0.045 })
  }
}

const SOUNDS = {
  /** Stamp thump, gong, fanfare, coins. */
  chot: (ctx, out) => {
    noise(ctx, out, 0, 0.28, 900, 1)
    tone(ctx, out, { for: 0.4, from: 150, to: 38, type: 'sine', gain: 1 })
    tone(ctx, out, { at: 0.02, for: 1.4, from: 196, to: 190, gain: 0.25, wobble: 3 })
    ;[523, 659, 784, 1047].forEach((from, i) =>
      tone(ctx, out, { at: 0.22 + i * 0.09, for: i === 3 ? 0.6 : 0.16, from, type: 'square', gain: 0.12, lowpass: 3000 }),
    )
    coins(ctx, out)
  },
  sold: (ctx, out) => {
    noise(ctx, out, 0, 0.18, 1200, 0.6)
    tone(ctx, out, { at: 0.08, for: 0.2, from: 659, gain: 0.25 })
    tone(ctx, out, { at: 0.24, for: 0.5, from: 988, gain: 0.25 })
    coins(ctx, out)
  },
  /** A squeaky stamp, then a very disappointed trombone. */
  fail: (ctx, out) => {
    tone(ctx, out, { for: 0.14, from: 800, to: 1700, type: 'sine', gain: 0.35 })
    tone(ctx, out, { at: 0.14, for: 0.12, from: 1500, to: 600, type: 'sine', gain: 0.3 })
    ;[233, 220, 208].forEach((from, i) =>
      tone(ctx, out, { at: 0.34 + i * 0.23, for: 0.21, from, to: from * 0.97, type: 'sawtooth', gain: 0.28, lowpass: 900 }),
    )
    tone(ctx, out, { at: 1.03, for: 0.5, from: 196, to: 165, type: 'sawtooth', gain: 0.3, lowpass: 800, wobble: 9 })
  },
  /** Boing, then a shove. */
  cutIn: (ctx, out) => {
    tone(ctx, out, { for: 0.42, from: 130, to: 520, type: 'sine', gain: 0.5, wobble: 45 })
    noise(ctx, out, 0.28, 0.16, 700, 0.8)
  },
  walkAway: (ctx, out) => {
    ;[392, 330, 262, 196].forEach((from, i) =>
      tone(ctx, out, { at: i * 0.17, for: 0.16, from, to: from * 0.94, gain: 0.25 }),
    )
  },
  /** A shop bell as a new tourist arrives. */
  arrive: (ctx, out) => {
    ;[1319, 1047].forEach((from, i) => tone(ctx, out, { at: i * 0.16, for: 0.5, from, type: 'sine', gain: 0.25 }))
  },
  flip: (ctx, out) => {
    for (let i = 0; i < 4; i++) noise(ctx, out, i * 0.045, 0.035, 3500, 0.45)
  },
  up: (ctx, out) => tone(ctx, out, { for: 0.3, from: 330, to: 740, gain: 0.25 }),
  down: (ctx, out) => tone(ctx, out, { for: 0.35, from: 330, to: 140, gain: 0.3 }),
  /** Very short, because the player's microphone is about to open. */
  turn: (ctx, out) => tone(ctx, out, { for: 0.09, from: 880, type: 'sine', gain: 0.25 }),
} satisfies Record<string, Player>

export type Sound = keyof typeof SOUNDS

export function play(sound: Sound): void {
  if (muted) return
  if (!context || !output) {
    context = new AudioContext()
    output = context.createGain()
    output.gain.value = 0.5
    output.connect(context.destination)
  }
  // Browsers keep sound off until the first click or key press, for example after a refresh.
  if (context.state === 'suspended') void context.resume()
  SOUNDS[sound](context, output)
}

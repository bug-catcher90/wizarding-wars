let ctx: AudioContext | null = null
let master: GainNode | null = null
let volume = 0.7

function ac(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!ctx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    ctx = new Ctor()
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

function dest(): GainNode | null {
  const audio = ac()
  if (!audio) return null
  if (!master) {
    master = audio.createGain()
    master.gain.value = volume
    master.connect(audio.destination)
  }
  return master
}

export function setMasterVolume(v: number) {
  volume = Math.min(1, Math.max(0, v))
  if (master) master.gain.value = volume
}

function beep(freq: number, dur: number, type: OscillatorType, gain = 0.05, slide?: number) {
  const audio = ac()
  const out = dest()
  if (!audio || !out) return
  const t = audio.currentTime
  const osc = audio.createOscillator()
  const g = audio.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t)
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slide), t + dur)
  g.gain.setValueAtTime(gain * volume, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  osc.connect(g)
  g.connect(out)
  osc.start(t)
  osc.stop(t + dur + 0.02)
}

export const sfx = {
  ui: () => beep(440, 0.08, 'triangle', 0.04),
  confirm: () => {
    beep(523, 0.12, 'triangle', 0.05)
    beep(784, 0.18, 'sine', 0.04)
  },
  sort: () => {
    beep(392, 0.4, 'sine', 0.06, 880)
  },
  cast: (high = 720) => beep(high, 0.16, 'sawtooth', 0.035, 180),
  hit: () => beep(160, 0.12, 'square', 0.05, 70),
  shield: () => beep(880, 0.1, 'triangle', 0.04, 420),
  loot: () => beep(660, 0.14, 'sine', 0.045, 990),
  hurt: () => beep(120, 0.2, 'sawtooth', 0.06, 60),
  win: () => {
    beep(523, 0.2, 'triangle', 0.05)
    beep(659, 0.25, 'triangle', 0.05)
    beep(784, 0.4, 'sine', 0.05)
  },
  lose: () => beep(196, 0.5, 'triangle', 0.05, 90),
}

export function unlockAudio() {
  ac()
}

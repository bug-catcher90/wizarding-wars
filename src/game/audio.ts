let ctx: AudioContext | null = null
let master: GainNode | null = null
let volume = 0.7
let voices = 0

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

function beep(freq: number, dur: number, type: OscillatorType, gain = 0.05, slide?: number, pan = 0) {
  const audio = ac()
  const out = dest()
  if (!audio || !out || voices > 10) return
  voices += 1
  const t = audio.currentTime
  const osc = audio.createOscillator()
  const g = audio.createGain()
  const panner = audio.createStereoPanner()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t)
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slide), t + dur)
  g.gain.setValueAtTime(gain, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  panner.pan.value = Math.max(-1, Math.min(1, pan))
  osc.connect(g)
  g.connect(panner)
  panner.connect(out)
  osc.start(t)
  osc.stop(t + dur + 0.02)
  osc.onended = () => {
    voices = Math.max(0, voices - 1)
  }
}

function panFrom(x: number, z: number, listener: { x: number; z: number; yaw: number }) {
  const dx = x - listener.x
  const dz = z - listener.z
  const right = dx * Math.cos(listener.yaw) - dz * Math.sin(listener.yaw)
  const ahead = dx * Math.sin(listener.yaw) + dz * Math.cos(listener.yaw)
  const dist = Math.hypot(dx, dz)
  return { pan: Math.max(-1, Math.min(1, right / 8)), gain: Math.max(0.15, 1 - dist / 28), ahead }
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
  step: (wet = false) => beep(wet ? 180 : 90, 0.05, 'triangle', 0.02, wet ? 120 : 60),
  land: () => beep(70, 0.08, 'sine', 0.03, 40),
  deny: () => beep(140, 0.08, 'square', 0.03, 90),
  reload: () => beep(220, 0.12, 'triangle', 0.03, 360),
  door: (x: number, z: number, listener: { x: number; z: number; yaw: number }, kind: 'hinge' | 'latch' | 'shut') => {
    const placed = panFrom(x, z, listener)
    if (kind === 'hinge') beep(180, 0.12, 'triangle', 0.028 * placed.gain, 90, placed.pan)
    else if (kind === 'shut') beep(90, 0.09, 'square', 0.04 * placed.gain, 50, placed.pan)
    else beep(240, 0.07, 'triangle', 0.035 * placed.gain, 140, placed.pan)
  },
  world: (x: number, z: number, listener: { x: number; z: number; yaw: number }, kind: 'cast' | 'hit' | 'step') => {
    const placed = panFrom(x, z, listener)
    const freq = kind === 'hit' ? 150 : kind === 'step' ? 80 : 520
    beep(freq, kind === 'step' ? 0.04 : 0.1, kind === 'hit' ? 'square' : 'triangle', 0.03 * placed.gain, kind === 'cast' ? 180 : 50, placed.pan)
  },
}

export function unlockAudio() {
  ac()
}

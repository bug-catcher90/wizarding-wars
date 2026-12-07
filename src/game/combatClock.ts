import { BALANCE } from '../data/balance'
import { CATALOG_BY_ID } from '../data/spellKit'
import { wandStats, type WandPatternId } from '../data/wands'

const UTILITY: Record<string, { windup: number; recovery: number; cooldown: number }> = {
  skybind: { windup: BALANCE.spells.skybind.windup, recovery: BALANCE.spells.skybind.recovery, cooldown: BALANCE.spells.skybind.cooldown },
  downfall: { windup: BALANCE.spells.downfall.windup, recovery: BALANCE.spells.downfall.recovery, cooldown: BALANCE.spells.downfall.cooldown },
  repulse: { windup: BALANCE.spells.repulse.windup, recovery: BALANCE.spells.repulse.recovery, cooldown: BALANCE.spells.repulse.cooldown },
  frostbind: { windup: BALANCE.spells.frostbind.windup, recovery: BALANCE.spells.frostbind.recovery, cooldown: BALANCE.spells.frostbind.cooldown },
  'prism-wall': { windup: BALANCE.spells.prism.windup, recovery: BALANCE.spells.prism.recovery, cooldown: BALANCE.spells.prism.cooldown },
  'echo-mark': { windup: BALANCE.spells.echo.windup, recovery: BALANCE.spells.echo.recovery, cooldown: BALANCE.spells.echo.cooldown },
  'rift-step': { windup: BALANCE.spells.rift.windup, recovery: BALANCE.spells.rift.recovery, cooldown: BALANCE.spells.rift.cooldown },
  'gale-leap': { windup: BALANCE.spells.gale.windup, recovery: BALANCE.spells.gale.recovery, cooldown: BALANCE.spells.gale.cooldown },
}

export function specFor(id: string, pattern: WandPatternId): CastSpec | null {
  if (!id) return null
  const wand = wandStats(pattern)
  const basic = id === 'basic-bolt'
  const attack = basic || CATALOG_BY_ID[id]?.role === 'attack'
  if (attack) {
    // Slotted attacks fire once per click. A machine-gun wand keeps its short
    // interval, so several clicks a second still empty the magazine.
    const recovery = wand.auto ? Math.max(0.08, wand.interval) : wand.recovery > 0 ? wand.recovery : wand.interval
    return {
      id,
      attack: true,
      windup: wand.windup,
      recovery,
      cooldown: 0,
      auto: basic && wand.auto,
      interval: wand.interval,
      charge: basic ? wand.charge : 0,
      chargeHold: basic ? wand.chargeHold : 0,
      magazine: wand.magazine,
    }
  }
  const timing = UTILITY[id]
  if (!timing) return null
  return { id, attack: false, windup: timing.windup, recovery: timing.recovery, cooldown: timing.cooldown, auto: false, interval: 0, charge: 0, chargeHold: 0, magazine: 0 }
}

export type CastSpec = {
  id: string
  attack: boolean
  windup: number
  recovery: number
  cooldown: number
  auto: boolean
  interval: number
  charge: number
  chargeHold: number
  magazine: number
}

export type Clock = {
  t: number
  ready: number
  windup: { spec: CastSpec; at: number } | null
  charge: { spec: CastSpec; started: number } | null
  auto: CastSpec | null
  nextAuto: number
  reloadAt: number
  mag: number
  magMax: number
  buffer: { spec: CastSpec; until: number } | null
  switchUntil: number
  wardUntil: number
  rolling: boolean
  cds: Record<string, number>
}

export function freshClock(mag = Number.POSITIVE_INFINITY): Clock {
  return {
    t: 0,
    ready: 0,
    windup: null,
    charge: null,
    auto: null,
    nextAuto: 0,
    reloadAt: 0,
    mag,
    magMax: mag,
    buffer: null,
    switchUntil: 0,
    wardUntil: 0,
    rolling: false,
    cds: {},
  }
}

function copy(c: Clock): Clock {
  return { ...c, cds: { ...c.cds } }
}

function busy(c: Clock) {
  return c.rolling || c.t < c.switchUntil || c.reloadAt > c.t || c.t < c.wardUntil || c.windup != null || c.charge != null
}

function canBegin(c: Clock) {
  return !busy(c) && c.t + 1e-6 >= c.ready
}

export function beginCast(c: Clock, spec: CastSpec): { clock: Clock; release: CastSpec | null } {
  const clock = copy(c)
  if (!canBegin(clock)) {
    if (clock.t >= clock.ready - BALANCE.cast.buffer && !clock.rolling && clock.t >= clock.switchUntil) {
      clock.buffer = { spec, until: clock.ready + BALANCE.cast.buffer }
    }
    return { clock, release: null }
  }
  if (!spec.attack && (clock.cds[spec.id] ?? 0) > 0) return { clock, release: null }
  if (spec.magazine > 0 && clock.mag <= 0) return { clock, release: null }
  if (spec.auto) {
    clock.auto = spec
    if (clock.t + 1e-6 >= clock.nextAuto) return commit(clock, spec)
    return { clock, release: null }
  }
  if (spec.charge > 0) {
    clock.charge = { spec, started: clock.t }
    clock.buffer = null
    return { clock, release: null }
  }
  clock.buffer = null
  if (spec.windup <= 0) return commit(clock, spec)
  clock.windup = { spec, at: clock.t + spec.windup }
  return { clock, release: null }
}

export function releaseButton(c: Clock): { clock: Clock; release: CastSpec | null } {
  const clock = copy(c)
  clock.auto = null
  if (!clock.charge) return { clock, release: null }
  const held = clock.t - clock.charge.started
  const spec = clock.charge.spec
  clock.charge = null
  if (held + 1e-6 >= spec.charge && held <= spec.charge + spec.chargeHold + 1e-6) return commit(clock, spec)
  return { clock, release: null }
}

export function advanceClock(c: Clock, dt: number): { clock: Clock; release: CastSpec | null } {
  const clock = copy(c)
  clock.t += dt
  for (const id of Object.keys(clock.cds)) clock.cds[id] = Math.max(0, clock.cds[id] - dt)
  let release: CastSpec | null = null
  if (clock.windup && clock.t + 1e-6 >= clock.windup.at) {
    const spec = clock.windup.spec
    clock.windup = null
    const fired = commit(clock, spec)
    return { clock: fired.clock, release: fired.release }
  }
  if (clock.auto && clock.t + 1e-6 >= clock.nextAuto && canBegin({ ...clock, auto: null })) {
    const fired = commit(clock, clock.auto)
    return { clock: { ...fired.clock, auto: clock.auto }, release: fired.release }
  }
  if (clock.charge && clock.t - clock.charge.started > clock.charge.spec.charge + clock.charge.spec.chargeHold) {
    clock.charge = null
  }
  if (clock.reloadAt > 0 && clock.t + 1e-6 >= clock.reloadAt) {
    clock.mag = clock.magMax
    clock.reloadAt = 0
  }
  if (clock.buffer && clock.t <= clock.buffer.until && canBegin(clock)) {
    const spec = clock.buffer.spec
    clock.buffer = null
    return beginCast(clock, spec)
  }
  if (clock.buffer && clock.t > clock.buffer.until) clock.buffer = null
  return { clock, release }
}

function commit(c: Clock, spec: CastSpec): { clock: Clock; release: CastSpec | null } {
  const clock = copy(c)
  if (spec.magazine > 0) {
    if (clock.mag <= 0) return { clock, release: null }
    clock.mag -= 1
  }
  const gap = spec.auto ? spec.interval : spec.recovery
  clock.ready = clock.t + gap
  clock.nextAuto = clock.t + (spec.interval || spec.recovery)
  if (!spec.attack && spec.cooldown > 0) clock.cds[spec.id] = spec.cooldown
  clock.windup = null
  return { clock, release: spec }
}

export function startReload(c: Clock, seconds: number, magMax: number): Clock {
  if (magMax <= 0 || !Number.isFinite(magMax) || c.mag >= magMax || c.reloadAt > c.t) return c
  return { ...copy(c), reloadAt: c.t + seconds, magMax, auto: null, charge: null, windup: null }
}

export function cancelReload(c: Clock): Clock {
  return { ...copy(c), reloadAt: 0 }
}

export function beginSwitch(c: Clock, seconds: number): Clock {
  return { ...copy(c), switchUntil: c.t + seconds, charge: null, windup: null, auto: null, reloadAt: 0, buffer: null }
}

export function beginWard(c: Clock): Clock {
  if (c.t < c.wardUntil) return c
  return { ...copy(c), wardUntil: c.t + BALANCE.ward.duration, windup: null, charge: null, auto: null, buffer: null, ready: Math.max(c.ready, c.t + BALANCE.ward.duration + BALANCE.ward.recover) }
}

export function clearCombat(c: Clock): Clock {
  return { ...copy(c), windup: null, charge: null, auto: null, buffer: null, reloadAt: 0 }
}

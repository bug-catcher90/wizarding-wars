import { counterLidBlocks, pushOutOfCounterLid } from '../game/counterLid'
import { pointInDoor, pushOutOfDoors, sweepDoors } from '../game/doors'

export type Collider = {
  x: number
  z: number
  w: number
  d: number
  /** Top of the volume, in meters. Omitted volumes rise high enough to count as a wall. */
  h?: number
  /** Bottom of the volume. Omitted volumes start at the ground. */
  base?: number
  /** A ledge the player can mantle and stand on. */
  climb?: boolean
  /** A tread the player walks up when it is within the step height. */
  stair?: boolean
  /** Foliage, glass, water, and cloth. They do not stop the body or a spell. */
  pass?: boolean
  /** Glass. Spells and bodies pass; the shoulder camera treats it as a wall. */
  lens?: boolean
  /** How far inside the top face the feet must be before standOn accepts it. */
  inset?: number
}

let solids: Collider[] = []
let bound = 120
let terrainFn: (x: number, z: number) => number = () => 0

export type Blocker = {
  reason: 'solid' | 'step'
  x: number
  z: number
  w: number
  d: number
  base: number
  top: number
  stair?: boolean
  climb?: boolean
  fromY: number
  toY: number
}

let lastBlock: Blocker | null = null

/** The volume or terrain step that rejected the latest moveBody, if any. */
export function lastBlocker() {
  return lastBlock
}

export function blockLabel(hit: Blocker | null) {
  if (!hit) return 'clear'
  if (hit.reason === 'step') {
    return `terrain step ${hit.fromY.toFixed(2)} → ${hit.toY.toFixed(2)} at ${hit.x.toFixed(2)}, ${hit.z.toFixed(2)}`
  }
  const kind = hit.stair ? 'stair' : hit.climb ? 'ledge' : 'solid'
  return `${kind} ${hit.w.toFixed(2)}×${hit.d.toFixed(2)} m at ${hit.x.toFixed(2)}, ${hit.z.toFixed(2)} y ${hit.base.toFixed(2)}–${hit.top.toFixed(2)}`
}

/** The live match, sandbox, and duel all bind the Bellhollow solids. */
export function bindWorld(next: Collider[], nextBound: number) {
  solids = next
  bound = nextBound
}

/** Height of the walkable ground. Buildings and ledges sit on top of this. */
export function bindTerrain(fn: (x: number, z: number) => number) {
  terrainFn = fn
}

export function terrainAt(x: number, z: number) {
  return terrainFn(x, z)
}

export function worldSolids() {
  return solids
}

export function worldBound() {
  return bound
}

function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v))
}

/** Highest tread or ledge the feet can stand on, or the terrain under them. */
export function standOn(x: number, z: number, feet: number) {
  let ground = terrainAt(x, z)
  for (const c of solids) {
    if (c.pass || c.h == null || (!c.climb && !c.stair)) continue
    const inset = c.inset ?? (c.stair ? 0 : 0.18)
    if (Math.abs(x - c.x) > c.w / 2 - inset || Math.abs(z - c.z) > c.d / 2 - inset) continue
    if (feet + 0.35 >= c.h && feet <= c.h + 0.55) ground = Math.max(ground, c.h)
  }
  return ground
}

/**
 * Slide a capsule out of solid volumes. The playable square clamps flight and blinks.
 * A short step that would climb more than the step height is refused. `ox`/`oz` are the
 * position the body is coming from; they default to the destination so a clearance test
 * does not reject the point it is sampling.
 */
export function moveBody(x: number, z: number, r: number, feet = 0, body = 1.8, ox = x, oz = z) {
  let nx = clamp(x, -bound, bound)
  let nz = clamp(z, -bound, bound)
  lastBlock = null
  let worst = 0
  for (const c of solids) {
    if (c.pass) continue
    const top = c.h ?? 40
    const bottom = c.base ?? 0
    if ((c.climb || c.stair) && feet + 0.45 >= top) continue
    if (c.stair && top <= feet + 0.32) continue
    if (bottom >= feet + body - 0.08) continue
    if (top <= feet + 0.04) continue
    const hx = c.w / 2 + r
    const hz = c.d / 2 + r
    const dx = nx - c.x
    const dz = nz - c.z
    if (Math.abs(dx) < hx && Math.abs(dz) < hz) {
      const px = hx - Math.abs(dx)
      const pz = hz - Math.abs(dz)
      const pen = Math.min(px, pz)
      if (pen > worst) {
        worst = pen
        lastBlock = {
          reason: 'solid',
          x: c.x,
          z: c.z,
          w: c.w,
          d: c.d,
          base: bottom,
          top,
          stair: c.stair,
          climb: c.climb,
          fromY: feet,
          toY: feet,
        }
      }
      if (px < pz) nx += dx > 0 ? px : -px
      else nz += dz > 0 ? pz : -pz
    }
  }
  const swung = pushOutOfDoors(nx, nz, r, feet, body)
  nx = swung.x
  nz = swung.z
  const lid = pushOutOfCounterLid(nx, nz, r, feet, body)
  nx = lid.x
  nz = lid.z
  nx = clamp(nx, -bound, bound)
  nz = clamp(nz, -bound, bound)
  const horiz = Math.hypot(nx - ox, nz - oz)
  const rise = terrainAt(nx, nz)
  if (horiz > 0.001 && horiz < 1.25 && rise > feet + 0.36) {
    const xOk = terrainAt(nx, oz) <= feet + 0.36
    const zOk = terrainAt(ox, nz) <= feet + 0.36
    if (xOk && !zOk) nz = oz
    else if (zOk && !xOk) nx = ox
    else {
      nx = ox
      nz = oz
    }
    nx = clamp(nx, -bound, bound)
    nz = clamp(nz, -bound, bound)
    if (Math.hypot(nx - ox, nz - oz) < 0.02) {
      lastBlock = {
        reason: 'step',
        x: x,
        z,
        w: 0,
        d: 0,
        base: feet,
        top: rise,
        fromY: feet,
        toY: rise,
      }
    }
  }
  return { x: nx, z: nz }
}

/** Meters of open air above the feet before the next solid underside. */
export function headClearance(x: number, z: number, r: number, feet: number) {
  let room = 12
  for (const c of solids) {
    if (c.pass) continue
    const bottom = c.base ?? 0
    const top = c.h ?? 40
    if (top <= feet + 0.2) continue
    if (bottom <= feet + 0.2) continue
    if (c.stair && bottom <= feet + 0.55) continue
    if (Math.abs(x - c.x) >= c.w / 2 + r || Math.abs(z - c.z) >= c.d / 2 + r) continue
    room = Math.min(room, bottom - feet)
  }
  return room
}

function slab(p0: number, p1: number, min: number, max: number, tmin: number, tmax: number) {
  const d = p1 - p0
  if (Math.abs(d) < 1e-8) {
    if (p0 < min || p0 > max) return null
    return { tmin, tmax }
  }
  let a = (min - p0) / d
  let b = (max - p0) / d
  if (a > b) {
    const swap = a
    a = b
    b = swap
  }
  const nextMin = Math.max(tmin, a)
  const nextMax = Math.min(tmax, b)
  if (nextMin > nextMax) return null
  return { tmin: nextMin, tmax: nextMax }
}

/**
 * Earliest solid hit along a segment, as a 0–1 fraction.
 * A bolt that jumps a thin wall in one step still hits the wall.
 */
export function sweepBlocked(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
  let best: number | null = null
  for (const c of solids) {
    if (c.pass) continue
    const top = c.h ?? 40
    const bottom = c.base ?? 0
    let span = slab(x0, x1, c.x - c.w / 2, c.x + c.w / 2, 0, 1)
    if (!span) continue
    span = slab(y0, y1, bottom, top, span.tmin, span.tmax)
    if (!span) continue
    span = slab(z0, z1, c.z - c.d / 2, c.z + c.d / 2, span.tmin, span.tmax)
    if (!span) continue
    if (span.tmin < 0 || span.tmin > 1) continue
    if (best == null || span.tmin < best) best = span.tmin
  }
  const leaf = sweepDoors(x0, y0, z0, x1, y1, z1)
  if (leaf != null && (best == null || leaf < best)) best = leaf
  if (best == null) return null
  return { t: best, x: x0 + (x1 - x0) * best, y: y0 + (y1 - y0) * best, z: z0 + (z1 - z0) * best }
}

/** The camera sweep. Glazing counts, so the lens cannot sit in the yard outside a window. */
export function sweepCamera(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
  let best: number | null = null
  for (const c of solids) {
    if (c.pass && !c.lens) continue
    const top = c.h ?? 40
    const bottom = c.base ?? 0
    let span = slab(x0, x1, c.x - c.w / 2, c.x + c.w / 2, 0, 1)
    if (!span) continue
    span = slab(y0, y1, bottom, top, span.tmin, span.tmax)
    if (!span) continue
    span = slab(z0, z1, c.z - c.d / 2, c.z + c.d / 2, span.tmin, span.tmax)
    if (!span) continue
    if (span.tmin < 0 || span.tmin > 1) continue
    if (best == null || span.tmin < best) best = span.tmin
  }
  const leaf = sweepDoors(x0, y0, z0, x1, y1, z1)
  if (leaf != null && (best == null || leaf < best)) best = leaf
  if (best == null) return null
  return { t: best, x: x0 + (x1 - x0) * best, y: y0 + (y1 - y0) * best, z: z0 + (z1 - z0) * best }
}

/** Stone, timber, and frames stop a bolt. Glass, leaves, cloth, and water do not. */
function inSolid(c: Collider, x: number, z: number, y: number) {
  const top = c.h ?? 40
  const bottom = c.base ?? 0
  if (y < bottom - 0.02 || y > top + 0.02) return false
  return Math.abs(x - c.x) <= c.w / 2 && Math.abs(z - c.z) <= c.d / 2
}

export function shotBlocked(x: number, z: number, y: number) {
  for (const c of solids) {
    if (c.pass) continue
    if (inSolid(c, x, z, y)) return true
  }
  return pointInDoor(x, y, z) || counterLidBlocks(x, y, z)
}

/** Stone, timber, closed leaves, and glazing. The lens must not leave through a window. */
export function cameraBlocked(x: number, z: number, y: number) {
  for (const c of solids) {
    if (c.pass && !c.lens) continue
    if (inSolid(c, x, z, y)) return true
  }
  return pointInDoor(x, y, z)
}

export type LootSpot = {
  x: number
  z: number
  pool: 'plant' | 'chest' | 'crystal'
  id?: string
  rot?: number
  district?: string
  /** When set, a lower bracket receives the plant table instead of this chest. */
  bracket?: number
}

export const PLANT_POOL = ['embercap', 'frostroot', 'sparkreed', 'gravemoss', 'windthistle'] as const
export const CHEST_POOL = ['vital-draught', 'ward-tonic', 'swift-ichor', 'binding-snare', 'cinder-mine', 'copper-circlet', 'ember-band', 'scroll-emberlash', 'scroll-rimebind'] as const
export const CRYSTAL_POOL = ['wardcrystal', 'ward-tonic'] as const

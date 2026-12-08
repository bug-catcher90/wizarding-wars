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
}

let solids: Collider[] = []
let bound = 120
let terrainFn: (x: number, z: number) => number = () => 0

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
    if (Math.abs(x - c.x) > c.w / 2 - 0.18 || Math.abs(z - c.z) > c.d / 2 - 0.18) continue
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
      if (px < pz) nx += dx > 0 ? px : -px
      else nz += dz > 0 ? pz : -pz
    }
  }
  nx = clamp(nx, -bound, bound)
  nz = clamp(nz, -bound, bound)
  const horiz = Math.hypot(nx - ox, nz - oz)
  if (horiz > 0.001 && horiz < 1.25 && terrainAt(nx, nz) > feet + 0.36) {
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
  }
  return { x: nx, z: nz }
}

/** Stone, timber, and frames stop a bolt. Glass, leaves, cloth, and water do not. */
export function shotBlocked(x: number, z: number, y: number) {
  for (const c of solids) {
    if (c.pass) continue
    const top = c.h ?? 40
    const bottom = c.base ?? 0
    if (y < bottom - 0.02 || y > top + 0.02) continue
    if (Math.abs(x - c.x) <= c.w / 2 && Math.abs(z - c.z) <= c.d / 2) return true
  }
  return false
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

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
let bound = 43

/** The live match swaps this. Duel yard and Bellhollow share one collision path. */
export function bindWorld(next: Collider[], nextBound: number) {
  solids = next
  bound = nextBound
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

/** Highest tread or ledge the feet can stand on. Roofs are not included. */
export function standOn(x: number, z: number, feet: number) {
  let ground = 0
  for (const c of solids) {
    if (c.pass || c.h == null || (!c.climb && !c.stair)) continue
    if (Math.abs(x - c.x) > c.w / 2 - 0.18 || Math.abs(z - c.z) > c.d / 2 - 0.18) continue
    if (feet + 0.35 >= c.h && feet <= c.h + 0.55) ground = Math.max(ground, c.h)
  }
  return ground
}

/** Slide a capsule out of solid volumes. The playable square clamps flight and blinks. */
export function moveBody(x: number, z: number, r: number, feet = 0, body = 1.8) {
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

/** A ledge just above head height, beside the duel spawn, for the mantle. */
export const CLIMB_BLOCK: Collider = { x: 23.5, z: 6.4, w: 2.6, d: 2.6, h: 2.2, climb: true }

/** Waist height, just north of the tall ledge, for the hand-plant vault. */
export const VAULT_BLOCK: Collider = { x: 23.5, z: 10.6, w: 1.8, d: 1.4, h: 1, climb: true }

export const MAP = {
  half: 46,
  name: 'Aetherhold Conservatory',
  courtyard: 'Courtyard of Veils',
  keep: 'Lumenwell Keep',
}

export const COLLIDERS: Collider[] = [
  // Central keep
  { x: 0, z: 0, w: 16.4, d: 16.4, h: 22 },
  // Dorm wings
  { x: -32, z: 0, w: 12, d: 10, h: 8 },
  { x: 32, z: 0, w: 12, d: 10, h: 8 },
  { x: 0, z: 32, w: 10, d: 12, h: 8 },
  { x: 0, z: -32, w: 10, d: 12, h: 8 },
  // Corner towers
  { x: -40, z: -40, w: 6, d: 6, h: 16 },
  { x: 40, z: -40, w: 6, d: 6, h: 16 },
  { x: -40, z: 40, w: 6, d: 6, h: 16 },
  { x: 40, z: 40, w: 6, d: 6, h: 16 },
  // Outer wall segments (gaps at mid-sides for dorm mouths)
  { x: 0, z: -44.5, w: 70, d: 2, h: 6 },
  { x: 0, z: 44.5, w: 70, d: 2, h: 6 },
  { x: -44.5, z: 0, w: 2, d: 70, h: 6 },
  { x: 44.5, z: 0, w: 2, d: 70, h: 6 },
  // Alchemy annex & rune circle plinths
  { x: -18, z: 18, w: 6, d: 6, h: 4 },
  { x: 18, z: -18, w: 6, d: 6, h: 4 },
  CLIMB_BLOCK,
  VAULT_BLOCK,
]

export const STATIONS = [
  { id: 'alchemy', name: 'Alchemy Annex', x: -18, z: 18, kind: 'alchemy' as const },
  { id: 'enchant', name: 'Rune Circle', x: 18, z: -18, kind: 'enchant' as const },
]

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

export const LOOT_SPOTS: LootSpot[] = [
  { x: -12, z: 6, pool: 'plant' },
  { x: 12, z: -6, pool: 'plant' },
  { x: -8, z: -14, pool: 'plant' },
  { x: 8, z: 14, pool: 'plant' },
  { x: -24, z: 12, pool: 'plant' },
  { x: 24, z: -12, pool: 'plant' },
  { x: -6, z: 24, pool: 'chest' },
  { x: 6, z: -24, pool: 'chest' },
  { x: -22, z: -8, pool: 'chest' },
  { x: 22, z: 8, pool: 'chest' },
  { x: 0, z: 12, pool: 'crystal' },
  { x: 0, z: -12, pool: 'crystal' },
  { x: -14, z: -22, pool: 'chest' },
  { x: 14, z: 22, pool: 'plant' },
  { x: -28, z: 22, pool: 'plant' },
  { x: 28, z: -22, pool: 'crystal' },
]

export const PLANT_POOL = ['embercap', 'frostroot', 'sparkreed', 'gravemoss', 'windthistle'] as const
export const CHEST_POOL = ['vital-draught', 'ward-tonic', 'swift-ichor', 'binding-snare', 'cinder-mine', 'copper-circlet', 'ember-band', 'scroll-emberlash', 'scroll-rimebind'] as const
export const CRYSTAL_POOL = ['wardcrystal', 'ward-tonic'] as const

bindWorld(COLLIDERS, 43)

export type Collider = { x: number; z: number; w: number; d: number; h?: number; climb?: boolean }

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

export type LootSpot = { x: number; z: number; pool: 'plant' | 'chest' | 'crystal' }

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

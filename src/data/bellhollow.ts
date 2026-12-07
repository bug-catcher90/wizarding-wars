import type { Collider, LootSpot } from './map'

export type VillageKind =
  | 'stone'
  | 'plaster'
  | 'timber'
  | 'clay'
  | 'slate'
  | 'cover'
  | 'stair'
  | 'glass'
  | 'water'
  | 'foliage'
  | 'fabric'
  | 'marker'

export type VillagePiece = Collider & { kind: VillageKind }

const pieces: VillagePiece[] = []

function add(p: VillagePiece) {
  pieces.push(p)
}

function block(
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  kind: VillageKind,
  extra: Partial<VillagePiece> = {},
) {
  add({ x, z, w, d, h, kind, ...extra })
}

/** A wall from (x0,z0) to (x1,z1). Gaps use the coordinate along the long axis. */
function runWall(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  thick: number,
  h: number,
  kind: VillageKind,
  gaps: { at: number; gap: number }[] = [],
  extra: Partial<VillagePiece> = {},
) {
  const horiz = Math.abs(x1 - x0) >= Math.abs(z1 - z0)
  const a0 = horiz ? Math.min(x0, x1) : Math.min(z0, z1)
  const a1 = horiz ? Math.max(x0, x1) : Math.max(z0, z1)
  const cuts = gaps
    .map((g) => ({ lo: g.at - g.gap / 2, hi: g.at + g.gap / 2 }))
    .filter((g) => g.hi > a0 && g.lo < a1)
    .sort((p, q) => p.lo - q.lo)
  const spans: [number, number][] = []
  let cursor = a0
  for (const cut of cuts) {
    const lo = Math.max(a0, cut.lo)
    const hi = Math.min(a1, cut.hi)
    if (lo > cursor + 0.25) spans.push([cursor, lo])
    cursor = Math.max(cursor, hi)
  }
  if (a1 > cursor + 0.25) spans.push([cursor, a1])
  const z = (z0 + z1) / 2
  const x = (x0 + x1) / 2
  for (const [s, e] of spans) {
    const mid = (s + e) / 2
    const len = e - s
    if (horiz) block(mid, z, len, thick, h, kind, extra)
    else block(x, mid, thick, len, h, kind, extra)
  }
}

function house(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  h: number,
  kind: VillageKind,
  doors: { side: 'n' | 's' | 'e' | 'w'; at: number; gap?: number }[],
  roof: 'clay' | 'slate' = 'clay',
) {
  const t = 0.42
  const gaps = (side: 'n' | 's' | 'e' | 'w') =>
    doors.filter((d) => d.side === side).map((d) => ({ at: d.at, gap: d.gap ?? 1.7 }))
  runWall(x0, z0, x1, z0, t, h, kind, gaps('n'))
  runWall(x0, z1, x1, z1, t, h, kind, gaps('s'))
  runWall(x0, z0, x0, z1, t, h, kind, gaps('w'))
  runWall(x1, z0, x1, z1, t, h, kind, gaps('e'))
  block((x0 + x1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0) + 0.5, Math.abs(z1 - z0) + 0.5, h + 0.4, roof, {
    base: h - 0.05,
    pass: true,
  })
}

function stairs(x: number, z: number, dir: 1 | -1, axis: 'x' | 'z', steps: number, width = 1.7) {
  const rise = 0.3
  const run = 0.7
  for (let i = 1; i <= steps; i++) {
    const h = Math.round(i * rise * 100) / 100
    const along = dir * (i - 0.5) * run
    block(
      axis === 'x' ? x + along : x,
      axis === 'z' ? z + along : z,
      axis === 'x' ? run : width,
      axis === 'z' ? run : width,
      h,
      'stair',
      { base: Math.round((h - rise) * 100) / 100, stair: true },
    )
  }
}

function tree(x: number, z: number, h = 4.2) {
  block(x, z, 0.35, 0.35, h * 0.45, 'timber')
  block(x, z, 2.4, 2.4, h, 'foliage', { base: h * 0.35, pass: true })
}

// Perimeter. The inner face sits just outside the movement clamp.
const edge = 86
runWall(-edge, -edge, edge, -edge, 2.4, 8, 'stone')
runWall(-edge, edge, edge, edge, 2.4, 8, 'stone')
runWall(-edge, -edge, -edge, edge, 2.4, 8, 'stone')
runWall(edge, -edge, edge, edge, 2.4, 8, 'stone')

// Privacy screens so a squad yard cannot look straight into the opposite yard.
block(0, -72, 24, 8, 4.4, 'stone')
block(0, 74, 24, 10, 4.4, 'stone')
block(-69, 0, 12, 32, 4.4, 'stone')
block(52, 0, 8, 22, 4.4, 'stone')

// Orchard. Shed, carts, and a low wall. Two ways out: east along the north road, south toward the market.
house(-82, -80, -70, -70, 3.2, 'plaster', [
  { side: 'e', at: -75 },
  { side: 's', at: -76 },
])
block(-66, -76, 1.1, 8, 1.15, 'cover', { climb: true })
block(-74, -64.5, 8, 1, 1.1, 'cover', { climb: true })
block(-78, -66, 1.6, 1.1, 1.2, 'timber', { climb: true })
tree(-68, -78, 4.4)
tree(-63, -76, 3.6)
tree(-80, -63, 3.8)

// Workshops. Two-room forge, timber store, benches.
house(66, -82, 82, -70, 3.5, 'timber', [
  { side: 'w', at: -76 },
  { side: 's', at: 78 },
])
runWall(74, -82, 74, -70, 0.4, 3.5, 'timber', [{ at: -76, gap: 1.7 }])
block(70, -76, 2.2, 1.1, 1.05, 'timber', { climb: true })
house(70, -68, 82, -60, 3.2, 'timber', [{ side: 'w', at: -64 }], 'slate')
block(64, -74, 1.4, 1.4, 1.1, 'cover', { climb: true })

// Market. Two shops, one with a balcony, and solid stalls.
house(-60, -14, -48, -2, 3.4, 'plaster', [
  { side: 'e', at: -8 },
  { side: 'n', at: -54 },
])
block(-45.5, -8, 3.2, 6, 3.05, 'timber', { base: 2.7, climb: true })
stairs(-46.2, -2.2, 1, 'z', 10, 1.6)
house(-46, 2, -36, 14, 3.3, 'plaster', [
  { side: 'w', at: 8 },
  { side: 's', at: -41 },
])
for (const stall of [
  [-58, 4],
  [-52, 6],
  [-40, -6],
  [-36, 0],
] as const) {
  block(stall[0], stall[1], 2.4, 1.4, 1.15, 'timber', { climb: true })
  block(stall[0], stall[1], 3.2, 2.2, 2.4, 'fabric', { base: 2.15, pass: true })
}

// Old cloister. Broken arcades, fountain, two galleries.
block(0, 0, 3.4, 3.4, 1.2, 'stone', { climb: true })
// Head-height broken pier in the cloister court. The mantle uses this ledge.
export const MANTLE_LEDGE = { x: 12, z: 4, w: 2.6, d: 2.6, h: 2.2 }
block(MANTLE_LEDGE.x, MANTLE_LEDGE.z, MANTLE_LEDGE.w, MANTLE_LEDGE.d, MANTLE_LEDGE.h, 'stone', { climb: true })
for (const pillar of [
  [-14, -14],
  [14, -14],
  [-14, 14],
  [14, 14],
  [-16, 0],
  [16, 0],
  [0, -16],
  [0, 16],
] as const) {
  block(pillar[0], pillar[1], 1.5, 1.5, 3.6, 'stone')
}
runWall(-18, -20, 18, -20, 0.8, 3.4, 'stone', [
  { at: -8, gap: 4 },
  { at: 6, gap: 3.5 },
])
runWall(-18, 20, 18, 20, 0.8, 3.4, 'stone', [
  { at: -6, gap: 4 },
  { at: 8, gap: 3.5 },
])
runWall(-20, -18, -20, 18, 0.8, 3.4, 'stone', [
  { at: -8, gap: 4 },
  { at: 7, gap: 4 },
])
runWall(20, -18, 20, 18, 0.8, 3.4, 'stone', [
  { at: -7, gap: 4 },
  { at: 8, gap: 4 },
])
block(17.2, 0, 2.6, 18, 3.05, 'stone', { base: 2.7, climb: true })
block(-17.2, 0, 2.6, 18, 3.05, 'stone', { base: 2.7, climb: true })
stairs(17.2, 12, -1, 'z', 10, 1.8)
stairs(17.2, -12, 1, 'z', 10, 1.8)
stairs(-17.2, 12, -1, 'z', 10, 1.8)
stairs(-17.2, -12, 1, 'z', 10, 1.8)

// Bell tower. Two stairs, a gallery looking south over part of the cloister.
house(-4.2, -54, 4.2, -46, 8, 'stone', [
  { side: 's', at: 0 },
  { side: 'w', at: -50 },
])
block(0, -43.2, 12, 3.4, 5.1, 'stone', { base: 4.75, climb: true })
stairs(-16.5, -50, 1, 'x', 17, 1.8)
stairs(16.5, -50, -1, 'x', 17, 1.8)

// Apothecary. Preparation room, glass house, walled beds.
house(40, -12, 54, 0, 3.4, 'plaster', [
  { side: 'w', at: -6 },
  { side: 'e', at: -6 },
])
for (const x of [56, 68]) {
  for (const z of [-2, 10]) block(x, z, 0.45, 0.45, 3.2, 'timber')
}
runWall(56, -2, 68, -2, 0.08, 2.7, 'glass', [{ at: 62, gap: 1.8 }], { pass: true })
runWall(56, 10, 68, 10, 0.08, 2.7, 'glass', [{ at: 62, gap: 1.8 }], { pass: true })
runWall(56, -2, 56, 10, 0.08, 2.7, 'glass', [{ at: 4, gap: 1.8 }], { pass: true })
runWall(68, -2, 68, 10, 0.08, 2.7, 'glass', [{ at: 4, gap: 1.8 }], { pass: true })
block(62, 4, 10, 0.35, 3.1, 'timber')
block(62, 4, 0.35, 8, 3.1, 'timber')
block(48, 6, 8, 1, 1.05, 'cover', { climb: true })
block(60, 14, 10, 1, 1.05, 'cover', { climb: true })
block(66, -8, 1, 6, 1.05, 'cover', { climb: true })

// Gardens.
house(-82, 68, -72, 78, 3.2, 'plaster', [
  { side: 'n', at: -77 },
  { side: 'e', at: 73 },
])
block(-66, 74, 1, 10, 1.05, 'cover', { climb: true })
block(-74, 64, 10, 1, 1.05, 'cover', { climb: true })
tree(-64, 78, 3.4)
tree(-68, 66, 3.2)

// Canal banks and the mill. Water itself is not solid.
runWall(-46, 64.5, 50, 64.5, 0.45, 1.05, 'stone', [
  { at: -22, gap: 3.4 },
  { at: 4, gap: 3.4 },
  { at: 32, gap: 3.4 },
], { climb: true })
runWall(-46, 69.5, 50, 69.5, 0.45, 1.05, 'stone', [
  { at: -22, gap: 3.4 },
  { at: 4, gap: 3.4 },
  { at: 32, gap: 3.4 },
], { climb: true })
block(0, 67, 18, 4.2, 0.35, 'water', { pass: true })
house(62, 72, 82, 84, 3.6, 'timber', [
  { side: 'n', at: 72 },
  { side: 'w', at: 78 },
], 'slate')
block(74, 80, 12, 5.5, 3.1, 'timber', { base: 2.75, climb: true })
stairs(64.2, 76, 1, 'x', 10, 1.7)
block(84.5, 76, 0.4, 6, 4.5, 'timber')
block(86.2, 76, 2.4, 2.4, 4.2, 'timber', { pass: true })

// Cover that breaks the long streets into 8–15 m crossings.
export const VAULT_CART = { x: -28, z: -30, w: 2.2, d: 1.3, h: 1.15 }
for (const cart of [
  [VAULT_CART.x, VAULT_CART.z],
  [-8, -30],
  [12, -30],
  [30, -28],
  [-30, 28],
  [8, 30],
  [28, 28],
  [-30, 0],
  [30, 2],
  [0, -30],
  [0, 32],
] as const) {
  block(cart[0], cart[1], 2.2, 1.3, 1.15, 'timber', { climb: true })
}

// Loadout courtyards stay open. The marker is cloth and does not block a spell.
for (const site of [
  [-40, -40],
  [40, -40],
  [-40, 40],
  [40, 40],
] as const) {
  block(site[0], site[1], 1.4, 1.4, 2.6, 'marker', { pass: true })
}

export const BELLHOLLOW_PIECES = pieces
export const BELLHOLLOW_SOLIDS: Collider[] = pieces
export const BELLHOLLOW_BOUND = 83

export const BELLHOLLOW_SPAWNS: { x: number; z: number; yaw: number; district: string }[] = [
  { x: -69, z: -68, yaw: 0.4, district: 'orchard' },
  { x: -74, z: -68, yaw: 0.2, district: 'orchard' },
  { x: -74, z: -63, yaw: 0.8, district: 'orchard' },
  { x: -69, z: -63, yaw: 0.5, district: 'orchard' },
  { x: 62, z: -76, yaw: 2.4, district: 'workshops' },
  { x: 62, z: -70, yaw: 2.2, district: 'workshops' },
  { x: 64, z: -64, yaw: 2.8, district: 'workshops' },
  { x: 58, z: -74, yaw: 2.6, district: 'workshops' },
  { x: 48, z: 78, yaw: -2.4, district: 'mill' },
  { x: 56, z: 80, yaw: -2.6, district: 'mill' },
  { x: 66, z: 70, yaw: -2.2, district: 'mill' },
  { x: 74, z: 70, yaw: -2.0, district: 'mill' },
  { x: -64, z: 72, yaw: -0.6, district: 'gardens' },
  { x: -62, z: 66, yaw: -0.4, district: 'gardens' },
  { x: -70, z: 62, yaw: -0.9, district: 'gardens' },
  { x: -64, z: 60, yaw: -0.7, district: 'gardens' },
]

export const BELLHOLLOW_EXITS: Record<string, { x: number; z: number }[]> = {
  orchard: [
    { x: -56, z: -68 },
    { x: -69, z: -54 },
  ],
  workshops: [
    { x: 50, z: -76 },
    { x: 62, z: -56 },
  ],
  gardens: [
    { x: -50, z: 72 },
    { x: -64, z: 52 },
  ],
  mill: [
    { x: 36, z: 78 },
    { x: 58, z: 78 },
  ],
}

export const BELLHOLLOW_LOADOUTS = [
  { id: 'drop-nw', x: -40, z: -40 },
  { id: 'drop-ne', x: 40, z: -40 },
  { id: 'drop-sw', x: -40, z: 40 },
  { id: 'drop-se', x: 40, z: 40 },
]

/** Last circles. Each sits inside the inner streets, not on a roof or the waterfall. */
export const BELLHOLLOW_FINALS = [
  { id: 'cloister', x: 0, z: 8 },
  { id: 'cloister-north', x: 0, z: -10 },
  { id: 'cloister-south', x: 6, z: 10 },
  { id: 'market-approach', x: -10, z: 0 },
  { id: 'apothecary-approach', x: 10, z: 0 },
]

function loot(id: string, x: number, z: number, pool: LootSpot['pool'], district: string, bracket?: number): LootSpot {
  return { id, x, z, rot: 0, pool, district, bracket }
}

export const BELLHOLLOW_LOOT: LootSpot[] = [
  loot('or-1', -76, -66, 'chest', 'orchard'),
  loot('or-2', -67, -74, 'chest', 'orchard'),
  loot('or-3', -71, -60, 'chest', 'orchard'),
  loot('or-4', -63, -70, 'chest', 'orchard'),
  loot('or-5', -78, -62, 'crystal', 'orchard'),
  loot('or-6', -65, -64, 'plant', 'orchard'),
  loot('or-7', -60, -66, 'plant', 'orchard'),
  loot('ws-1', 68, -78, 'chest', 'workshops'),
  loot('ws-2', 78, -74, 'chest', 'workshops'),
  loot('ws-3', 72, -64, 'chest', 'workshops'),
  loot('ws-4', 64, -68, 'chest', 'workshops'),
  loot('ws-5', 80, -66, 'crystal', 'workshops'),
  loot('ws-6', 66, -62, 'plant', 'workshops'),
  loot('ws-7', 60, -80, 'plant', 'workshops'),
  loot('ga-1', -78, 70, 'chest', 'gardens'),
  loot('ga-2', -68, 76, 'chest', 'gardens'),
  loot('ga-3', -74, 62, 'chest', 'gardens'),
  loot('ga-4', -62, 68, 'chest', 'gardens'),
  loot('ga-5', -80, 64, 'crystal', 'gardens'),
  loot('ga-6', -66, 64, 'plant', 'gardens'),
  loot('ga-7', -60, 74, 'plant', 'gardens'),
  loot('mi-1', 68, 74, 'chest', 'mill'),
  loot('mi-2', 78, 78, 'chest', 'mill'),
  loot('mi-3', 74, 66, 'chest', 'mill'),
  loot('mi-4', 60, 74, 'chest', 'mill'),
  loot('mi-5', 80, 70, 'crystal', 'mill'),
  loot('mi-6', 52, 74, 'plant', 'mill'),
  loot('mi-7', 58, 66, 'plant', 'mill'),
  loot('mk-1', -54, -6, 'chest', 'market', 2),
  loot('mk-2', -42, 8, 'chest', 'market'),
  loot('mk-3', -50, 2, 'crystal', 'market'),
  loot('mk-4', -38, -4, 'plant', 'market'),
  loot('ap-1', 46, -8, 'chest', 'apothecary', 2),
  loot('ap-2', 58, 7, 'chest', 'apothecary'),
  loot('ap-3', 44, 14, 'crystal', 'apothecary'),
  loot('ap-4', 66, 12, 'plant', 'apothecary'),
  loot('cl-1', -8, -8, 'chest', 'cloister', 2),
  loot('cl-2', 8, 8, 'chest', 'cloister', 2),
  loot('cl-3', -6, 10, 'chest', 'cloister'),
  loot('cl-4', 10, -8, 'crystal', 'cloister'),
  loot('cl-5', 0, -8, 'plant', 'cloister'),
  loot('bt-1', -8, -46, 'chest', 'bell-tower'),
  loot('bt-2', 8, -44, 'crystal', 'bell-tower'),
  loot('cw-1', -22, 62, 'chest', 'canal'),
  loot('cw-2', 32, 72, 'chest', 'canal'),
  loot('cw-3', 4, 60, 'plant', 'canal'),
]

/** Eye-height cameras used to check the dressed village. Y is feet height. */
export const BELLHOLLOW_VIEWS: Record<string, { x: number; y?: number; z: number; yaw: number; pitch?: number }> = {
  market: { x: -58, z: 0.4, yaw: 1.15, pitch: -0.04 },
  cloister: { x: -6, z: 8, yaw: 0.55, pitch: -0.04 },
  gallery: { x: 16.2, y: 3.05, z: 2, yaw: -1.35, pitch: -0.12 },
  apothecary: { x: 44.2, z: -4.2, yaw: Math.PI, pitch: -0.08 },
  greenhouse: { x: 59.2, z: 5.4, yaw: 0.45, pitch: -0.16 },
  mill: { x: 66.2, z: 74.3, yaw: 1.57, pitch: -0.04 },
  canal: { x: -12, z: 67, yaw: 1.55, pitch: -0.06 },
  orchard: { x: -70, z: -64, yaw: 3.45, pitch: -0.03 },
}

export const BELLHOLLOW_STATIONS = [
  { id: 'alchemy', name: 'Apothecary Bench', x: 47, z: -6, kind: 'alchemy' as const },
  { id: 'enchant', name: 'Cloister Font', x: 0, z: 6, kind: 'enchant' as const },
]

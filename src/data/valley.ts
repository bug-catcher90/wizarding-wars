/**
 * Bellhollow Valley. One manifest for terrain, buildings, collision, loot, and the minimap.
 * The layout JSON named in the brief was not in the workspace; these coordinates follow the
 * labeled 240 m plan (north is −Z, X east) and the valley prompt. The painting is style only.
 */
import type { Collider, LootSpot } from './map'
import { bindTerrain, bindWorld } from './map'

export const VALLEY_SIZE = 240
export const VALLEY_HALF = 120
export const BELLHOLLOW_BOUND = 120

export type Prop = {
  k: string
  x: number
  y: number
  z: number
  sx: number
  sy: number
  sz: number
  rx?: number
  ry?: number
  rz?: number
}

export type Building = {
  id: string
  x0: number
  z0: number
  x1: number
  z1: number
  y: number
  h: number
  wall: string
  roof: string
  open?: boolean
}

export type Bridge = { id: string; x: number; z: number; w: number; d: number; y: number }

type Door = { side: 'n' | 's' | 'e' | 'w'; at: number; gap?: number; open?: boolean }

const RIVER_HALF = 5

/** North to south. The channel is the only water, and the four crossings sit on it. */
export const RIVER: Array<[number, number]> = [
  [90, -120],
  [78, -90],
  [66, -48],
  [58, -16],
  [50, 16],
  [52, 44],
  [58, 76],
  [70, 108],
  [78, 120],
]

export const FORD = { x: 52, z: 44, r: 9 }

export const ROADS: Array<Array<[number, number]>> = [
  [
    [-92, -82],
    [-74, -82],
    [-74, -68],
    [-92, -68],
    [-92, -82],
  ],
  [
    [-74, -74],
    [-56, -58],
    [-36, -32],
    [-18, -10],
    [0, 6],
  ],
  [
    [0, 2],
    [0, 50],
  ],
  [
    [-8, 4],
    [-28, 2],
    [-48, 0],
  ],
  [
    [0, 16],
    [24, 16],
    [50, 16],
    [72, 18],
    [90, 14],
  ],
  [
    [0, 6],
    [18, -12],
    [40, -30],
    [48, -48],
    [66, -48],
    [82, -52],
    [92, -86],
  ],
  [
    [18, -12],
    [8, -40],
    [4, -70],
    [6, -100],
  ],
  [
    [0, 40],
    [28, 44],
    [52, 44],
    [70, 50],
    [74, 72],
    [86, 76],
  ],
  [
    [16, 68],
    [36, 76],
    [58, 76],
  ],
  [
    [0, 40],
    [-28, 50],
    [-55, 60],
    [-78, 66],
  ],
]

function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v))
}

function smooth(edge0: number, edge1: number, v: number) {
  const t = clamp((v - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

function rnd(i: number) {
  const n = Math.sin(i * 127.1 + 311.7) * 43758.5453
  return n - Math.floor(n)
}

export function riverDist(x: number, z: number) {
  let best = 999
  for (let i = 1; i < RIVER.length; i++) {
    const ax = RIVER[i - 1][0]
    const az = RIVER[i - 1][1]
    const bx = RIVER[i][0]
    const bz = RIVER[i][1]
    const dx = bx - ax
    const dz = bz - az
    const len2 = dx * dx + dz * dz || 1
    const t = clamp(((x - ax) * dx + (z - az) * dz) / len2, 0, 1)
    best = Math.min(best, Math.hypot(x - (ax + dx * t), z - (az + dz * t)))
  }
  return best
}

function pathDist(x: number, z: number) {
  let best = 999
  for (const road of ROADS) {
    for (let i = 1; i < road.length; i++) {
      const ax = road[i - 1][0]
      const az = road[i - 1][1]
      const bx = road[i][0]
      const bz = road[i][1]
      const dx = bx - ax
      const dz = bz - az
      const len2 = dx * dx + dz * dz || 1
      const t = clamp(((x - ax) * dx + (z - az) * dz) / len2, 0, 1)
      best = Math.min(best, Math.hypot(x - (ax + dx * t), z - (az + dz * t)))
    }
  }
  return best
}

function segNear(x: number, z: number, x0: number, z0: number, x1: number, z1: number, pad: number) {
  const dx = x1 - x0
  const dz = z1 - z0
  const len2 = dx * dx + dz * dz || 1
  const t = clamp(((x - x0) * dx + (z - z0) * dz) / len2, 0, 1)
  return Math.hypot(x - (x0 + dx * t), z - (z0 + dz * t)) < pad
}

/** Plateau, ridge, and the two flattened terraces. No river cut yet. */
function terraced(x: number, z: number) {
  let y = 2.35
  const north = clamp((-z - 48) / 68, 0, 1)
  y += north * north * 8
  if (x < -12 && z < 8) y += 0.55 + 0.45 * Math.sin(x * 0.08) * Math.sin(z * 0.06)
  const edge = Math.max(0, Math.max(Math.abs(x), Math.abs(z)) - 108)
  y += edge * 0.48
  y = blendDisc(x, z, 78, -86, 22, 7.2, y)
  y = blendDisc(x, z, 7, -105, 20, 13.2, y)
  return y
}

function blendDisc(x: number, z: number, cx: number, cz: number, r: number, target: number, y: number) {
  const d = Math.hypot(x - cx, z - cz)
  if (d >= r) return y
  const t = smooth(r - 8, r, d)
  return target * (1 - t) + y * t
}

export const BUILDINGS: Building[] = []
export const PROPS: Prop[] = []
export const BELLHOLLOW_SOLIDS: Collider[] = []
export const LIGHTS: Array<[number, number, number]> = []
export const BRIDGES: Bridge[] = []

function box(k: string, x: number, y: number, z: number, sx: number, sy: number, sz: number, rot?: { rx?: number; ry?: number; rz?: number }) {
  PROPS.push({ k, x, y, z, sx, sy, sz, ...rot })
}

function solid(x: number, z: number, w: number, d: number, base: number, h: number, extra?: Partial<Collider>) {
  BELLHOLLOW_SOLIDS.push({ x, z, w, d, base, h, ...extra })
}

function wall(x: number, z: number, w: number, d: number, base: number, top: number, k: string) {
  if (w < 0.25 || d < 0.25 || top - base < 0.2) return
  box(k, x, (base + top) / 2, z, w, top - base, d)
  solid(x, z, w, d, base, top)
}

function segments(a: number, b: number, cuts: number[], gap: number) {
  const spans: Array<[number, number]> = []
  let cursor = a
  for (const c of [...cuts].sort((p, q) => p - q)) {
    const g0 = clamp(c - gap / 2, a, b)
    const g1 = clamp(c + gap / 2, a, b)
    if (g0 - cursor > 0.35) spans.push([cursor, g0])
    cursor = Math.max(cursor, g1)
  }
  if (b - cursor > 0.35) spans.push([cursor, b])
  return spans
}

function deck(x0: number, z0: number, x1: number, z1: number, top: number, k = 'wood') {
  const w = x1 - x0
  const d = z1 - z0
  if (w < 0.3 || d < 0.3) return
  box(k, (x0 + x1) / 2, top - 0.08, (z0 + z1) / 2, w, 0.16, d)
  solid((x0 + x1) / 2, (z0 + z1) / 2, w, d, top - 0.2, top, { climb: true })
}

function flight(x: number, z: number, axis: 'x' | 'z', sign: 1 | -1, steps: number, base: number, width = 1.7) {
  for (let i = 0; i < steps; i++) {
    const top = base + (i + 1) * 0.3
    const along = sign * (i + 0.5) * 0.7
    const px = axis === 'x' ? x + along : x
    const pz = axis === 'z' ? z + along : z
    const w = axis === 'x' ? 0.7 : width
    const d = axis === 'z' ? 0.7 : width
    box('timber', px, top - 0.08, pz, w, 0.16, d)
    solid(px, pz, w, d, base, top, { stair: true })
  }
}

function glassPane(x: number, y: number, z: number, sx: number, sy: number, sz: number) {
  box('glass', x, y, z, sx, sy, sz)
  solid(x, z, Math.max(sx, 0.2), Math.max(sz, 0.2), y - sy / 2, y + sy / 2, { pass: true })
}

function frameAround(x: number, y: number, z: number, along: 'x' | 'z', width: number, height: number) {
  const t = 0.1
  const proud = 0.2
  const y0 = y - height / 2
  const y1 = y + height / 2
  if (along === 'x') {
    wall(x - width / 2, z, t, proud, y0, y1, 'timber')
    wall(x + width / 2, z, t, proud, y0, y1, 'timber')
    wall(x, z, width, proud, y1 - t, y1 + 0.02, 'timber')
    wall(x, z, width, proud, y0 - 0.02, y0 + t, 'timber')
  } else {
    wall(x, z - width / 2, proud, t, y0, y1, 'timber')
    wall(x, z + width / 2, proud, t, y0, y1, 'timber')
    wall(x, z, proud, width, y1 - t, y1 + 0.02, 'timber')
    wall(x, z, proud, width, y0 - 0.02, y0 + t, 'timber')
  }
}

function rectDist(x: number, z: number, b: Building) {
  const dx = Math.max(b.x0 - x, 0, x - b.x1)
  const dz = Math.max(b.z0 - z, 0, z - b.z1)
  return Math.hypot(dx, dz)
}

export function onBridge(x: number, z: number) {
  return BRIDGES.some((b) => Math.abs(x - b.x) <= b.w / 2 && Math.abs(z - b.z) <= b.d / 2)
}

export function onFord(x: number, z: number) {
  return Math.hypot(x - FORD.x, z - FORD.z) <= FORD.r
}

export function groundY(x: number, z: number) {
  const bridge = BRIDGES.find((b) => Math.abs(x - b.x) <= b.w / 2 && Math.abs(z - b.z) <= b.d / 2)
  if (bridge) return bridge.y
  let y = terraced(x, z)
  for (const b of BUILDINGS) {
    const dist = rectDist(x, z, b)
    if (dist >= 3.2) continue
    const t = smooth(0, 3.2, dist)
    y = b.y * (1 - t) + y * t
  }
  const d = riverDist(x, z)
  if (d < 14) {
    const u = smooth(RIVER_HALF, 13, d)
    y = 0.05 + (y - 0.05) * u
  }
  return y
}

export function inWater(x: number, z: number) {
  return !onBridge(x, z) && riverDist(x, z) < RIVER_HALF + 0.05
}

function addFacade(
  axis: 'x' | 'z',
  fixed: number,
  a: number,
  b: number,
  base: number,
  top: number,
  k: string,
  doors: number[],
  windows: number[],
  openDoors: number[],
  gap = 1.9,
) {
  const thick = 0.52
  const spans = segments(a, b, doors, gap)
  const place = (c0: number, c1: number, y0: number, y1: number, kind = k) => {
    const mid = (c0 + c1) / 2
    const span = c1 - c0
    if (axis === 'z') wall(fixed, mid, thick, span, y0, y1, kind)
    else wall(mid, fixed, span, thick, y0, y1, kind)
  }
  for (const [c0, c1] of spans) {
    if (windows.length === 0) place(c0, c1, base, top)
    else {
      place(c0, c1, base, base + 1.05)
      place(c0, c1, base + 2.4, top)
      for (const [d0, d1] of segments(c0, c1, windows, 1.15)) place(d0, d1, base + 1.05, base + 2.4)
      for (const wx of windows) {
        if (wx <= c0 + 0.2 || wx >= c1 - 0.2) continue
        const y = base + 1.7
        if (axis === 'z') {
          glassPane(fixed, y, wx, thick + 0.08, 1.2, 0.95)
          frameAround(fixed, y, wx, 'z', 1.15, 1.4)
        } else {
          glassPane(wx, y, fixed, 0.95, 1.2, thick + 0.08)
          frameAround(wx, y, fixed, 'x', 1.15, 1.4)
        }
      }
    }
  }
  for (const door of doors) {
    if (!openDoors.includes(door)) {
      if (axis === 'z') wall(fixed, door, thick, gap, base + 2.5, top, k)
      else wall(door, fixed, gap, thick, base + 2.5, top, k)
    }
    const crown = base + 2.35
    box('arch', axis === 'z' ? fixed : door, crown - gap / 2, axis === 'z' ? door : fixed, gap / 2, 0.16, 0.2, { ry: axis === 'z' ? Math.PI / 2 : 0 })
  }
}

function house(id: string, x0: number, z0: number, x1: number, z1: number, h: number, wallK: string, roofK: string, doors: Door[], windows: Partial<Record<Door['side'], number[]>> = {}, open = false) {
  const y = terraced((x0 + x1) / 2, (z0 + z1) / 2)
  const b: Building = { id, x0, z0, x1, z1, y, h, wall: wallK, roof: roofK, open }
  BUILDINGS.push(b)
  const bySide = { n: [] as number[], s: [] as number[], e: [] as number[], w: [] as number[] }
  const openDoors = { n: [] as number[], s: [] as number[], e: [] as number[], w: [] as number[] }
  for (const door of doors) {
    bySide[door.side].push(door.at)
    if (door.open) openDoors[door.side].push(door.at)
  }
  const gap = Math.max(1.9, ...doors.map((door) => door.gap ?? 1.9))
  addFacade('x', z0, x0, x1, y, y + h, wallK, bySide.n, windows.n ?? [], openDoors.n, gap)
  addFacade('x', z1, x0, x1, y, y + h, wallK, bySide.s, windows.s ?? [], openDoors.s, gap)
  addFacade('z', x1, z0, z1, y, y + h, wallK, bySide.e, windows.e ?? [], openDoors.e, gap)
  addFacade('z', x0, z0, z1, y, y + h, wallK, bySide.w, windows.w ?? [], openDoors.w, gap)
  if (!open) {
    const rise = Math.min(1.7, (x1 - x0) * 0.22)
    const slope = Math.atan2(rise, (x1 - x0) / 2)
    const len = Math.hypot(rise, (x1 - x0) / 2)
    const midX = (x0 + x1) / 2
    const midZ = (z0 + z1) / 2
    const depth = z1 - z0 + 0.8
    box(roofK, midX - (x1 - x0) / 4, y + h + rise / 2, midZ, len, 0.16, depth, { rz: slope })
    box(roofK, midX + (x1 - x0) / 4, y + h + rise / 2, midZ, len, 0.16, depth, { rz: -slope })
    box(roofK, midX, y + h + rise + 0.08, midZ, 0.28, 0.2, depth)
    solid(midX, midZ, x1 - x0 + 0.4, z1 - z0 + 0.4, y + h - 0.05, y + h + 0.15)
    box('wood', midX, y + 0.04, midZ, x1 - x0 - 1.3, 0.08, z1 - z0 - 1.3)
  }
  return b
}

function chimney(b: Building, x: number, z: number) {
  box('stone', x, b.y + b.h + 1.3, z, 0.7, 2.2, 0.7)
  box('clay', x, b.y + b.h + 2.45, z, 0.9, 0.16, 0.9)
}

function lamp(x: number, z: number, y: number) {
  box('timber', x, y + 1.5, z, 0.12, 3, 0.12)
  box('glow', x, y + 3.05, z, 0.28, 0.36, 0.28)
  LIGHTS.push([x, y + 2.6, z])
}

function table(x: number, y: number, z: number, sx = 1.6, sz = 0.9) {
  box('wood', x, y + 0.42, z, sx, 0.08, sz)
  box('timber', x - sx / 2 + 0.12, y + 0.2, z - sz / 2 + 0.1, 0.1, 0.4, 0.1)
  box('timber', x + sx / 2 - 0.12, y + 0.2, z - sz / 2 + 0.1, 0.1, 0.4, 0.1)
  box('timber', x - sx / 2 + 0.12, y + 0.2, z + sz / 2 - 0.1, 0.1, 0.4, 0.1)
  box('timber', x + sx / 2 - 0.12, y + 0.2, z + sz / 2 - 0.1, 0.1, 0.4, 0.1)
}

function shelf(x: number, y: number, z: number, sx: number, sz: number, bottles = 4) {
  box('timber', x, y + 0.9, z, sx, 0.08, sz)
  box('timber', x, y + 1.7, z, sx, 0.08, sz)
  box('timber', x - sx / 2 + 0.06, y + 0.9, z, 0.08, 1.8, sz)
  box('timber', x + sx / 2 - 0.06, y + 0.9, z, 0.08, 1.8, sz)
  for (let i = 0; i < bottles; i++) {
    const t = bottles === 1 ? 0.5 : i / (bottles - 1)
    box('bottle', x - sx / 2 + 0.25 + t * (sx - 0.5), y + 1.95, z, 0.12, 0.28, 0.12)
  }
}

function bed(x: number, y: number, z: number, sx = 1.3, sz = 2.1) {
  box('wood', x, y + 0.28, z, sx, 0.2, sz)
  box('cloth', x, y + 0.46, z, sx - 0.08, 0.16, sz - 0.2)
  box('cloth', x, y + 0.62, z - sz / 2 + 0.28, sx - 0.2, 0.18, 0.4)
}

function furnish(b: Building) {
  const y = b.y
  LIGHTS.push([(b.x0 + b.x1) / 2, y + 2.1, (b.z0 + b.z1) / 2])
  if (b.id === 'lodge') {
    table(-94, y, -84, 1.8, 1)
    bed(-98, y, -80)
    shelf(-90, y, -87.2, 2.2, 0.35, 5)
    box('cloth', -93, y + 0.02, -80, 3.2, 0.04, 2.4)
    chimney(b, -99, -86)
  } else if (b.id === 'workshop') {
    box('stone', 96, y + 0.7, -94, 1.6, 1.4, 1.2)
    box('glow', 96, y + 1.15, -93.3, 0.7, 0.25, 0.15)
    box('metal', 92, y + 0.45, -90, 0.55, 0.7, 0.35)
    table(90, y, -86, 1.8, 0.8)
    shelf(97.2, y, -88, 0.35, 2.4, 3)
  } else if (b.id === 'shop') {
    table(-14, y, 9, 1.5, 0.8)
    shelf(-16.6, y, 14, 0.35, 2.2, 4)
    box('cloth', -12, y + 0.02, 12, 2.4, 0.04, 3)
    box('wood', -9, y + 0.35, 15.2, 0.8, 0.7, 0.8)
  } else if (b.id === 'inn') {
    table(14, y, 10, 2.2, 1)
    table(12, y, 16, 1.4, 0.8)
    box('wood', 19.2, y + 0.55, 8, 1.4, 1.1, 0.55)
    shelf(20.4, y, 14, 0.35, 2.4, 5)
    box('cloth', 15, y + 0.02, 13, 4, 0.04, 4)
    chimney(b, 18, 8)
    bed(16, y + 3, 16, 1.4, 2)
    LIGHTS.push([16, y + 4.4, 15])
  } else if (b.id === 'bakery') {
    box('stone', -15, y + 0.7, 33, 1.5, 1.4, 1.3)
    box('glow', -15, y + 0.85, 32.3, 0.6, 0.3, 0.12)
    table(-10, y, 28, 1.8, 0.8)
    shelf(-16.4, y, 28, 0.35, 2, 4)
    chimney(b, -16, 34)
  } else if (b.id === 'apothecary') {
    shelf(84.4, y, 8, 0.4, 3, 6)
    shelf(94.2, y, 14, 0.4, 2.2, 4)
    table(89, y, 14, 1.6, 0.85)
    box('cloth', 88, y + 0.02, 11, 3, 0.04, 3)
    table(88, y + 3, 8, 1.3, 0.7)
    shelf(93.4, y + 3, 7, 0.35, 1.6, 3)
    LIGHTS.push([89, y + 4.5, 8])
  } else if (b.id === 'farmhouse') {
    table(-90, y, 64, 1.6, 0.9)
    bed(-96, y, 68)
    shelf(-86.4, y, 70, 0.35, 2, 3)
    chimney(b, -96, 60)
    box('cloth', -92, y + 0.02, 66, 3, 0.04, 3)
  } else if (b.id === 'barn') {
    box('wheat', -76, y + 0.7, 88, 2.2, 1.4, 1.6)
    box('wheat', -70, y + 0.55, 90, 1.6, 1.1, 1.4)
    box('wood', -78, y + 0.5, 82, 1.2, 1, 0.5)
    box('timber', -74, y + 1.6, 86, 0.15, 3.2, 0.15)
    box('timber', -70, y + 1.6, 86, 0.15, 3.2, 0.15)
  } else if (b.id === 'mill') {
    box('timber', 90, y + 1.4, 76, 0.35, 2.8, 0.35)
    box('wood', 84, y + 0.45, 80, 1.4, 0.9, 0.8)
    table(86, y, 72, 1.5, 0.8)
    shelf(94.4, y, 72, 0.35, 2, 3)
    box('wood', 92, y + 3.15, 78, 1.2, 0.3, 0.8)
    LIGHTS.push([90, y + 4.4, 76])
  } else if (b.id === 'storehouse') {
    box('wood', 104, y + 0.4, 74, 1.1, 0.8, 1.1)
    box('wood', 108, y + 0.55, 78, 1.2, 1.1, 1)
    box('wood', 102, y + 0.35, 80, 0.9, 0.7, 0.9)
    shelf(110.4, y, 76, 0.35, 2.4, 2)
  }
}

function rock(x: number, z: number, w: number, d: number, h: number) {
  const y = groundY(x, z)
  box('stone', x, y + h / 2, z, w, h, d)
  solid(x, z, w, d, y, y + h)
}

function tree(x: number, z: number, s = 1) {
  const y = groundY(x, z)
  box('timber', x, y + 1.3 * s, z, 0.38 * s, 2.6 * s, 0.38 * s)
  solid(x, z, 0.45 * s, 0.45 * s, y, y + 2.4 * s)
  box('leaf', x, y + 3.3 * s, z, 2.4 * s, 2.2 * s, 2.4 * s)
  box('leaf', x + 0.5 * s, y + 4.3 * s, z - 0.3 * s, 1.7 * s, 1.5 * s, 1.7 * s)
  box('leaf', x - 0.4 * s, y + 2.6 * s, z + 0.4 * s, 1.5 * s, 1.3 * s, 1.5 * s)
}

function loot(id: string, x: number, z: number, pool: LootSpot['pool'], district: string, bracket?: number): LootSpot {
  return { id, x, z, rot: 0, pool, district, bracket }
}

function buildBridges() {
  const specs = [
    { id: 'timber', x: 66, z: -48 },
    { id: 'stone', x: 50, z: 16 },
    { id: 'mill', x: 58, z: 76 },
  ]
  for (const spec of specs) {
    const y = (terraced(spec.x - 14, spec.z) + terraced(spec.x + 14, spec.z)) / 2
    const bridge: Bridge = { ...spec, w: 22, d: 6.6, y }
    BRIDGES.push(bridge)
    box('timber', spec.x, y - 0.06, spec.z, 20, 0.16, 4.4)
    wall(spec.x, spec.z - 2.45, 18, 0.35, y, y + 0.85, 'timber')
    wall(spec.x, spec.z + 2.45, 18, 0.35, y, y + 0.85, 'timber')
    lamp(spec.x - 8, spec.z + 2.2, y)
  }
  for (let i = -2; i <= 2; i++) {
    box('stone', FORD.x + i * 1.5, 0.18, FORD.z + (i % 2) * 0.8, 0.9, 0.22, 0.7)
  }
}

function buildVillage() {
  const lodge = house('lodge', -104, -90, -88, -76, 4.4, 'timber', 'slate', [{ side: 'e', at: -82 }], { s: [-98, -92], e: [-86] })
  const workshop = house('workshop', 86, -98, 102, -82, 4.3, 'stone', 'slate', [{ side: 's', at: 94 }], { w: [-92, -86], s: [90] })
  const shop = house(
    'shop',
    -18,
    6,
    -6,
    18,
    5.6,
    'plaster',
    'clay',
    [{ side: 'e', at: 12, open: true }],
    { n: [-14, -10], e: [8, 16], s: [-14, -10] },
  )
  const inn = house('inn', 8, 6, 22, 20, 5.6, 'plaster', 'clay', [{ side: 'w', at: 13 }], { w: [8, 17], s: [12, 18], n: [12, 18] })
  const bakery = house('bakery', -18, 24, -6, 36, 4.4, 'plaster', 'clay', [{ side: 'e', at: 30 }], { e: [26, 34], s: [-14, -10] })
  house('church', -32, -6, -20, 10, 5.2, 'stone', 'slate', [{ side: 's', at: -26 }], { s: [-30, -22], e: [0, 6] })
  box('stone', -26, terraced(-26, 2) + 7.4, 2, 2.4, 8, 2.4)
  box('slate', -26, terraced(-26, 2) + 11.6, 2, 3.2, 1.4, 3.2)
  house('north-house', 10, -8, 20, 4, 4.3, 'plaster', 'clay', [{ side: 's', at: 15 }], { s: [12, 18] })
  house('south-house', 8, 26, 18, 38, 4.3, 'plaster', 'slate', [{ side: 'w', at: 32 }], { w: [28, 36] })
  const apo = house('apothecary', 82, 4, 96, 18, 5.6, 'plaster', 'slate', [{ side: 'w', at: 11 }], { w: [7, 15], s: [86, 92] })
  const farm = house('farmhouse', -100, 58, -84, 74, 4.4, 'plaster', 'clay', [{ side: 'e', at: 66 }], { e: [62, 70], s: [-96, -88] })
  const barn = house('barn', -82, 78, -66, 94, 5, 'timber', 'clay', [{ side: 's', at: -74, gap: 2.8 }], { e: [82, 90] })
  const mill = house('mill', 80, 68, 96, 84, 5.6, 'timber', 'slate', [{ side: 'w', at: 76 }], { w: [72, 80], s: [84, 92] })
  const store = house('storehouse', 100, 70, 114, 84, 4.2, 'timber', 'slate', [{ side: 'w', at: 77 }], { w: [73, 81] })
  house('cloister', -62, -14, -34, 14, 5.2, 'stone', 'slate', [
    { side: 'n', at: -48, gap: 3.4, open: true },
    { side: 's', at: -48, gap: 3.4, open: true },
    { side: 'e', at: 0, gap: 3.4, open: true },
    { side: 'w', at: 0, gap: 3.4, open: true },
  ], {}, true)
  BUILDINGS[BUILDINGS.length - 1].open = true

  furnish(lodge)
  furnish(workshop)
  furnish(shop)
  furnish(inn)
  furnish(bakery)
  furnish(apo)
  furnish(farm)
  furnish(barn)
  furnish(mill)
  furnish(store)

  const shopY = shop.y
  deck(-16, 8, -7.4, 16, shopY + 3)
  deck(-7.6, 11.05, -5.5, 12.95, shopY + 3)
  deck(-5.7, 9.6, -2.1, 14.4, shopY + 3)
  flight(-15.4, 7.4, 'z', 1, 10, shopY, 1.5)
  wall(-2.1, 12, 0.15, 4.4, shopY + 3, shopY + 3.85, 'timber')
  wall(-3.9, 9.6, 3.2, 0.15, shopY + 3, shopY + 3.85, 'timber')
  wall(-3.9, 14.4, 3.2, 0.15, shopY + 3, shopY + 3.85, 'timber')
  bed(-12, shopY + 3, 13, 1.2, 1.8)
  LIGHTS.push([-12, shopY + 4.5, 12])

  deck(10, 12, 17, 18.6, inn.y + 3)
  flight(19.2, 7.6, 'z', 1, 10, inn.y, 1.5)

  deck(84, 5.2, 94.5, 11, apo.y + 3)
  flight(93.2, 16.2, 'z', -1, 10, apo.y, 1.4)

  deck(83.6, 74, 94.6, 82, mill.y + 3)
  flight(85, 70.2, 'z', 1, 10, mill.y, 1.6)

  const cy = BUILDINGS.find((b) => b.id === 'cloister')!.y
  deck(-61.9, -8, -58, 8, cy + 3, 'stone')
  deck(-38, -8, -34.2, 8, cy + 3, 'stone')
  flight(-58.6, 8.2, 'z', -1, 10, cy, 1.8)
  flight(-37.4, 8.2, 'z', -1, 10, cy, 1.8)
  wall(-59.4, -8, 2.2, 0.2, cy + 3, cy + 3.9, 'timber')
  wall(-59.4, 6.2, 2.2, 0.2, cy + 3, cy + 3.9, 'timber')
  for (const [cx, cz] of [
    [-56, -8],
    [-40, -8],
    [-56, 8],
    [-40, 8],
    [-48, -8],
    [-48, 8],
  ] as Array<[number, number]>) {
    box('stone', cx, cy + 2.3, cz, 0.7, 4.6, 0.7)
    solid(cx, cz, 0.75, 0.75, cy, cy + 4.6)
  }
  box('stone', -48, cy + 0.35, 0, 3.4, 0.7, 3.4)
  solid(-48, 0, 3.2, 3.2, cy, cy + 0.95)
  box('water', -48, cy + 0.78, 0, 2.2, 0.16, 2.2)
  lamp(-48, 6, cy)

  const gy = terraced(108, 14)
  const posts: Array<[number, number]> = [
    [100, 6],
    [108, 6],
    [116, 6],
    [100, 22],
    [108, 22],
    [116, 22],
    [100, 14],
    [116, 10],
    [116, 18],
  ]
  for (const [px, pz] of posts) {
    wall(px, pz, 0.32, 0.32, gy, gy + 3.3, 'timber')
  }
  glassPane(108, gy + 1.7, 6.15, 15.2, 2.5, 0.08)
  glassPane(108, gy + 1.7, 21.85, 15.2, 2.5, 0.08)
  glassPane(115.85, gy + 1.7, 14, 0.08, 2.5, 7)
  glassPane(100.15, gy + 1.7, 10, 0.08, 2.5, 6.5)
  glassPane(100.15, gy + 1.7, 18.2, 0.08, 2.5, 6.2)
  box('glass', 108, gy + 3.35, 14, 15, 0.08, 15)
  BELLHOLLOW_SOLIDS.push({ x: 108, z: 14, w: 15, d: 15, base: gy + 3.2, h: gy + 3.5, pass: true })
  box('dirt', 108, gy + 0.05, 14, 14, 0.1, 14)
  for (const hz of [9, 12, 16, 19]) {
    box('herb', 106, gy + 0.35, hz, 3.2, 0.5, 0.7)
    box('herb', 111, gy + 0.4, hz, 2.4, 0.55, 0.6)
  }
  BUILDINGS.push({ id: 'greenhouse', x0: 100, z0: 6, x1: 116, z1: 22, y: gy, h: 3.3, wall: 'glass', roof: 'glass', open: true })
  LIGHTS.push([108, gy + 2.2, 14])

  const tower = house('watchtower', 2, -110, 12, -100, 5.5, 'stone', 'stone', [{ side: 's', at: 7, gap: 2.2, open: true }], {}, true)
  const ty = tower.y
  deck(3.1, -108.8, 10.9, -101.1, ty + 4.2, 'stone')
  flight(7, -91.6, 'z', -1, 14, ty, 2)
  wall(3.4, -108.6, 0.3, 5.2, ty + 4.2, ty + 5.3, 'stone')
  wall(10.6, -108.6, 0.3, 5.2, ty + 4.2, ty + 5.3, 'stone')
  wall(4.2, -101.3, 2.2, 0.3, ty + 4.2, ty + 5.3, 'stone')
  wall(9.8, -101.3, 2.2, 0.3, ty + 4.2, ty + 5.3, 'stone')
  box('stone', 7, ty + 6.4, -109.2, 1.4, 2.2, 1.4)
  LIGHTS.push([7, ty + 5.4, -105])

  box('timber', 61, 1.6, 84, 0.35, 3.2, 0.35)
  box('timber', 63.2, 1.6, 84, 0.35, 3.2, 0.35)
  for (let i = 0; i < 6; i++) {
    box('timber', 62.1, 1.1 + (i % 2) * 0.45, 84, 2.3, 0.12, 0.18, { rx: i * 0.55 })
  }
  box('metal', 62.1, 1.7, 84, 0.28, 0.28, 0.8)

  for (const [hx, hz] of [
    [62, 22],
    [66, 26],
    [70, 23],
    [78, 26],
    [68, 32],
  ] as Array<[number, number]>) {
    box('dirt', hx, groundY(hx, hz) + 0.12, hz, 2.4, 0.2, 1.1)
    box('herb', hx, groundY(hx, hz) + 0.4, hz, 2.2, 0.45, 0.7)
  }
  for (const [fx, fz, fw, fd] of [
    [-114, 86, 18, 10],
    [-114, 100, 18, 12],
    [-92, 98, 16, 14],
    [-70, 102, 20, 12],
  ] as Array<[number, number, number, number]>) {
    box('dirt', fx + fw / 2, groundY(fx + fw / 2, fz + fd / 2) + 0.08, fz + fd / 2, fw, 0.16, fd)
    box('wheat', fx + fw / 2, groundY(fx + fw / 2, fz + fd / 2) + 0.55, fz + fd / 2, fw - 0.6, 0.9, fd - 0.6)
  }

  box('water', 74, -1.5, 128, 16, 14, 4)
  box('plaster', 74, 3.2, 123, 18, 0.35, 2.2)
  box('stone', 62, 2, 124, 5, 6, 4)
  box('stone', 88, 2.4, 124, 6, 7, 5)

  lamp(0, 10, groundY(0, 10))
  lamp(0, 28, groundY(0, 28))
  const stall = (x: number, z: number, w = 2.4) => {
    const y = groundY(x, z)
    box('wood', x, y + 0.42, z, w * 0.7, 0.1, 0.7)
    box('cloth', x, y + 2.15, z, w, 0.08, 1.5)
    box('timber', x - w / 2 + 0.08, y + 1.05, z - 0.6, 0.1, 2.1, 0.1)
    box('timber', x + w / 2 - 0.08, y + 1.05, z - 0.6, 0.1, 2.1, 0.1)
    box('timber', x - w / 2 + 0.08, y + 1.05, z + 0.6, 0.1, 2.1, 0.1)
    box('timber', x + w / 2 - 0.08, y + 1.05, z + 0.6, 0.1, 2.1, 0.1)
  }
  stall(-4.8, 30)
  stall(6.6, 22)
  stall(6.2, 44, 2.1)
  const fy = groundY(-8, 21)
  box('stone', -8, fy + 0.35, 21, 2.2, 0.7, 2.2)
  box('water', -8, fy + 0.72, 21, 1.3, 0.12, 1.3)
  box('stone', -8, fy + 1.15, 21, 0.35, 0.9, 0.35)
}

function buildDressing() {
  const blocks: Array<[number, number, number, number, number]> = [
    [-22, -80, 28, 10, 6],
    [-78, -6, 12, 26, 6],
    [72, 4, 14, 18, 6],
    [0, 59, 40, 8, 5.5],
    [-18, -28, 16, 6, 6],
    [-12, -94, 10, 4, 9],
    [22, -94, 12, 4, 9],
  ]
  for (const [x, z, w, d, h] of blocks) rock(x, z, w, d, h)
  rock(18, -24, 3.2, 2.4, 2.2)
  rock(24, -6, 2.6, 2.2, 1.8)
  rock(16, 2, 2.2, 1.8, 1.6)

  const avoid = (x: number, z: number) => {
    if (riverDist(x, z) < 8 || onBridge(x, z)) return true
    if (pathDist(x, z) < 3.4) return true
    if (Math.abs(x) < 7 && z > -4 && z < 56) return true
    for (const b of BUILDINGS) if (rectDist(x, z, b) < 2.5) return true
    for (const s of BELLHOLLOW_SPAWNS) if (Math.hypot(x - s.x, z - s.z) < 6) return true
    for (const site of BELLHOLLOW_LOADOUTS) if (Math.hypot(x - site.x, z - site.z) < 5) return true
    for (const spot of BELLHOLLOW_LOOT) if (Math.hypot(x - spot.x, z - spot.z) < 2.2) return true
    for (const [district, exits] of Object.entries(BELLHOLLOW_EXITS)) {
      const home = BELLHOLLOW_SPAWNS.find((s) => s.district === district)!
      for (const exit of exits) if (segNear(x, z, home.x, home.z, exit.x, exit.z, 3.2)) return true
    }
    if (Math.hypot(x + 28, z - 18) < 4 || Math.hypot(x, z - 54) < 4) return true
    return false
  }
  let planted = 0
  for (let i = 0; i < 220 && planted < 78; i++) {
    const x = -115 + rnd(i) * 150
    const z = -115 + rnd(i + 40) * 150
    const forest = x < -8 && z < 12
    const bank = x > 8 && x < 36 && z > -36 && z < 8
    const orchard = x < -40 && z > 40 && z < 80
    if (!forest && !bank && !orchard) continue
    if (avoid(x, z)) continue
    tree(x, z, 0.85 + rnd(i + 7) * 0.55)
    planted++
  }

  const mantleY = groundY(-28, 18)
  box('stone', -28, mantleY + 1.1, 18, 2.6, 2.2, 2.6)
  box('stone', -28, mantleY + 2.28, 18, 2.8, 0.16, 2.8)
  solid(-28, 18, 2.6, 2.6, mantleY, mantleY + 2.2, { climb: true })
  MANTLE_LEDGE.h = mantleY + 2.2

  const cartY = groundY(0, 54)
  box('wood', 0, cartY + 0.55, 54, 2.1, 0.7, 1.15)
  box('timber', 0, cartY + 0.22, 54.35, 2.2, 0.16, 0.16)
  solid(0, 54, 2.2, 1.3, cartY, cartY + 1.1, { climb: true })
  VAULT_CART.h = cartY + 1.1

  for (const site of BELLHOLLOW_LOADOUTS) {
    const y = groundY(site.x - 2.4, site.z - 2.2)
    box('wood', site.x - 2.4, y + 0.55, site.z - 2.2, 1.15, 1.1, 0.8)
    solid(site.x - 2.4, site.z - 2.2, 1.15, 0.8, y, y + 1.1, { climb: true })
    box('stone', site.x + 2.2, groundY(site.x + 2.2, site.z - 1.6) + 0.55, site.z - 1.6, 1.4, 1.1, 0.45)
    solid(site.x + 2.2, site.z - 1.6, 1.4, 0.45, groundY(site.x + 2.2, site.z - 1.6), groundY(site.x + 2.2, site.z - 1.6) + 1.1)
  }
}

export const BELLHOLLOW_SPAWNS: { x: number; z: number; yaw: number; district: string }[] = [
  { x: -82, z: -76, yaw: 0.5, district: 'whisperwood' },
  { x: -88, z: -70, yaw: 0.4, district: 'whisperwood' },
  { x: -74, z: -82, yaw: 0.7, district: 'whisperwood' },
  { x: -90, z: -64, yaw: 0.3, district: 'whisperwood' },
  { x: 64, z: -84, yaw: 2.4, district: 'quarry' },
  { x: 70, z: -78, yaw: 2.2, district: 'quarry' },
  { x: 58, z: -88, yaw: 2.6, district: 'quarry' },
  { x: 66, z: -72, yaw: 2.5, district: 'quarry' },
  { x: 74, z: 56, yaw: -2.3, district: 'millbank' },
  { x: 80, z: 50, yaw: -2.4, district: 'millbank' },
  { x: 68, z: 62, yaw: -2.1, district: 'millbank' },
  { x: 86, z: 58, yaw: -2.5, district: 'millbank' },
  { x: -72, z: 62, yaw: -0.5, district: 'farm' },
  { x: -66, z: 56, yaw: -0.4, district: 'farm' },
  { x: -78, z: 68, yaw: -0.7, district: 'farm' },
  { x: -60, z: 66, yaw: -0.3, district: 'farm' },
]

export const BELLHOLLOW_EXITS: Record<string, { x: number; z: number }[]> = {
  whisperwood: [
    { x: -58, z: -76 },
    { x: -82, z: -52 },
  ],
  quarry: [
    { x: 42, z: -84 },
    { x: 64, z: -58 },
  ],
  millbank: [
    { x: 74, z: 38 },
    { x: 56, z: 56 },
  ],
  farm: [
    { x: -48, z: 62 },
    { x: -72, z: 42 },
  ],
}

export const BELLHOLLOW_LOADOUTS = [
  { id: 'forest-edge', x: -44, z: -38 },
  { id: 'quarry-terrace', x: 46, z: -66 },
  { id: 'garden-court', x: 76, z: 30 },
  { id: 'farm-edge', x: -48, z: 54 },
]

export const BELLHOLLOW_FINALS = [
  { id: 'market', x: 0, z: 20 },
  { id: 'forest-edge', x: -52, z: -46 },
  { id: 'gardens', x: 88, z: 28 },
  { id: 'farm', x: -58, z: 48 },
  { id: 'lower-quarry', x: 52, z: -74 },
]

export const BELLHOLLOW_LOOT: LootSpot[] = [
  loot('ww-1', -74, -70, 'chest', 'whisperwood'),
  loot('ww-2', -86, -66, 'chest', 'whisperwood'),
  loot('ww-3', -78, -86, 'chest', 'whisperwood'),
  loot('ww-4', -70, -78, 'chest', 'whisperwood'),
  loot('ww-5', -84, -60, 'crystal', 'whisperwood'),
  loot('ww-6', -68, -74, 'plant', 'whisperwood'),
  loot('ww-7', -92, -72, 'plant', 'whisperwood'),
  loot('qy-1', 56, -80, 'chest', 'quarry'),
  loot('qy-2', 72, -90, 'chest', 'quarry'),
  loot('qy-3', 60, -74, 'chest', 'quarry'),
  loot('qy-4', 76, -76, 'chest', 'quarry'),
  loot('qy-5', 52, -86, 'crystal', 'quarry'),
  loot('qy-6', 68, -68, 'plant', 'quarry'),
  loot('qy-7', 80, -74, 'plant', 'quarry'),
  loot('mb-1', 70, 48, 'chest', 'millbank'),
  loot('mb-2', 78, 60, 'chest', 'millbank'),
  loot('mb-3', 64, 52, 'chest', 'millbank'),
  loot('mb-4', 84, 46, 'chest', 'millbank'),
  loot('mb-5', 90, 54, 'crystal', 'millbank'),
  loot('mb-6', 66, 44, 'plant', 'millbank'),
  loot('mb-7', 58, 64, 'plant', 'millbank'),
  loot('fm-1', -64, 54, 'chest', 'farm'),
  loot('fm-2', -80, 52, 'chest', 'farm'),
  loot('fm-3', -68, 72, 'chest', 'farm'),
  loot('fm-4', -58, 58, 'chest', 'farm'),
  loot('fm-5', -86, 50, 'crystal', 'farm'),
  loot('fm-6', -54, 66, 'plant', 'farm'),
  loot('fm-7', -76, 46, 'plant', 'farm'),
  loot('mk-1', -12, 12, 'chest', 'market', 2),
  loot('mk-2', 14, 16, 'chest', 'market'),
  loot('mk-3', 0, 26, 'crystal', 'market'),
  loot('mk-4', -2, 8, 'plant', 'market'),
  loot('cl-1', -42, 6, 'chest', 'cloister', 2),
  loot('cl-2', -54, 6, 'chest', 'cloister'),
  loot('cl-3', -42, -6, 'crystal', 'cloister'),
  loot('cl-4', -54, -4, 'plant', 'cloister'),
  loot('ap-1', 88, 12, 'chest', 'apothecary', 2),
  loot('ap-2', 78, 22, 'chest', 'apothecary'),
  loot('ap-3', 92, 8, 'crystal', 'apothecary'),
  loot('ap-4', 70, 18, 'plant', 'apothecary'),
]

export const BELLHOLLOW_STATIONS = [
  { id: 'alchemy', name: 'Apothecary Bench', x: 90, z: 15, kind: 'alchemy' as const },
  { id: 'enchant', name: 'Cloister Font', x: -42, z: 0, kind: 'enchant' as const },
]

export const MANTLE_LEDGE = { x: -28, z: 18, w: 2.6, d: 2.6, h: 4.4 }
export const VAULT_CART = { x: 0, z: 54, w: 2.2, d: 1.3, h: 3.4 }

export const DISTRICTS = [
  { id: 'whisperwood', name: 'Whisperwood', x: -90, z: -84 },
  { id: 'crown', name: 'Crown Ridge', x: 8, z: -112 },
  { id: 'quarry', name: 'Quarry', x: 90, z: -90 },
  { id: 'cloister', name: 'Old Cloister', x: -48, z: 0 },
  { id: 'market', name: 'Bellhollow', x: 0, z: 22 },
  { id: 'gardens', name: 'Herb Gardens', x: 100, z: 14 },
  { id: 'farm', name: 'South Farm', x: -90, z: 96 },
  { id: 'mill', name: 'Millbank', x: 96, z: 78 },
]

export const ALIGN_POINTS = [
  { id: 'whisperwood', x: -82, z: -76 },
  { id: 'quarry', x: 64, z: -84 },
  { id: 'millbank', x: 74, z: 56 },
  { id: 'farm', x: -72, z: 62 },
  { id: 'timber-bridge', x: 66, z: -48 },
  { id: 'stone-bridge', x: 50, z: 16 },
  { id: 'ford', x: 52, z: 44 },
  { id: 'mill-bridge', x: 58, z: 76 },
  { id: 'cloister-gate', x: -48, z: 14 },
  { id: 'inn-stair', x: 19.2, z: 8 },
  { id: 'quarry-terrace', x: 70, z: -82 },
  { id: 'ridge-lookout', x: 7, z: -105 },
]

function view(x: number, z: number, yaw: number, pitch = -0.06, y?: number) {
  return { x, y: y ?? groundY(x, z), z, yaw, pitch }
}

export const BELLHOLLOW_VIEWS: Record<string, { x: number; y?: number; z: number; yaw: number; pitch?: number }> = {}

export const PROBES = {
  stone: { x: -40, z: -14, y: 4 },
  glass: { x: 115.85, z: 14, y: 4 },
  gallery: { x: -59.4, z: 0, feet: 5 },
  river: { x: 50, z: 30 },
}

export function mapToPixel(x: number, z: number, size = 2048) {
  return { x: ((x + VALLEY_HALF) / VALLEY_SIZE) * size, y: ((z + VALLEY_HALF) / VALLEY_SIZE) * size }
}

export function pixelToMap(px: number, py: number, size = 2048) {
  return { x: (px / size) * VALLEY_SIZE - VALLEY_HALF, z: (py / size) * VALLEY_SIZE - VALLEY_HALF }
}

const KIND_RGB: Record<string, [number, number, number]> = {
  stone: [168, 164, 154],
  plaster: [236, 230, 214],
  timber: [122, 78, 46],
  clay: [186, 84, 52],
  slate: [96, 104, 114],
  wood: [150, 104, 64],
  leaf: [58, 118, 52],
  wheat: [196, 164, 64],
  herb: [78, 150, 72],
  cloth: [140, 54, 68],
  metal: [120, 128, 134],
  glass: [150, 198, 176],
  water: [58, 132, 176],
  glow: [232, 164, 78],
  dirt: [150, 116, 72],
}

export function propColor(kind: string): [number, number, number] {
  return KIND_RGB[kind] ?? [140, 140, 140]
}

export function sampleColor(x: number, z: number): [number, number, number] {
  if (onBridge(x, z)) return [176, 142, 96]
  for (const b of BUILDINGS) {
    if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) continue
    if (b.open) return [138, 132, 120]
    return b.roof === 'slate' ? [90, 98, 108] : [176, 78, 48]
  }
  if (riverDist(x, z) < RIVER_HALF) return [52, 124, 172]
  const y = groundY(x, z)
  if (Math.abs(x) < 8 && z > 0 && z < 50) return [154, 146, 132]
  if (pathDist(x, z) < 2.3) return [166, 136, 92]
  if (y > 9) return [154, 152, 146]
  if (y < 1.1) return [122, 112, 78]
  if (x < -10 && z < 16) return [58, 112, 54]
  if (z > 80 && x < -40) return [186, 156, 62]
  return [96, 142, 64]
}

export function riverRoadFaults() {
  const faults: Array<[number, number]> = []
  for (const road of ROADS) {
    for (let i = 1; i < road.length; i++) {
      const [x0, z0] = road[i - 1]
      const [x1, z1] = road[i]
      const len = Math.hypot(x1 - x0, z1 - z0)
      const n = Math.max(1, Math.ceil(len / 2))
      for (let s = 0; s <= n; s++) {
        const t = s / n
        const x = x0 + (x1 - x0) * t
        const z = z0 + (z1 - z0) * t
        if (riverDist(x, z) < RIVER_HALF - 0.4 && !onBridge(x, z) && !onFord(x, z)) faults.push([Number(x.toFixed(1)), Number(z.toFixed(1))])
      }
    }
  }
  return faults
}

function finishViews() {
  const cloister = BUILDINGS.find((b) => b.id === 'cloister')!
  const green = BUILDINGS.find((b) => b.id === 'greenhouse')!
  Object.assign(BELLHOLLOW_VIEWS, {
    forest: view(-52, -46, 2.6, -0.04),
    lodge: view(-96, -81, 2.5, -0.1),
    quarry: view(62, -80, 0.4, -0.08),
    ridge: view(7, -105, 0, -0.12, terraced(7, -105) + 4.2),
    market: view(0, 42, Math.PI, -0.03),
    inn: view(15, 13, -Math.PI / 2, -0.04),
    gallery: view(-59.4, 1, 0.4, -0.14, cloister.y + 3),
    cloister: view(-48, 8, Math.PI, -0.05),
    riverbank: view(40, -36, 0.55, -0.08),
    bridge: view(50, 16, Math.PI, -0.04),
    apothecary: view(89, 12, Math.PI, -0.06),
    greenhouse: view(108, 14, 0.2, -0.08),
    farm: view(-76, 60, -2.4, -0.05),
    mill: view(90, 74, -2.2, -0.05),
  })
  PROBES.stone.y = cloister.y + 1.5
  PROBES.glass.y = green.y + 1.7
  PROBES.gallery.feet = cloister.y + 3
}

buildBridges()
buildVillage()
buildDressing()
finishViews()
bindTerrain(groundY)
bindWorld(BELLHOLLOW_SOLIDS, BELLHOLLOW_BOUND)

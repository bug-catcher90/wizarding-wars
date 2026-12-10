/**
 * Bellhollow Valley. One manifest for terrain, buildings, collision, loot, and the minimap.
 * The layout JSON named in the brief was not in the workspace; these coordinates follow the
 * labeled 240 m plan (north is −Z, X east) and the valley prompt. The painting is style only.
 */
import { Euler, Quaternion, Vector3 } from 'three'
import type { Collider, LootSpot } from './map'
import { bindTerrain, bindWorld, shotBlocked } from './map'
import { BAY as BAY_MESH } from './bayManifest'
import { INN_SHELL } from './innAssembly'
import { DRESS } from './dressManifest'
import { KIT } from './kitManifest'
import type { DoorSpec } from '../game/doors'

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
  /** False when a kit instance draws this footprint. The minimap still paints it. */
  draw?: boolean
}

export type Instance = {
  id: string
  asset: string
  x: number
  y: number
  z: number
  sx: number
  sy: number
  sz: number
  rx?: number
  ry?: number
  rz?: number
  variation: number
  collision: 'wall' | 'prop' | 'none'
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
  /** Enclosed interior that needs two ways out. */
  combat?: boolean
  floors: number
  storey: number
}

export type Entrance = {
  building: string
  side: 'n' | 's' | 'e' | 'w'
  at: number
  x: number
  z: number
  gap: number
  open: boolean
  nx: number
  nz: number
  /** 0 is the ground storey. Higher doors are not on the street walk. */
  floor?: number
}

export const ENTRANCES: Entrance[] = []

export type Bridge = { id: string; x: number; z: number; w: number; d: number; y: number }

type Door = { side: 'n' | 's' | 'e' | 'w'; at: number; gap?: number; open?: boolean; floor?: number }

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
export const INSTANCES: Instance[] = []
export const BELLHOLLOW_SOLIDS: Collider[] = []
export type ValleyLight = {
  x: number
  y: number
  z: number
  /** Omitted lights keep the valley default: warm, intensity 7, reach 14. */
  color?: string
  intensity?: number
  distance?: number
}
export const LIGHTS: ValleyLight[] = []
export const BRIDGES: Bridge[] = []

function solid(x: number, z: number, w: number, d: number, base: number, h: number, extra?: Partial<Collider>) {
  BELLHOLLOW_SOLIDS.push({ x, z, w, d, base, h, ...extra })
}

function place(
  asset: string,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  rot: { rx?: number; ry?: number; rz?: number } = {},
  collision: Instance['collision'] = 'none',
) {
  const n = INSTANCES.length + 1
  INSTANCES.push({
    id: `${asset}-${n}`,
    asset,
    x,
    y,
    z,
    sx,
    sy,
    sz,
    ...rot,
    variation: Math.abs(Math.round(x * 13 + z * 7 + y * 3)) % 3,
    collision,
  })
}

function tileFlat(asset: string, x: number, y: number, z: number, sx: number, sy: number, sz: number, mw: number, md: number, rz = 0, collision: Instance['collision'] = 'none') {
  const nx = Math.max(1, Math.round(sx / mw))
  const nz = Math.max(1, Math.round(sz / md))
  const tw = sx / nx
  const td = sz / nz
  const cos = Math.cos(rz)
  const sin = Math.sin(rz)
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const lx = -sx / 2 + tw * (i + 0.5)
      const lz = -sz / 2 + td * (j + 0.5)
      place(asset, x + lx * cos, y + lx * sin, z + lz, tw, sy, td, { rz }, collision)
    }
  }
}

function kitFor(k: string, x: number, y: number, z: number, sx: number, sy: number, sz: number) {
  if (k === 'glass' || k === 'water' || k === 'dirt' || k === 'metal' || k === 'cobble' || k === 'plaster') return null
  if (k === 'glow') return 'lantern'
  if (k === 'bottle') return 'bottle'
  if (k === 'wheat' || k === 'herb') return 'crop'
  if (k === 'cloth') return sy < 0.12 ? null : 'awning'
  if (k === 'leaf') return 'canopy'
  if (k === 'clay' || k === 'slate') {
    if (sy < 0.45 && sx < 0.7) return 'ridge'
    if (sy < 0.55) return k === 'slate' ? 'roof_slate' : 'roof_clay'
    return null
  }
  if (k === 'stone') {
    if (Math.max(sx, sz) >= 6) return 'cliff'
    if (sy > 1.5 && sy < 3.2 && sx < 1.05 && sz < 1.05) return 'chimney'
    if (sy > 2.5 && sx < 1.1 && sz < 1.1) return 'column'
    if (sy < 0.35 || sy > Math.max(sx, sz) * 1.6) return null
    return Math.abs(Math.round(x + z)) % 2 === 0 ? 'rock_a' : 'rock_b'
  }
  if (k === 'timber') {
    if (sy > 1.2 && sx < 0.55 && sz < 0.55) return 'post'
    if (sy < 0.28) return 'plank'
    return null
  }
  if (k === 'wood') {
    if (sy < 0.24) return 'plank'
    if (sy > 0.4 && sx > 0.45 && sz > 0.4 && sx < 2.8 && sz < 2.6 && y > 0) return 'crate'
    return null
  }
  return null
}

function box(k: string, x: number, y: number, z: number, sx: number, sy: number, sz: number, rot?: { rx?: number; ry?: number; rz?: number }) {
  const asset = kitFor(k, x, y, z, sx, sy, sz)
  if (asset === 'roof_clay' || asset === 'roof_slate') {
    const native = KIT[asset]?.size[1] ?? 0.36
    tileFlat(asset, x, y + (native - sy) / 2, z, sx, native, sz, 2, 2, rot?.rz ?? 0)
    PROPS.push({ k, x, y, z, sx, sy, sz, ...rot, draw: false })
    return
  }
  if (asset === 'ridge') {
    tileFlat('ridge', x, y, z, Math.max(sx, 0.28), sy, sz, 2, 2, rot?.rz ?? 0)
    PROPS.push({ k, x, y, z, sx, sy, sz, ...rot, draw: false })
    return
  }
  if (asset === 'crop') {
    tileFlat('crop', x, y, z, sx, sy, sz, 1.2, 0.8)
    PROPS.push({ k, x, y, z, sx, sy, sz, ...rot, draw: false })
    return
  }
  if (asset === 'plank') {
    if (rot?.rx) place('plank', x, y, z, sx, sy, sz, rot, 'none')
    else tileFlat('plank', x, y, z, sx, sy, sz, 1, 1, rot?.rz ?? 0)
    PROPS.push({ k, x, y, z, sx, sy, sz, ...rot, draw: false })
    return
  }
  if (asset) {
    place(asset, x, y, z, sx, sy, sz, rot ?? {}, asset.startsWith('rock') || asset === 'cliff' ? 'prop' : 'none')
    PROPS.push({ k, x, y, z, sx, sy, sz, ...rot, draw: false })
    return
  }
  PROPS.push({ k, x, y, z, sx, sy, sz, ...rot, draw: true })
}

function wall(x: number, z: number, w: number, d: number, base: number, top: number, k: string, visual = true) {
  if (w < 0.25 || d < 0.25 || top - base < 0.2) return
  const sy = top - base
  const y = (base + top) / 2
  PROPS.push({ k, x, y, z, sx: w, sy, sz: d, draw: false })
  solid(x, z, w, d, base, top)
  if (!visual) return
  if (Math.max(w, d) <= 0.7 && sy >= 1.4) {
    place(k === 'stone' ? 'column' : 'post', x, y, z, Math.max(w, 0.2), sy, Math.max(d, 0.2), {}, 'wall')
    return
  }
  if (sy <= 1.15 && Math.min(w, d) <= 0.4 && Math.max(w, d) >= 1.2) {
    const alongX = w >= d
    const length = alongX ? w : d
    const n = Math.max(1, Math.round(length / 2))
    const step = length / n
    const ry = alongX ? 0 : Math.PI / 2
    for (let i = 0; i < n; i++) {
      const offset = -length / 2 + step * (i + 0.5)
      place('railing', alongX ? x + offset : x, y, alongX ? z : z + offset, step, Math.max(sy, 0.8), 0.16, { ry }, 'none')
    }
    return
  }
  const asset = k === 'timber' ? 'wall_timber' : k === 'stone' ? 'wall_stone' : k === 'plaster' ? 'wall_plaster' : null
  if (!asset) {
    PROPS[PROPS.length - 1].draw = true
    return
  }
  const alongX = w >= d
  const length = alongX ? w : d
  const thick = Math.max(0.28, alongX ? d : w)
  const n = Math.max(1, Math.round(length / 2))
  const rows = Math.max(1, Math.round(sy / 1))
  const step = length / n
  const rowH = sy / rows
  const ry = alongX ? 0 : Math.PI / 2
  for (let row = 0; row < rows; row++) {
    for (let i = 0; i < n; i++) {
      const offset = -length / 2 + step * (i + 0.5)
      const py = base + rowH * (row + 0.5)
      place(asset, alongX ? x + offset : x, py, alongX ? z : z + offset, step, rowH, thick, { ry }, 'wall')
    }
  }
}

function deck(x0: number, z0: number, x1: number, z1: number, top: number, k = 'wood', inset = 0.18) {
  const w = x1 - x0
  const d = z1 - z0
  if (w < 0.3 || d < 0.3) return
  box(k, (x0 + x1) / 2, top - 0.08, (z0 + z1) / 2, w, 0.16, d)
  solid((x0 + x1) / 2, (z0 + z1) / 2, w, d, top - 0.2, top, { climb: true, inset })
}

function flight(x: number, z: number, axis: 'x' | 'z', sign: 1 | -1, steps: number, base: number, width = 1.7, rise = STOREY / 10) {
  const run = 0.7
  const tread = KIT.step?.size
  for (let i = 0; i < steps; i++) {
    const top = base + (i + 1) * rise
    const along = sign * (i + 0.5) * run
    const px = axis === 'x' ? x + along : x
    const pz = axis === 'z' ? z + along : z
    const w = axis === 'x' ? run : width
    const d = axis === 'z' ? run : width
    if (tread) {
      const yaw = axis === 'x' ? Math.PI / 2 : 0
      place('step', px, top - tread[1] / 2, pz, width, tread[1], run, { ry: yaw }, 'none')
    } else {
      box('timber', px, top - 0.08, pz, w, 0.16, d)
    }
    solid(px, pz, w, d, top - 0.2, top, { stair: true })
    box('timber', px, top - rise / 2, pz, axis === 'x' ? 0.05 : width * 0.92, rise * 0.92, axis === 'z' ? 0.05 : width * 0.92)
  }
  const rail = KIT.railing?.size
  if (rail) {
    const yaw = axis === 'z' ? Math.PI / 2 : 0
    for (const side of [-1, 1]) {
      for (let i = 0; i < steps; i += 2) {
        const n = Math.min(2, steps - i)
        const along = sign * (i + n / 2) * run
        const py = base + (i + 1) * rise + rail[1] / 2
        const px = axis === 'x' ? x + along : x + side * (width / 2 + 0.06)
        const pz = axis === 'z' ? z + along : z + side * (width / 2 + 0.06)
        place('railing', px, py, pz, n * run, rail[1], rail[2], { ry: yaw }, 'none')
      }
    }
  }
}

function glassPane(x: number, y: number, z: number, sx: number, sy: number, sz: number, visual = true) {
  if (visual) box('glass', x, y, z, sx, sy, sz)
  solid(x, z, Math.max(sx, 0.2), Math.max(sz, 0.2), y - sy / 2, y + sy / 2, { pass: true })
}

const FACADE: Record<string, { wall: string; window: string; door: string }> = {
  plaster: { wall: 'wall_plaster', window: 'win_plaster', door: 'door_plaster' },
  stone: { wall: 'wall_stone', window: 'win_stone', door: 'door_stone' },
  timber: { wall: 'wall_timber', window: 'win_timber', door: 'door_timber' },
  // The inn keeps the plaster wall runs, and drops the kit's loose rock and brick inserts at openings.
  inn: { wall: 'wall_plaster', window: 'win_plaster_lime', door: 'door_plaster_lime' },
}

function facadeYaw(axis: 'x' | 'z', outward: 1 | -1) {
  if (axis === 'x') return outward < 0 ? 0 : Math.PI
  return outward < 0 ? Math.PI / 2 : -Math.PI / 2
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
  for (const b of BUILDINGS) {
    if (b.open) continue
    if (x > b.x0 + 0.02 && x < b.x1 - 0.02 && z > b.z0 + 0.02 && z < b.z1 - 0.02) return b.y + 0.02
  }
  return y
}

export function inWater(x: number, z: number) {
  return !onBridge(x, z) && riverDist(x, z) < RIVER_HALF + 0.05
}

const BAY = 2
const STOREY = 3.125
const THICK = 0.406
/** Indoor dogleg: 18 equal risers, two flights of nine, going and width in meters. */
const STAIR_WIDTH = 1.2
const STAIR_GOING = 0.28
const STAIR_COUNT = 9
const STAIR_LAND = 1.22
const STAIR_INSET = 0.92
const STAIR_RUN = STAIR_COUNT * STAIR_GOING + STAIR_LAND
const STAIR_SPAN = STAIR_WIDTH * 2
const TABLE_TOP = KIT.table?.size[1] ?? 0.695
/** Shelf board tops above the floor, measured on the centered kit mesh. */
const SHELF_BOARDS = [0.275, 0.925, 1.575]
const COLLIDE = 0.56
/** Remainder when a butting wall is shortened by a wall thickness at each end. */
const TRIM = 1.188
/** Inscribed rectangle of the round door arch, measured on the imported mesh. */
const DOOR_CLEAR = 1.24
const DOOR_SPRING = 2.2
/** Wide-round window opening, measured on the imported mesh. */
const WIN_CLEAR = 1.16
const WIN_SILL = 1.25
const WIN_HEAD = 2.35

type StairWell = { x0: number; z0: number; x1: number; z1: number; exit: 'e' | 'w'; dir: 1 | -1 }

export type StairPlan = {
  building: string
  base: number
  exit: 'e' | 'w'
  dir: 1 | -1
  x0: number
  z0: number
  x1: number
  z1: number
  rise: number
  going: number
  width: number
  treads: Array<{ x: number; z: number; top: number }>
  landing: { x: number; z: number; top: number }
  /** Finished inner face the visible treads and the loft cut meet. */
  wallX: number
  wallZ: number
}

export const STAIR_PLANS: StairPlan[] = []
type Hole = { cx: number; cz: number; hw: number; hd: number }
type Slot = {
  center: number
  span: number
  kind: 'door' | 'passage' | 'window' | 'breach'
  clear: number
  spring: number
  open: boolean
  asset: string
  floor: number
}
type Block = { side: Door['side']; floor: number; a0: number; a1: number }

function clipName(base: string, len: number) {
  if (Math.abs(len - BAY) < 0.03) return base
  const cm = Math.round(len * 100)
  const tagged = `${base}_c${String(cm).padStart(3, '0')}`
  if (KIT[tagged]) return tagged
  if (KIT[`${base}_fit`] && Math.abs(len - TRIM) < 0.04) return `${base}_fit`
  return base
}

function wallRuns(a: number, b: number, blocked: Array<{ left: number; right: number }>) {
  const gaps: Array<{ a: number; b: number }> = []
  let cursor = a
  for (const item of [...blocked].sort((p, q) => p.left - q.left)) {
    const left = Math.max(item.left, cursor)
    if (left - cursor > 0.02) gaps.push({ a: cursor, b: left })
    cursor = Math.max(cursor, item.right)
  }
  if (b - cursor > 0.02) gaps.push({ a: cursor, b })
  const pieces: Array<{ at: number; len: number }> = []
  for (const gap of gaps) {
    const span = gap.b - gap.a
    let n = Math.floor(span / BAY + 1e-6)
    let rem = span - n * BAY
    if (rem > 0.02 && rem < 0.35 && n > 0) {
      n -= 1
      rem += BAY
    }
    let along = gap.a
    if (rem >= 0.35) {
      pieces.push({ at: along + rem / 2, len: Math.round(rem * 1000) / 1000 })
      along += rem
    }
    for (let i = 0; i < n; i++) pieces.push({ at: along + BAY * (i + 0.5), len: BAY })
  }
  return pieces
}

function putModule(asset: string, along: number, fixed: number, axis: 'x' | 'z', bottom: number, yaw: number) {
  const size = KIT[asset]?.size
  if (!size) return
  const x = axis === 'z' ? fixed : along
  const z = axis === 'z' ? along : fixed
  place(asset, x, bottom + size[1] / 2, z, size[0], size[1], size[2], { ry: yaw }, 'none')
}

function bayBox(along: number, fixed: number, axis: 'x' | 'z', len: number, bottom: number, top: number, extra?: Partial<Collider>, thick = COLLIDE) {
  if (len < 0.08 || top - bottom < 0.08) return
  const x = axis === 'z' ? fixed : along
  const z = axis === 'z' ? along : fixed
  solid(x, z, axis === 'z' ? thick : len, axis === 'z' ? len : thick, bottom, top, extra)
}

function openingCollision(center: number, fixed: number, axis: 'x' | 'z', span: number, clear: number, spring: number, bottom: number, top: number, pass = false, thick = COLLIDE) {
  const jamb = Math.max(0.12, (span - clear) / 2)
  bayBox(center - span / 2 + jamb / 2, fixed, axis, jamb, bottom, top, undefined, thick)
  bayBox(center + span / 2 - jamb / 2, fixed, axis, jamb, bottom, top, undefined, thick)
  bayBox(center, fixed, axis, clear, bottom + spring, top, undefined, thick)
  if (pass) {
    const x = axis === 'z' ? fixed : center
    const z = axis === 'z' ? center : fixed
    solid(x, z, axis === 'z' ? THICK : clear, axis === 'z' ? clear : THICK, bottom + WIN_SILL, bottom + WIN_HEAD, { pass: true, lens: true })
  }
}

type Opening = {
  left: number
  right: number
  center: number
  span: number
  kind: 'door' | 'passage' | 'window' | 'breach'
  clear: number
  spring: number
  open: boolean
  asset: string
  /** Null means the opening is a window on every storey. */
  floors: Set<number> | null
}

function wallTrim(
  along: number,
  fixed: number,
  axis: 'x' | 'z',
  len: number,
  bottom: number,
  top: number,
  yaw: number,
  outward: 1 | -1,
  floor: number,
  withPosts: boolean,
  posted: Set<string>,
) {
  const nx = axis === 'x' ? 0 : outward
  const nz = axis === 'x' ? outward : 0
  const x = axis === 'z' ? fixed : along
  const z = axis === 'z' ? along : fixed
  const sole = sized('bay_sole')
  const plinth = sized('bay_plinth')
  if (sole && len > 0.4) {
    const ix = x - nx * (THICK / 2 + sole[2] / 2 - 0.02)
    const iz = z - nz * (THICK / 2 + sole[2] / 2 - 0.02)
    place('bay_sole', ix, bottom + sole[1] / 2, iz, len, sole[1], sole[2], { ry: yaw }, 'none')
    place('bay_sole', ix, top - sole[1] / 2, iz, len, sole[1], sole[2], { ry: yaw }, 'none')
  }
  if (plinth && floor === 0 && len > 0.4) {
    const px = x + nx * (THICK / 2 + plinth[2] / 2 - 0.03)
    const pz = z + nz * (THICK / 2 + plinth[2] / 2 - 0.03)
    place('bay_plinth', px, bottom + plinth[1] / 2, pz, len, plinth[1], plinth[2], { ry: yaw }, 'none')
  }
  const post = sized('bay_post')
  if (!withPosts || !post || len < 0.9) return
  for (const end of [-1, 1]) {
    const at = along + end * (len / 2 - 0.08)
    const px = (axis === 'z' ? fixed : at) - nx * (THICK / 2 + 0.02)
    const pz = (axis === 'z' ? at : fixed) - nz * (THICK / 2 + 0.02)
    const key = `${px.toFixed(1)}:${pz.toFixed(1)}:${bottom.toFixed(1)}`
    if (posted.has(key)) continue
    posted.add(key)
    place('bay_post', px, bottom + post[1] / 2, pz, post[0], post[1], post[2], { ry: yaw }, 'none')
  }
  if (len < 1.4) return
  const a = along - len / 2 + 0.12
  const b = along + len / 2 - 0.12
  const pose = beamPose(
    { x: axis === 'z' ? fixed - nx * (THICK / 2) : a, y: bottom + 0.35, z: axis === 'z' ? a : fixed - nz * (THICK / 2) },
    { x: axis === 'z' ? fixed - nx * (THICK / 2) : b, y: bottom + 1.85, z: axis === 'z' ? b : fixed - nz * (THICK / 2) },
  )
  place('plank', pose.x, pose.y, pose.z, 0.06, 0.05, pose.len, { rx: pose.rx, ry: pose.ry, rz: pose.rz }, 'none')
}

function plinthReturn(along: number, fixed: number, axis: 'x' | 'z', span: number, bottom: number, yaw: number, outward: 1 | -1) {
  const plinth = sized('bay_plinth')
  if (!plinth) return
  const nx = axis === 'x' ? 0 : outward
  const nz = axis === 'x' ? outward : 0
  for (const sign of [-1, 1]) {
    const at = along + sign * (span / 2 - 0.16)
    const x = (axis === 'z' ? fixed : at) + nx * (THICK / 4)
    const z = (axis === 'z' ? at : fixed) + nz * (THICK / 4)
    place('bay_plinth', x, bottom + plinth[1] / 2, z, 0.46, plinth[1], plinth[2], { ry: yaw + Math.PI / 2 }, 'none')
  }
}

function assembleSide(
  side: Door['side'],
  axis: 'x' | 'z',
  fixed: number,
  outer0: number,
  outer1: number,
  base: number,
  floors: number,
  k: string,
  through: boolean,
  doors: Door[],
  windows: number[],
  outward: 1 | -1,
  finish: 'oak' | 'timber' | 'stone' = 'oak',
  facade?: string,
) {
  const a = through ? outer0 : outer0 + THICK
  const b = through ? outer1 : outer1 - THICK
  const set = FACADE[facade ?? k] ?? FACADE.plaster
  const openings: Opening[] = []
  for (const door of doors) {
    const gap = door.gap ?? 0
    const spec =
      gap >= 2.05 && gap < 2.6
        ? { span: 3, kind: 'passage' as const, clear: gap, spring: 2.15, open: true, asset: 'arch_tower' }
        : gap >= 2.6
          ? {
              span: 4,
              kind: 'passage' as const,
              clear: k === 'stone' || gap >= 3.2 ? 3.4 : 2.8,
              spring: 2.15,
              open: true,
              asset: k === 'stone' || gap >= 3.2 ? 'arch_stone' : 'arch_timber',
            }
          : { span: BAY, kind: 'door' as const, clear: DOOR_CLEAR, spring: DOOR_SPRING, open: !!door.open, asset: set.door }
    const floor = door.floor ?? 0
    const existing = openings.find((item) => item.floors && Math.abs(item.center - door.at) < 0.05 && item.span === spec.span)
    if (existing?.floors) {
      existing.floors.add(floor)
      existing.open = existing.open || spec.open
      continue
    }
    openings.push({
      ...spec,
      center: door.at,
      left: door.at - spec.span / 2,
      right: door.at + spec.span / 2,
      floors: new Set([floor]),
    })
  }
  for (const wx of windows) {
    const left = wx - BAY / 2
    const right = wx + BAY / 2
    if (openings.some((item) => right > item.left + 0.02 && left < item.right - 0.02)) continue
    openings.push({
      left,
      right,
      center: wx,
      span: BAY,
      kind: 'window',
      clear: WIN_CLEAR,
      spring: WIN_HEAD,
      open: false,
      asset: set.window,
      floors: null,
    })
  }
  // One spell strike, ground floor only, on the east wall beside the yard door.
  if (facade === 'inn' && side === 'e') {
    const at = 15.4
    openings.push({
      left: at - BAY / 2,
      right: at + BAY / 2,
      center: at,
      span: BAY,
      kind: 'breach',
      clear: 0.48,
      spring: 1.78,
      open: true,
      asset: 'bay_breach',
      floors: new Set([0]),
    })
  }
  const role = (opening: Opening, floor: number): 'hole' | 'window' | 'wall' => {
    if (opening.floors === null) return 'window'
    if (opening.floors.has(floor)) return 'hole'
    if (opening.kind === 'door' && opening.span <= BAY + 0.01 && windows.length > 0) return 'window'
    return 'wall'
  }
  const yaw = facadeYaw(axis, outward)
  const normal = axis === 'x' ? { x: 0, z: outward } : { x: outward, z: 0 }
  const blocks: Block[] = []
  const posted = new Set<string>()
  const doorFrame = finish === 'stone' ? 'bay_door_stone' : finish === 'timber' ? 'bay_door_timber' : 'bay_door_oak'
  const winFrame = facade === 'inn' ? 'bay_win_inn' : finish === 'stone' ? 'bay_win_stone' : finish === 'timber' ? 'bay_win_timber' : 'bay_win_oak'
  const slots: Slot[] = []
  for (const opening of openings) {
    if (!opening.floors || opening.kind === 'window' || opening.kind === 'breach') continue
    for (const floor of opening.floors) {
      slots.push({
        center: opening.center,
        span: opening.span,
        kind: opening.kind,
        clear: opening.clear,
        spring: opening.spring,
        open: opening.open,
        asset: opening.asset,
        floor,
      })
    }
  }
  // The inn shell mesh owns plaster, frames and the roof. Collision stays here and uses the wall thickness.
  const dress = facade !== 'inn'
  const thick = facade === 'inn' ? THICK : COLLIDE
  for (let floor = 0; floor < floors; floor++) {
    const bottom = base + floor * STOREY
    const top = bottom + STOREY
    const blocked = openings.filter((item) => role(item, floor) !== 'wall')
    for (const opening of blocked) blocks.push({ side, floor, a0: opening.left, a1: opening.right })
    for (const opening of blocked) {
      const use = role(opening, floor)
      const x = axis === 'z' ? fixed : opening.center
      const z = axis === 'z' ? opening.center : fixed
      if (use === 'hole') {
        if (opening.kind === 'breach') {
          const breach = sized('bay_breach')
          if (breach) place('bay_breach', x, bottom + breach[1] / 2, z, breach[0], breach[1], breach[2], { ry: yaw }, 'none')
          bayBox(opening.center, fixed, axis, opening.clear, bottom, bottom + 1.02, undefined, thick)
          openingCollision(opening.center, fixed, axis, opening.span, opening.clear, 1.78, bottom, top, false, thick)
          if (dress && floor === 0 && KIT.foundation) {
            const skirt = KIT.foundation.size
            putModule('foundation', opening.center, fixed, axis, bottom - skirt[1] + 0.05, yaw)
          }
          continue
        }
        if (dress) putModule(opening.asset, opening.center, fixed, axis, bottom, yaw)
        openingCollision(opening.center, fixed, axis, opening.span, opening.clear, opening.spring, bottom, top, false, thick)
        if (dress && opening.kind === 'door' && !opening.open) {
          const frame = sized(doorFrame)
          // The leaf hinge is at center − gap/2. Yaw π and π/2 put that edge on local +X, so mirror the frame.
          const hingeOnPositive = Math.abs(yaw - Math.PI) < 0.01 || Math.abs(yaw - Math.PI / 2) < 0.01
          if (frame) place(doorFrame, x, bottom + frame[1] / 2, z, frame[0] * (hingeOnPositive ? -1 : 1), frame[1], frame[2], { ry: yaw }, 'none')
          if (floor === 0) plinthReturn(opening.center, fixed, axis, opening.span, bottom, yaw, outward)
        }
        continue
      }
      if (dress) putModule(set.window, opening.center, fixed, axis, bottom, yaw)
      openingCollision(opening.center, fixed, axis, opening.span, WIN_CLEAR, WIN_HEAD, bottom, top, true, thick)
      bayBox(opening.center, fixed, axis, opening.span, bottom, bottom + WIN_SILL, undefined, thick)
      if (dress && floor === 0 && KIT.foundation) {
        const skirt = KIT.foundation.size
        putModule('foundation', opening.center, fixed, axis, bottom - skirt[1] + 0.05, yaw)
      }
      const winAsset = floor === floors - 1 ? `${winFrame}_low` : winFrame
      const win = sized(winAsset)
      if (dress && win) place(winAsset, x, bottom + win[1] / 2, z, win[0], win[1], win[2], { ry: yaw }, 'none')
      const shutter = sized('bay_shutter')
      if (dress && shutter) {
        for (const sign of [-1, 1] as const) {
          const along = sign * 0.86
          place(
            'bay_shutter',
            x + (axis === 'z' ? normal.x * 0.28 : along),
            bottom + (floor === floors - 1 ? 1.42 : 1.86),
            z + (axis === 'z' ? along : normal.z * 0.28),
            shutter[0],
            shutter[1],
            shutter[2],
            { ry: yaw + sign * 0.38 },
            'none',
          )
        }
      }
      if (dress) wallTrim(opening.center, fixed, axis, opening.span, bottom, top, yaw, outward, floor, false, posted)
    }
    for (const piece of wallRuns(a, b, blocked)) {
      if (dress) putModule(clipName(set.wall, piece.len), piece.at, fixed, axis, bottom, yaw)
      bayBox(piece.at, fixed, axis, piece.len, bottom, top, undefined, thick)
      if (dress) wallTrim(piece.at, fixed, axis, piece.len, bottom, top, yaw, outward, floor, true, posted)
      if (dress && floor === 0) {
        const skirt = clipName('foundation', piece.len)
        const skirtSize = KIT[skirt]?.size
        if (skirtSize) putModule(skirt, piece.at, fixed, axis, bottom - skirtSize[1] + 0.05, yaw)
      }
    }
  }
  return { slots, blocks }
}

function wellAgainst(foot: { x0: number; z0: number; x1: number; z1: number }, wall: 'e' | 'w', end: 'n' | 's'): StairWell {
  const inset = STAIR_INSET
  const x0 = wall === 'w' ? foot.x0 + inset : foot.x1 - inset - STAIR_SPAN
  const z0 = end === 'n' ? foot.z0 + inset : foot.z1 - inset - STAIR_RUN
  return { x0, z0, x1: x0 + STAIR_SPAN, z1: z0 + STAIR_RUN, exit: wall === 'w' ? 'e' : 'w', dir: end === 's' ? 1 : -1 }
}

const beamDir = new Vector3()
const beamFrom = new Vector3(0, 0, 1)
const beamQuat = new Quaternion()
const beamEuler = new Euler()

/** A beam from two hand-height endpoints. Local Z follows their difference for the full 3D length. */
export function beamPose(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const dz = b.z - a.z
  const len = Math.hypot(dx, dy, dz)
  if (len < 1e-5) return { x: a.x, y: a.y, z: a.z, len: 0, rx: 0, ry: 0, rz: 0 }
  beamDir.set(dx / len, dy / len, dz / len)
  beamQuat.setFromUnitVectors(beamFrom, beamDir)
  beamEuler.setFromQuaternion(beamQuat, 'XYZ')
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    z: (a.z + b.z) / 2,
    len,
    rx: beamEuler.x,
    ry: beamEuler.y,
    rz: beamEuler.z,
  }
}

/** Timber dogleg. The same treads drive the mesh, the stair solids, and the upper hole. */
function dogleg(well: StairWell, base: number, building: string, opts?: { mouthRail?: boolean }): Hole {
  const rise = STOREY / (STAIR_COUNT * 2)
  const width = (well.x1 - well.x0) / 2
  const going = STAIR_GOING
  const flightLen = STAIR_COUNT * going
  const upperX = well.exit === 'e' ? well.x0 + width * 1.5 : well.x0 + width * 0.5
  const lowerX = well.exit === 'e' ? well.x0 + width * 0.5 : well.x0 + width * 1.5
  const dir = well.dir
  const mouth = dir > 0 ? well.z0 : well.z1
  const landNear = mouth + dir * flightLen
  const landFar = dir > 0 ? well.z1 : well.z0
  const plan: StairPlan = {
    building,
    base,
    exit: well.exit,
    dir,
    x0: well.x0,
    z0: well.z0,
    x1: well.x1,
    z1: well.z1,
    rise,
    going,
    width,
    treads: [],
    landing: { x: (well.x0 + well.x1) / 2, z: (landNear + landFar) / 2, top: base + STAIR_COUNT * rise },
    wallX: 0,
    wallZ: 0,
  }
  const board = 0.055
  const midX = (well.x0 + well.x1) / 2
  // The well sits STAIR_INSET inside the footprint. The finished plaster is one wall thickness in.
  const skirt = STAIR_INSET - THICK
  const wallEast = well.exit === 'w'
  const wallInnerX = wallEast ? well.x1 + skirt : well.x0 - skirt
  const wallInnerZ = dir > 0 ? well.z1 + skirt : well.z0 - skirt
  plan.wallX = wallInnerX
  plan.wallZ = wallInnerZ
  const openX = well.exit === 'w' ? well.x0 : well.x1
  const loft = base + STOREY
  const landTop = plan.landing.top
  const gap = 1.05
  const span = (a: number, b: number) => [Math.min(a, b), Math.max(a, b)] as const
  const treadSolid = (x0: number, x1: number, z0: number, z1: number, top: number) => {
    const [xa, xb] = span(x0, x1)
    const [za, zb] = span(z0, z1)
    if (xb - xa < 0.05 || zb - za < 0.05) return
    solid((xa + xb) / 2, (za + zb) / 2, xb - xa, zb - za, top - 0.16, top, { stair: true })
  }
  const showMesh = building !== 'inn'
  const stepMesh = (x: number, top: number, z: number, w: number, d: number) => {
    if (!showMesh) return
    place('plank', x, top - board / 2, z, w, board, d, {}, 'none')
  }
  type RailPoint = { x: number; z: number; y: number }
  const handrail = (points: RailPoint[], block: boolean) => {
    const newel = (p: RailPoint) => {
      if (showMesh) place('post', p.x, p.y + 0.55, p.z, 0.08, 1.1, 0.08, {}, 'none')
    }
    if (points.length > 0) newel(points[0])
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i]
      const b = points[i + 1]
      const len = Math.hypot(b.x - a.x, b.z - a.z)
      const n = Math.max(1, Math.ceil(len / 1.35))
      for (let s = 0; s < n; s++) {
        const t0 = s / n
        const t1 = (s + 1) / n
        const p0 = { x: a.x + (b.x - a.x) * t0, z: a.z + (b.z - a.z) * t0, y: a.y + (b.y - a.y) * t0 }
        const p1 = { x: a.x + (b.x - a.x) * t1, z: a.z + (b.z - a.z) * t1, y: a.y + (b.y - a.y) * t1 }
        const dx = p1.x - p0.x
        const dz = p1.z - p0.z
        const seg = Math.hypot(dx, dz)
        if (seg < 0.04) continue
        const mx = (p0.x + p1.x) / 2
        const mz = (p0.z + p1.z) / 2
        const my = (p0.y + p1.y) / 2
        const rail = beamPose({ x: p0.x, y: p0.y + 0.9, z: p0.z }, { x: p1.x, y: p1.y + 0.9, z: p1.z })
        if (showMesh) {
          place('plank', rail.x, rail.y, rail.z, 0.05, 0.04, rail.len, { rx: rail.rx, ry: rail.ry, rz: rail.rz }, 'none')
          place('post', p0.x, p0.y + 0.46, p0.z, 0.045, 0.9, 0.045, {}, 'none')
        }
        if (!block) continue
        const alongZ = Math.abs(dz) >= Math.abs(dx)
        solid(mx, mz, alongZ ? 0.08 : seg, alongZ ? seg : 0.08, my, my + 0.92)
      }
    }
    if (points.length > 1) newel(points[points.length - 1])
  }
  const lowerInner = midX + (wallEast ? 0.04 : -0.04)
  const upperInner = midX + (wallEast ? -0.04 : 0.04)
  const lowerPoints: RailPoint[] = []
  const upperInnerPoints: RailPoint[] = []
  const upperOuterPoints: RailPoint[] = []
  for (let i = 0; i < STAIR_COUNT; i++) {
    const top = base + (i + 1) * rise
    const z0 = mouth + dir * i * going
    const z1 = mouth + dir * (i + 1) * going
    const zBack = i === 0 ? z0 - dir * 0.16 : z0 - dir * 0.03
    const zFront = z1 + dir * 0.03
    treadSolid(lowerInner, wallInnerX, zBack, zFront, top)
    const z = mouth + dir * (i + 0.5) * going
    const wallSide = wallEast ? 1 : -1
    const openEdge = lowerX - wallSide * (width - 0.04) / 2
    const wallEdge = wallInnerX + wallSide * 0.02
    stepMesh((openEdge + wallEdge) / 2, top, z, Math.abs(wallEdge - openEdge), going + 0.04)
    if (showMesh) box('timber', lowerX, top - rise * 0.55, z - dir * going * 0.46, width * 0.9, rise * 0.85, 0.035)
    plan.treads.push({ x: lowerX, z, top })
    lowerPoints.push({ x: lowerInner, z, y: top })
  }
  lowerPoints.push({ x: lowerInner, z: landNear, y: landTop })
  const [landZa, landZb] = span(landNear - dir * 0.04, wallInnerZ)
  treadSolid(wallEast ? openX : wallInnerX, wallEast ? wallInnerX : openX, landZa, landZb, landTop)
  const landX0 = Math.min(openX, wallInnerX)
  const landX1 = Math.max(openX, wallInnerX)
  const landZ0 = Math.min(landNear, wallInnerZ)
  const landZ1 = Math.max(landNear, wallInnerZ)
  stepMesh((landX0 + landX1) / 2, landTop, (landZ0 + landZ1) / 2, landX1 - landX0 + 0.02, landZ1 - landZ0 + 0.02)
  for (let i = 0; i < STAIR_COUNT; i++) {
    const top = base + (STAIR_COUNT + 1 + i) * rise
    const z0 = landNear - dir * i * going
    const z1 = landNear - dir * (i + 1) * going
    const zBack = z0 + dir * 0.03
    const zFront = z1 - dir * 0.03
    const arrival = i >= STAIR_COUNT - 4
    const outer = arrival ? openX + (well.exit === 'w' ? -0.28 : 0.28) : openX
    treadSolid(upperInner, outer, zBack, zFront, top)
    const z = landNear - dir * (i + 0.5) * going
    const face: 1 | -1 = dir === 1 ? -1 : 1
    stepMesh(upperX, top, z, width - 0.04, going + 0.04)
    if (showMesh) box('timber', upperX, top - rise * 0.55, z - face * going * 0.46, width * 0.9, rise * 0.85, 0.035)
    plan.treads.push({ x: upperX, z, top })
    upperInnerPoints.push({ x: upperInner, z, y: top })
    const fromMouth = Math.abs(z - mouth)
    if (fromMouth >= gap - going) upperOuterPoints.push({ x: openX, z, y: top })
  }
  upperInnerPoints.unshift({ x: upperInner, z: landNear, y: landTop })
  upperOuterPoints.unshift({ x: openX, z: landNear, y: landTop })
  upperOuterPoints.unshift({ x: openX, z: landFar, y: landTop })
  const stringer = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => {
    const pose = beamPose({ x: x0, y: y0, z: z0 }, { x: x1, y: y1, z: z1 })
    if (pose.len < 0.2 || !showMesh) return
    place('plank', pose.x, pose.y, pose.z, 0.07, 0.08, pose.len, { rx: pose.rx, ry: pose.ry, rz: pose.rz }, 'none')
  }
  const firstTop = base + rise
  const firstZ = mouth + dir * going * 0.5
  const wallSide = wallEast ? 1 : -1
  const openStringX = lowerX - wallSide * (width / 2 - 0.04)
  stringer(wallInnerX, firstTop - 0.06, firstZ, wallInnerX, landTop - 0.06, landNear)
  stringer(openStringX, firstTop - 0.06, firstZ, openStringX, landTop - 0.06, landNear)
  const lastUpper = upperInnerPoints[upperInnerPoints.length - 1]
  if (lastUpper) {
    stringer(upperX - width / 2 + 0.04, landTop - 0.06, landNear, upperX - width / 2 + 0.04, lastUpper.y - 0.06, lastUpper.z)
    stringer(upperX + width / 2 - 0.04, landTop - 0.06, landNear, upperX + width / 2 - 0.04, lastUpper.y - 0.06, lastUpper.z)
  }
  handrail(lowerPoints, true)
  handrail(upperInnerPoints, true)
  handrail(upperOuterPoints, true)
  const farZ = dir > 0 ? well.z1 : well.z0
  const mouthGuardA = wallEast ? midX : well.x0
  const mouthGuardB = wallEast ? well.x1 : midX
  // A flight that continues in the same shaft leaves the mouth open for the next dogleg.
  if (opts?.mouthRail !== false) {
    handrail(
      [
        { x: mouthGuardA, z: mouth, y: loft },
        { x: mouthGuardB, z: mouth, y: loft },
      ],
      true,
    )
  }
  handrail(
    [
      { x: well.x0, z: farZ, y: loft },
      { x: well.x1, z: farZ, y: loft },
    ],
    true,
  )
  handrail(
    [
      { x: wallEast ? well.x1 : well.x0, z: mouth, y: loft },
      { x: wallEast ? well.x1 : well.x0, z: farZ, y: loft },
    ],
    true,
  )
  const openGuardZ = mouth + dir * gap
  handrail(
    [
      { x: openX, z: openGuardZ, y: loft },
      { x: openX, z: farZ, y: loft },
    ],
    true,
  )
  STAIR_PLANS.push(plan)
  const hx0 = wallEast ? Math.min(well.x0, wallInnerX) : wallInnerX - THICK
  const hx1 = wallEast ? wallInnerX + THICK : Math.max(well.x1, wallInnerX)
  const hz0 = dir < 0 ? wallInnerZ - THICK : Math.min(well.z0, wallInnerZ)
  const hz1 = dir > 0 ? wallInnerZ + THICK : Math.max(well.z1, wallInnerZ)
  return {
    cx: (hx0 + hx1) / 2,
    cz: (hz0 + hz1) / 2,
    hw: (hx1 - hx0) / 2 + 0.02,
    hd: (hz1 - hz0) / 2 + 0.02,
  }
}

function clippedRects(x0: number, z0: number, x1: number, z1: number, holes: Hole[]) {
  let rects = [{ x0, z0, x1, z1 }]
  for (const hole of holes) rects = rects.flatMap((rect) => subtractHole(rect, hole))
  return rects.filter((rect) => rect.x1 - rect.x0 > 0.05 && rect.z1 - rect.z0 > 0.05)
}

function layFloor(x0: number, z0: number, x1: number, z1: number, top: number, holes: Hole[], thick?: number) {
  const size = KIT.floor?.size
  if (!size) return
  const sy = thick ?? size[1]
  for (const rect of clippedRects(x0, z0, x1, z1, holes)) {
    for (let x = rect.x0; x < rect.x1 - 0.001; ) {
      const w = Math.min(size[0], rect.x1 - x)
      for (let z = rect.z0; z < rect.z1 - 0.001; ) {
        const d = Math.min(size[2], rect.z1 - z)
        place('floor', x + w / 2, top - sy / 2, z + d / 2, w, sy, d, {}, 'none')
        z += d
      }
      x += w
    }
  }
}

function subtractHole(rect: { x0: number; z0: number; x1: number; z1: number }, hole: Hole) {
  const hx0 = hole.cx - hole.hw
  const hx1 = hole.cx + hole.hw
  const hz0 = hole.cz - hole.hd
  const hz1 = hole.cz + hole.hd
  if (hx1 <= rect.x0 || hx0 >= rect.x1 || hz1 <= rect.z0 || hz0 >= rect.z1) return [rect]
  const out: Array<{ x0: number; z0: number; x1: number; z1: number }> = []
  if (hz0 > rect.z0) out.push({ ...rect, z1: Math.min(rect.z1, hz0) })
  if (hz1 < rect.z1) out.push({ ...rect, z0: Math.max(rect.z0, hz1) })
  const z0 = Math.max(rect.z0, hz0)
  const z1 = Math.min(rect.z1, hz1)
  if (z1 - z0 > 0.2) {
    if (hx0 > rect.x0) out.push({ x0: rect.x0, x1: Math.min(rect.x1, hx0), z0, z1 })
    if (hx1 < rect.x1) out.push({ x0: Math.max(rect.x0, hx1), x1: rect.x1, z0, z1 })
  }
  return out
}

function floorSolids(x0: number, z0: number, x1: number, z1: number, top: number, holes: Hole[]) {
  for (const rect of clippedRects(x0, z0, x1, z1, holes)) {
    const w = rect.x1 - rect.x0
    const d = rect.z1 - rect.z0
    solid((rect.x0 + rect.x1) / 2, (rect.z0 + rect.z1) / 2, w, d, top - 0.2, top, { climb: true, inset: 0.02 })
  }
}

function placeCorners(b: Building, wallK: string, blocks: Block[], openUpper: Array<Door['side']>) {
  const asset = wallK === 'stone' ? 'corner_stone' : wallK === 'timber' ? 'corner_timber' : 'corner_plaster'
  const size = KIT[asset]?.size
  if (!size) return
  const leg = Math.max(size[0], size[2])
  const corners: Array<{ x: number; z: number; yaw: number; sides: Array<Door['side']> }> = [
    { x: b.x0, z: b.z0, yaw: 0, sides: ['w', 'n'] },
    { x: b.x1, z: b.z0, yaw: -Math.PI / 2, sides: ['e', 'n'] },
    { x: b.x1, z: b.z1, yaw: Math.PI, sides: ['e', 's'] },
    { x: b.x0, z: b.z1, yaw: Math.PI / 2, sides: ['w', 's'] },
  ]
  for (let floor = 0; floor < b.floors; floor++) {
    const bottom = b.y + floor * STOREY
    for (const corner of corners) {
      if (floor > 0 && corner.sides.some((side) => openUpper.includes(side))) continue
      const crowded = blocks.some((block) => {
        if (block.floor !== floor || !corner.sides.includes(block.side)) return false
        const at = block.side === 'n' || block.side === 's' ? corner.x : corner.z
        return block.a0 < at + leg + 0.08 && block.a1 > at - leg - 0.08
      })
      if (crowded) continue
      const ox = -size[0] / 2
      const oz = -size[2] / 2
      const c = Math.cos(corner.yaw)
      const s = Math.sin(corner.yaw)
      const rx = ox * c + oz * s
      const rz = -ox * s + oz * c
      const nudge = 0.012
      const px = corner.x + (corner.x < (b.x0 + b.x1) / 2 ? -nudge : nudge) - rx
      const pz = corner.z + (corner.z < (b.z0 + b.z1) / 2 ? -nudge : nudge) - rz
      place(asset, px, bottom + size[1] / 2, pz, size[0], size[1], size[2], { ry: corner.yaw }, 'none')
    }
  }
}

function placeRoof(b: Building) {
  const w = Math.round(b.x1 - b.x0)
  const d = Math.round(b.z1 - b.z0)
  const id = `roof_${w}x${d}`
  const asset = KIT[id]
  if (!asset) return
  const wallTop = b.y + b.floors * b.storey
  const seat = asset.seat ?? -asset.size[1] / 2
  place(id, (b.x0 + b.x1) / 2, wallTop - seat, (b.z0 + b.z1) / 2, asset.size[0], asset.size[1], asset.size[2], {}, 'none')
  layFloor(b.x0, b.z0, b.x1, b.z1, wallTop, [])
  solid((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, w - THICK * 2, d - THICK * 2, wallTop - 0.18, wallTop + 0.04)
}

function house(
  id: string,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  _h: number,
  wallK: string,
  roofK: string,
  doors: Door[],
  windows: Partial<Record<Door['side'], number[]>> = {},
  open = false,
  floors = 1,
  stairs: StairWell[] = [],
  openUpper: Array<Door['side']> = [],
) {
  const y = terraced((x0 + x1) / 2, (z0 + z1) / 2)
  const b: Building = { id, x0, z0, x1, z1, y, h: floors * STOREY, wall: wallK, roof: roofK, open, floors, storey: STOREY }
  BUILDINGS.push(b)
  const outward = { n: -1, s: 1, e: 1, w: -1 } as const
  const normal = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] } as const
  const sides = [
    { side: 'n' as const, axis: 'x' as const, fixed: z0 + THICK / 2, a: x0, b: x1, through: true },
    { side: 's' as const, axis: 'x' as const, fixed: z1 - THICK / 2, a: x0, b: x1, through: true },
    { side: 'e' as const, axis: 'z' as const, fixed: x1 - THICK / 2, a: z0, b: z1, through: false },
    { side: 'w' as const, axis: 'z' as const, fixed: x0 + THICK / 2, a: z0, b: z1, through: false },
  ]
  const blocks: Block[] = []
  for (const side of sides) {
    const sideDoors = doors.filter((door) => door.side === side.side)
    const sideFloors = openUpper.includes(side.side) ? 1 : floors
    const finish = wallK === 'stone' ? 'stone' : id === 'north-house' || id === 'south-house' || id === 'farmhouse' || id === 'lodge' ? 'timber' : wallK === 'timber' ? 'timber' : 'oak'
    const facade = id === 'inn' ? 'inn' : wallK
    const built = assembleSide(side.side, side.axis, side.fixed, side.a, side.b, y, sideFloors, wallK, side.through, sideDoors, windows[side.side] ?? [], outward[side.side], finish, facade)
    blocks.push(...built.blocks)
    for (const door of sideDoors) {
      const floor = door.floor ?? 0
      const slot = built.slots.find((item) => item.floor === floor && Math.abs(item.center - door.at) < item.span)
      const at = slot?.center ?? door.at
      const [nx, nz] = normal[side.side]
      ENTRANCES.push({
        building: id,
        side: side.side,
        at,
        x: side.side === 'e' ? x1 : side.side === 'w' ? x0 : at,
        z: side.side === 'n' ? z0 : side.side === 's' ? z1 : at,
        gap: slot?.clear ?? DOOR_CLEAR,
        open: !!door.open || slot?.kind === 'passage',
        nx,
        nz,
        floor,
      })
    }
  }
  if (id !== 'inn') placeCorners(b, wallK, blocks, openUpper)
  if (!open) {
    // The inn well is the north-west corner. A second dogleg in that shaft reaches the attic.
    // The gallery void is open on every floor above the taproom, including the attic.
    const holes: Hole[] =
      id === 'inn'
        ? [
            dogleg(wellAgainst({ x0, z0, x1, z1 }, 'w', 'n'), y, id, { mouthRail: false }),
            dogleg(wellAgainst({ x0, z0, x1, z1 }, 'w', 'n'), y + STOREY, id),
            { cx: 15.2, cz: 13.7, hw: 3, hd: 2.5 },
          ]
        : stairs.map((stair) => dogleg(stair, y, id))
    if (id !== 'inn') layFloor(x0, z0, x1, z1, y + 0.02, [], 0.28)
    floorSolids(x0, z0, x1, z1, y + 0.02, [])
    for (let level = 1; level < floors; level++) {
      const top = y + level * STOREY
      if (id !== 'inn') layFloor(x0, z0, x1, z1, top, holes)
      floorSolids(x0, z0, x1, z1, top, holes)
    }
    if (id === 'inn') {
      const wallTop = y + floors * STOREY
      const w = Math.round(x1 - x0)
      const d = Math.round(z1 - z0)
      solid((x0 + x1) / 2, (z0 + z1) / 2, w - THICK * 2, d - THICK * 2, wallTop - 0.18, wallTop + 0.04)
      const shell = sized('bay_inn')
      if (shell) place('bay_inn', INN_SHELL.x, INN_SHELL.y, INN_SHELL.z, shell[0], shell[1], shell[2], {}, 'none')
    } else placeRoof(b)
  }
  return b
}
function chimney(b: Building, x: number, z: number) {
  const size = KIT.chimney?.size ?? [0.95, 3.1, 1]
  const wallTop = b.y + b.floors * b.storey
  // The mesh is centered, and 0.22 of its height used to leave the shaft hanging through the ceiling.
  const base = wallTop + 0.06
  const seat = base + size[1] / 2
  place('chimney', x, seat, z, size[0], size[1], size[2], {}, 'none')
  PROPS.push({ k: 'stone', x, y: seat, z, sx: size[0], sy: size[1], sz: size[2], draw: false })
}

function lamp(x: number, z: number, y: number) {
  const post = KIT.post?.size ?? [0.22, 3, 0.22]
  const lantern = KIT.lantern?.size ?? [0.28, 0.55, 0.28]
  place('post', x, y + post[1] / 2, z, post[0], post[1], post[2], {}, 'none')
  place('lantern', x, y + post[1] + lantern[1] / 2, z, lantern[0], lantern[1], lantern[2], {}, 'none')
  PROPS.push({ k: 'glow', x, y: y + post[1], z, sx: lantern[0], sy: lantern[1], sz: lantern[2], draw: false })
  LIGHTS.push({ x, y: y + post[1] - 0.2, z })
}

function nearDoor(x: number, z: number) {
  return ENTRANCES.some((door) => Math.hypot(door.x - x, door.z - z) < 2.4)
}

function cover(x: number, z: number, w: number, d: number, y: number, top: number) {
  if (nearDoor(x, z)) return
  solid(x, z, w, d, y, top)
}

function table(x: number, y: number, z: number, sx = 1.6, sz = 0.9) {
  const height = KIT.table?.size[1] ?? 0.78
  place('table', x, y + height / 2, z, sx, height, sz, {}, 'none')
  PROPS.push({ k: 'wood', x, y: y + height / 2, z, sx, sy: height, sz, draw: false })
  cover(x, z, Math.max(0.4, sx * 0.72), Math.max(0.35, sz * 0.72), y, y + height * 0.85)
}

function shelf(x: number, y: number, z: number, sx: number, sz: number, bottles = 4) {
  const height = KIT.shelf?.size[1] ?? 1.9
  const alongZ = sz > sx + 0.05
  const run = Math.max(sx, sz)
  const depth = Math.min(sx, sz)
  place('shelf', x, y + height / 2, z, run, height, Math.max(depth, 0.32), { ry: alongZ ? Math.PI / 2 : 0 }, 'none')
  PROPS.push({ k: 'timber', x, y: y + height / 2, z, sx: run, sy: height, sz: depth, ry: alongZ ? Math.PI / 2 : 0, draw: false })
  cover(x, z, Math.max(0.35, (alongZ ? depth : run) * 0.7), Math.max(0.28, (alongZ ? run : depth) * 0.7), y, y + height * 0.9)
  for (let i = 0; i < bottles; i++) {
    const t = bottles === 1 ? 0.5 : i / (bottles - 1)
    if (run < 0.5) continue
    const px = alongZ ? x : x - run / 2 + 0.28 + t * (run - 0.56)
    const pz = alongZ ? z - run / 2 + 0.28 + t * (run - 0.56) : z
    const kinds = ['bottle_a', 'bottle_b', 'bottle_c', 'bottle_d']
    prop(kinds[i % 4], px, y + SHELF_BOARDS[0], pz, i * 0.4)
    prop(kinds[(i + 1) % 4], px, y + SHELF_BOARDS[1], pz, i * 0.7)
    if (i % 2 === 0) prop(kinds[(i + 2) % 4], px, y + SHELF_BOARDS[2], pz, i)
    else prop('book', px, y + SHELF_BOARDS[2], pz, 0.4)
  }
}

function bench(x: number, y: number, z: number, yaw = 0) {
  const size = KIT.bench?.size ?? [1.5, 0.72, 0.42]
  place('bench', x, y + size[1] / 2, z, size[0], size[1], size[2], { ry: yaw }, 'none')
  PROPS.push({ k: 'wood', x, y: y + size[1] / 2, z, sx: size[0], sy: size[1], sz: size[2], ry: yaw, draw: false })
}

function sack(x: number, y: number, z: number, yaw = 0) {
  const size = KIT.sack?.size ?? [0.6, 0.4, 0.56]
  place('sack', x, y + size[1] / 2, z, size[0], size[1], size[2], { ry: yaw }, 'none')
  PROPS.push({ k: 'cloth', x, y: y + size[1] / 2, z, sx: size[0], sy: size[1], sz: size[2], ry: yaw, draw: false })
}

function kitProp(asset: string, x: number, y: number, z: number, yaw = 0, collide = false) {
  const size = KIT[asset]?.size
  if (!size) return
  place(asset, x, y + size[1] / 2, z, size[0], size[1], size[2], { ry: yaw }, 'none')
  if (collide) cover(x, z, size[0] * 0.72, size[2] * 0.72, y, y + size[1] * 0.85)
}

function sized(asset: string) {
  return BAY_MESH[asset]?.size ?? DRESS[asset]?.size ?? KIT[asset]?.size
}

/** Seat a dress (or kit) mesh on y. Yaw near ±90° swaps the cover footprint. */
function prop(asset: string, x: number, y: number, z: number, yaw = 0, collide = false) {
  const size = sized(asset)
  if (!size) return
  place(asset, x, y + size[1] / 2, z, size[0], size[1], size[2], { ry: yaw }, 'none')
  if (!collide) return
  const turned = Math.abs(Math.sin(yaw)) > 0.7
  const w = (turned ? size[2] : size[0]) * 0.7
  const d = (turned ? size[0] : size[2]) * 0.7
  cover(x, z, Math.min(w, 1.7), Math.min(d, 1.7), y, y + Math.min(size[1], 1.35) * 0.85)
}

/** A plant seated on the ground, scaled from its native size so the stem stays rooted. */
function sprout(asset: string, x: number, z: number, scale = 1, yaw = 0) {
  const size = sized(asset)
  if (!size) return
  const gy = groundY(x, z)
  place(asset, x, gy + (size[1] * scale) / 2, z, size[0] * scale, size[1] * scale, size[2] * scale, { ry: yaw }, 'none')
}

function hang(asset: string, x: number, top: number, z: number, yaw = 0) {
  const size = sized(asset)
  if (!size) return
  place(asset, x, top - size[1] / 2, z, size[0], size[1], size[2], { ry: yaw }, 'none')
}

function stock(x: number, y: number, z: number, n: number, along: 'x' | 'z', span: number) {
  const kinds = ['bottle_a', 'bottle_b', 'bottle_c', 'bottle_d']
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1)
    const o = -span / 2 + t * span
    const jitter = ((i % 2) - 0.5) * 0.05
    prop(kinds[i % 4], along === 'x' ? x + o : x + jitter, y, along === 'z' ? z + o : z + jitter, i * 0.55)
  }
}

function glow(x: number, y: number, z: number, light?: Partial<ValleyLight>) {
  LIGHTS.push({ x, y, z, ...light })
}

function bed(x: number, y: number, z: number, sx = 1.3, sz = 2.1) {
  const height = KIT.bed?.size[1] ?? 0.7
  place('bed', x, y + height / 2, z, sx, height, sz, {}, 'none')
  PROPS.push({ k: 'wood', x, y: y + height / 2, z, sx, sy: height, sz, draw: false })
  cover(x, z, sx * 0.75, sz * 0.75, y, y + height)
}

type InteriorLeaf = { id: string; floor: number; hx: number; hy: number; hz: number; swing: number }

/** Bedroom, kitchen, and privy leaves. Exterior doors still come from the entrances. */
const INTERIOR_LEAVES: InteriorLeaf[] = []

function spanSolid(a0: number, a1: number, fixed: number, base: number, top: number, axis: 'x' | 'z', thick = 0.406) {
  const len = Math.abs(a1 - a0)
  if (len < 0.08 || top - base < 0.05) return
  const mid = (Math.min(a0, a1) + Math.max(a0, a1)) / 2
  if (axis === 'x') solid(mid, fixed, len, thick, base, top)
  else solid(fixed, mid, thick, len, base, top)
}

function leafDoor(id: string, floor: number, x0: number, x1: number, z: number, base: number, top: number, swing: number, frameMesh = true) {
  const west = Math.min(x0, x1)
  const east = Math.max(x0, x1)
  const mid = (west + east) / 2
  spanSolid(west, east, z, base + 2.32, top - 0.06, 'x')
  const frame = BAY_MESH.bay_door_oak?.size
  if (frameMesh && frame) place('bay_door_oak', mid, base + frame[1] / 2, z, frame[0], frame[1], frame[2], {}, 'none')
  const headBase = base + (frame?.[1] ?? 2.64)
  if (frameMesh && top - headBase > 0.08) {
    const headW = Math.max(east - west + 0.7, (frame?.[0] ?? 1.56) + 0.2)
    place('plank', mid, (headBase + top) / 2, z, headW, top - headBase + 0.04, 0.44, {}, 'none')
  }
  INTERIOR_LEAVES.push({ id, floor, hx: west + 0.02, hy: base, hz: z, swing })
}

function scaled(asset: string, x: number, y: number, z: number, scale: number, yaw = 0) {
  const size = sized(asset)
  if (!size) return
  place(asset, x, y + (size[1] * scale) / 2, z, size[0] * scale, size[1] * scale, size[2] * scale, { ry: yaw }, 'none')
}

/**
 * Three-floor shell. The service room is north of the bar and east of the stair.
 * The gallery is an open well. The attic landing ends at a shut door. The privy is in the east yard.
 */
function furnishInn(b: Building, y: number, up: number) {
  const east = b.x1 - THICK
  const west = b.x0 + THICK
  const south = b.z1 - THICK
  const north = b.z0 + THICK
  const gallery = up
  const attic = y + 2 * b.storey
  const ceil = y + b.floors * b.storey
  const wallZ = 9.02
  const wallSouth = wallZ + THICK / 2
  const barSize = sized('bay_longbar') ?? [5.4, 1.043, 0.86]
  const barWest = 11.55
  const barX = barWest + barSize[0] / 2
  const barNorth = wallSouth + 1.22
  const barZ = barNorth + barSize[2] / 2
  const top = y + barSize[1]

  const lampAt = (x: number, ly: number, z: number, color: string, intensity: number, distance: number) =>
    glow(x, ly, z, { color, intensity, distance })
  const groundTop = up - 0.06
  // Service wall east of the stair. One door from the aisle, and a hatch that a chest shot clears.
  const service0 = 11.48
  const service1 = 18.0
  const hatch0 = 12.55
  const hatch1 = 13.45
  const door0 = 15.05
  const door1 = 16.25
  spanSolid(service0, hatch0, wallZ, y, groundTop, 'x')
  spanSolid(hatch1, door0, wallZ, y, groundTop, 'x')
  spanSolid(door1, service1, wallZ, y, groundTop, 'x')
  spanSolid(hatch0, hatch1, wallZ, y, y + 1.02, 'x')
  spanSolid(hatch0, hatch1, wallZ, y + 1.72, groundTop, 'x')
  leafDoor('inn:service:0', 0, door0, door1, wallZ, y, up, 1, false)
  const hatch = (hatch0 + hatch1) / 2
  place('plank', hatch, y + 1.0, wallZ, 0.92, 0.08, 0.42, {}, 'none')
  place('plank', hatch, y + 1.78, wallZ, 0.92, 0.1, 0.42, {}, 'none')
  place('post', 13.08, y + 1.55, wallZ, 0.1, 3.05, 0.12, {}, 'none')
  place('post', 13.94, y + 1.55, wallZ, 0.1, 3.05, 0.12, {}, 'none')
  place('plank', hatch, y + 1.04, wallZ + 0.34, 0.78, 0.05, 0.26, {}, 'none')

  prop('bay_longbar', barX, y, barZ, 0, false)
  solid(barX, barZ, barSize[0] * 0.98, barSize[2] * 0.9, y, y + barSize[1] * 0.94)
  const ret = sized('bay_return') ?? [0.7, 1.015, 0.79]
  const retX = barX - barSize[0] / 2 + ret[0] / 2
  const retZ = barZ + barSize[2] / 2 + ret[2] / 2 - 0.06
  prop('bay_return', retX, y, retZ, 0, false)
  solid(retX, retZ, ret[0] * 0.92, ret[2] * 0.88, y, y + ret[1] * 0.92)
  const cask = sized('bay_cask') ?? [0.513, 0.66, 0.513]
  // Standing kegs under the nosing. Their solids stay inside the bar, off the aisle.
  for (const cx of [barX - 1.35, barX + 0.35]) {
    prop('bay_cask', cx, y, barNorth + cask[0] / 2 - 0.02, 0.4, true)
  }
  // Lying keg, still under the counter. rz seats the bilge on the floor and the axis along the bar.
  place('bay_cask', barX + 1.35, y + cask[0] / 2, barNorth + cask[0] / 2 + 0.02, cask[0], cask[1], cask[2], { rz: Math.PI / 2 }, 'none')
  prop('bay_ledger_open', barX - 2.15, top, barZ + 0.08, 0.2)
  prop('bay_key', barX - 2.35, top, barZ + 0.22, 0.6)
  hang('bay_key', west + 0.06, y + 1.55, wallZ + 0.55, Math.PI / 2)
  prop('bay_pitcher', barX - 1.7, top, barZ + 0.1, 0.4)
  prop('bay_towel', barX + 0.95, top + 0.02, barZ - 0.08, 0.8)
  for (let i = 0; i < 5; i++) prop('bay_tankard', barX - 0.55 + i * 0.32, top, barZ + 0.22, 0.25 * i)
  prop('bay_bottle_tall', barX + 1.15, top, barZ + 0.02, 0.4)
  prop('bay_bottle_mid', barX + 1.38, top, barZ + 0.16, 1.1)
  prop('bay_bottle_short', barX + 1.58, top, barZ - 0.02, 0.6)
  prop('bay_jug', barX + 1.82, top, barZ + 0.08, 0.3)
  // One standing, one lying, both on the top and inside the counter footprint.
  prop('bay_cask', barX - 1.35, top, barZ - 0.04, 0.2)
  place('bay_cask', barX + 2.15, top + cask[0] / 2, barZ - 0.02, cask[0], cask[1], cask[2], { rz: Math.PI / 2 }, 'none')
  // East end, customer side. North of the fight lane, east of the stools.
  prop('bay_cask', 17.15, y, 11.32, 0.5)
  place('bay_cask', 17.22, y + cask[0] / 2, 11.82, cask[0], cask[1], cask[2], { rz: Math.PI / 2 }, 'none')
  for (const [sx, sz] of [[-1.3, 0.34], [0.2, 0.36], [1.5, 0.32]] as const) {
    prop('stool', barX + sx, y, barZ + barSize[2] / 2 + sz, 0.2)
  }
  const backbar = sized('bay_backbar')
  if (backbar) {
    // Service side of the partition, centred on the hatch, clear of the door and the stair well.
    // The south face stops north of the hatch shot, which ends at z 8.1.
    const bx = 13.2
    const bw = 3.15
    const southFace = 7.9
    const bz = southFace - backbar[2] / 2
    place('bay_backbar', bx, y + backbar[1] / 2, bz, bw, backbar[1], backbar[2], {}, 'none')
    solid(bx, bz, bw * 0.96, backbar[2] * 0.92, y, y + Math.min(backbar[1], 2.55))
    const shelfZ = bz + backbar[2] / 2 - 0.05
    const bottleKinds = ['bay_bottle_tall', 'bay_bottle_mid', 'bay_bottle_short'] as const
    const lineBottles = (x: number, sy: number, z: number, n: number, span: number) => {
      for (let i = 0; i < n; i++) {
        const t = n === 1 ? 0.5 : i / (n - 1)
        const o = -span / 2 + t * span
        prop(bottleKinds[i % 3], x + o, sy, z, i * 0.35)
      }
    }
    lineBottles(bx, y + 2.4, shelfZ, 8, 2.4)
    lineBottles(bx + 0.1, y + 1.88, shelfZ, 7, 2.2)
    lineBottles(bx - 0.05, y + 1.35, shelfZ, 6, 2.1)
    prop('bay_jug', bx - 1.25, y + 1.88, shelfZ, 0.3)
    prop('bay_pitcher', bx - 0.85, y + 1.88, shelfZ, 0.5)
    prop('bay_jug', bx + 1.2, y + 2.4, shelfZ, 0.4)
    prop('bay_tankard', bx + 0.15, y + 1.35, shelfZ, 0.2)
    prop('bay_tankard', bx + 0.42, y + 1.35, shelfZ, 1.0)
    prop('bay_bowl', bx + 1.15, y + 1.35, shelfZ, 0.4)
    prop('bay_pitcher', bx - 0.15, y + 1.35, shelfZ, 0.2)
    // Standing and lying kegs in front of the dresser, beside the hatch, not in the shot's last centimetre.
    prop('bay_cask', 12.35, y, 8.42, 0.4)
    place('bay_cask', 14.2, y + cask[0] / 2, 8.42, cask[0], cask[1], cask[2], { rz: Math.PI / 2 }, 'none')
  }
  // Taproom face of the two piers. Shelves stay off the hatch and the door, and out of the aisle walk.
  const pierShelf = sized('bay_shelf')
  if (pierShelf) {
    const lip = wallSouth + pierShelf[2] * 0.35
    for (const px of [14.22, 17.05]) {
      place('bay_shelf', px, y + 1.49, wallSouth + 0.02, pierShelf[0], pierShelf[1], pierShelf[2], {}, 'none')
      const kinds = ['bay_bottle_tall', 'bay_bottle_mid', 'bay_bottle_short', 'bay_bottle_mid'] as const
      for (let i = 0; i < kinds.length; i++) prop(kinds[i], px - 0.36 + i * 0.24, y + 1.13, lip, i * 0.45)
      prop('bay_tankard', px - 0.2, y + 1.37, lip, 0.3)
      prop('bay_tankard', px + 0.08, y + 1.37, lip, 0.9)
      prop('bay_tankard', px + 0.32, y + 1.37, lip, 0.15)
    }
  }
  prop('bay_bottle_mid', 12.72, y + 1.06, wallZ + 0.3, 0.2)
  prop('bay_bottle_tall', 13.02, y + 1.06, wallZ + 0.32, 0.6)
  prop('bay_bottle_short', 13.28, y + 1.06, wallZ + 0.28, 1.0)
  prop('bay_tankard', 12.86, y + 1.06, wallZ + 0.38, 0.4)
  const taper = sized('bay_taper')
  if (taper) {
    prop('bay_taper', barX - 2.05, top, barZ + 0.04, 0.3)
    place('bay_taper', barX - 1.58, top + (taper[1] * 0.78) / 2, barZ - 0.06, taper[0] * 0.9, taper[1] * 0.78, taper[2] * 0.9, { ry: 0.6 }, 'none')
    lampAt(barX - 1.82, top + 0.21, barZ, '#ffc27a', 2.8, 4.2)
  }
  // Rakes the customer face so the recessed panels read. North of the combat lane.
  lampAt(barX, y + 0.62, barZ + 0.95, '#ffc27a', 4.5, 3.6)
  glow(7.2, y + 1.85, 8.0, { color: '#d7c4a4', intensity: 2.2, distance: 5 })
  glow(7.2, y + 1.85, 17.0, { color: '#d7c4a4', intensity: 2.2, distance: 5 })
  const wheel = sized('bay_chandelier')
  if (wheel) {
    for (const [wx, wz] of [[12.2, 11.55], [16.6, 16.4]] as const) {
      place('bay_chandelier', wx, y + 2.13 + wheel[1] / 2, wz, wheel[0], wheel[1], wheel[2], {}, 'none')
      lampAt(wx, y + 2.13 + wheel[1] * 0.45, wz, '#ffb060', 6, 8)
    }
  }
  // Under the south beams, above a standing head, so the sag is not a black ceiling.
  lampAt(15.1, y + 2.35, 17.4, '#ffb060', 5, 6.5)
  table(12.0, y, 6.95, 1.35, 0.62)
  prop('bay_board', 12.15, y + TABLE_TOP, 6.7, 0.2)
  prop('bay_jug', 12.7, y + TABLE_TOP, 6.83, 0.5)
  prop('bread', 12.45, y + TABLE_TOP, 6.9, 0.3)
  hang('herb_bundle', 12.35, y + 2.15, north + 0.08, 0.2)
  prop('bay_tub', 15.85, y, 6.9, 0.4, true)
  prop('bay_cask', 16.05, y, 7.3, 0.5, true)
  hang('bay_towel', 16.7, y + 1.45, 6.85, 0.4)
  prop('bay_larder', 14.55, y, 7.1, 0, true)
  const rack = sized('bay_rack')
  if (rack) place('bay_rack', 15.55, y + 1.35, north + rack[2] / 2, rack[0], rack[1], rack[2], {}, 'none')
  const trestleTop = y + (sized('bay_trestle')?.[1] ?? 0.76)
  prop('bay_trestle', 9.8, y, 17.85, 0, false)
  solid(9.8, 17.85, 2.35, 0.72, y, y + 0.74)
  prop('bay_chair', 11.45, y, 17.85, -Math.PI / 2, true)
  prop('bay_runner', 9.8, trestleTop, 17.85, 0.05)
  prop('bay_board', 9.4, trestleTop, 17.9, 0.3)
  prop('bread', 9.7, trestleTop, 17.75, 0.2)
  prop('bay_bowl', 10.2, trestleTop, 17.8, 0.4)
  prop('bay_spill', 10.4, y, 17.2)
  const supperTop = y + (sized('bay_suppers')?.[1] ?? 0.74)
  prop('bay_suppers', 18.7, y, 18.0, 0, true)
  prop('bay_chair', 18.7, y, 17.2, Math.PI, true)
  prop('bay_chair', 17.95, y, 18.0, Math.PI / 2, true)
  prop('bay_tankard', 18.55, supperTop, 18.05, 0.4)
  prop('bay_settle', 8.66, y, 15.15, Math.PI / 2, true)
  // Beside the hearth mouth. A settle on x 15.15 sat across the fire.
  prop('bay_settle', 13.05, y, 18.45, Math.PI, true)
  const supperTop2 = y + (sized('bay_suppers')?.[1] ?? 0.74)
  prop('bay_suppers', 11.05, y, 15.2, 0, true)
  prop('bay_chair', 11.05, y, 14.34, Math.PI, true)
  prop('bay_chair', 11.9, y, 15.2, -Math.PI / 2, true)
  prop('bay_chair', 11.05, y, 16.06, 0, true)
  prop('bay_tankard', 11.0, supperTop2, 15.15, 0.3)
  prop('bay_bowl', 11.2, supperTop2, 15.28, 0.2)
  // South of the lane, west of the hearth posts, north of the market chest.
  prop('bay_suppers', 14.15, y, 14.42, 0, true)
  prop('stool', 14.15, y, 13.95, 0.2)
  prop('stool', 14.72, y, 14.42, -Math.PI / 2)
  prop('bay_tankard', 14.0, y + 0.74, 14.38, 0.4)
  prop('bay_jug', 14.35, y + 0.74, 14.48, 0.2)
  prop('bay_trestle', 16.3, y, 15.55, 0, false)
  solid(16.3, 15.55, 2.35, 0.72, y, y + 0.74)
  prop('bay_bench', 16.3, y, 16.15, 0, true)
  prop('bay_chair', 14.65, y, 15.55, Math.PI / 2, true)
  prop('bay_chair', 17.95, y, 15.55, -Math.PI / 2, true)
  prop('bay_tankard', 16.1, y + 0.74, 15.5, 0.4)
  prop('bay_board', 16.55, y + 0.74, 15.6, 0.25)
  prop('bread', 16.35, y + 0.74, 15.55, 0.5)
  const fallen = sized('bay_bowl')
  if (fallen) place('bay_bowl', 10.6, y + 0.04, 16.9, fallen[0], fallen[1], fallen[2], { rx: 1.35, ry: 0.4 }, 'none')
  const cupboardTop = y + (sized('bay_cupboard')?.[1] ?? 0.9)
  prop('bay_cupboard', 9.4, y, 19.35, Math.PI, true)
  prop('bay_bowl', 9.15, cupboardTop, 19.35, 0.2)
  prop('bay_bowl', 9.55, cupboardTop, 19.38, 0.6)
  prop('bay_cloth', 9.75, cupboardTop, 19.3, 0.3)
  prop('bay_splinters', 10.2, y, 16.7, 0.4)
  place('bowl', 10.5, y + 0.12, 16.55, 0.24, 0.08, 0.24, { rx: 1.2, ry: 0.4 }, 'none')
  // Hearth bay. The mouth is the opening at x 18.2. The breast is the stone on the inner east face.
  const hearthZ = 13
  const mouthX = 18.2
  const postZ0 = 11.85
  const postZ1 = 14.15
  solid(mouthX, postZ0, 0.28, 0.28, y, y + 2.7)
  solid(mouthX, postZ1, 0.28, 0.28, y, y + 2.7)
  solid(mouthX, hearthZ, 0.22, postZ1 - postZ0 + 0.28, y + 2.55, y + 2.85)
  const breastX = east - 0.38
  solid(breastX, hearthZ, 0.72, 1.7, y, y + 1.45)
  chimney(b, breastX, hearthZ)
  const hearthFlame = sized('bay_hearthflame')
  if (hearthFlame) place('bay_hearthflame', breastX - 0.08, y + 0.2 + hearthFlame[1] / 2, hearthZ, hearthFlame[0], hearthFlame[1], hearthFlame[2], { ry: -Math.PI / 2 }, 'none')
  prop('kettle', 16.45, y + 0.16, 18.55, 0.6)
  prop('bay_logs', 14.15, y, 18.72, 0.35, true)
  prop('bay_logs', 16.2, y, 18.72, -0.4, true)
  prop('rug', 15.15, y + 0.02, 17.55)
  lampAt(mouthX + 0.9, y + 1.05, hearthZ, '#ff9448', 14, 14)
  prop('bay_settle', east - 0.45, y, 19.25, -Math.PI / 2, true)
  prop('bay_boots', east - 1.05, y, 16.55, 0.3)
  hang('pegs', east - 0.02, y + 1.72, 17.55, -Math.PI / 2)
  hang('bay_wetcloak', east - 0.04, y + 1.7, 17.55, -Math.PI / 2)
  prop('bay_bag', east - 0.35, y, 18.35, 0.8)
  prop('rug', 12.2, y + 0.02, 16.85)
  hang('bay_portrait', east - 0.05, y + 2.2, 16.45, -Math.PI / 2)
  hang('bay_river', west + 0.05, y + 2.05, 15.2, Math.PI / 2)
  hang('bay_bridge', east - 0.05, y + 1.9, 11.2, -Math.PI / 2)
  const sconce = sized('bay_sconce')
  if (sconce) {
    place('bay_sconce', west + 0.1, y + 1.62, 14.2, sconce[0], sconce[1], sconce[2], { ry: Math.PI / 2 }, 'none')
    lampAt(west + 0.16, y + 1.75, 14.2, '#ffc27a', 2.6, 4.4)
  }
  const curtain = (floorY: number, x: number, z: number, yaw: number, crown = 2.82) =>
    hang('bay_drape_teal', x, floorY + crown, z, yaw)
  curtain(y, west + 0.16, 8, Math.PI / 2)
  curtain(y, west + 0.16, 17, Math.PI / 2)
  curtain(y, 12, south - 0.16, Math.PI)
  curtain(y, 18, south - 0.16, Math.PI)
  curtain(y, 12, north + 0.16, 0)
  curtain(y, 17.8, north + 0.16, 0)
  hang('bay_drape_torn', 21.45, y + 2.4, 16.05, -Math.PI / 2)
  lampAt(21.55, y + 1.45, 15.4, '#9eb4c8', 1.4, 4.2)
  const rubble = sized('bay_rubble')
  if (rubble) {
    for (const [rx, rz, yaw] of [[20.55, 15.95, 0.3], [20.35, 16.15, 1.1], [20.7, 16.0, 2.1]] as const) {
      place('bay_rubble', rx, y + rubble[1], rz, rubble[0] * 2.4, rubble[1] * 2.4, rubble[2] * 2.4, { ry: yaw }, 'none')
    }
  }
  const plateShelf = sized('bay_shelf')
  if (plateShelf) place('bay_shelf', 17.2, y + 0.72 + plateShelf[1] / 2, north + 0.2, plateShelf[0], plateShelf[1], plateShelf[2], {}, 'none')

  const railAround = (floorY: number, x0: number, z0: number, x1: number, z1: number) => {
    const top = floorY + 0.95
    const t = 0.08
    solid((x0 + x1) / 2, z0, x1 - x0, t, floorY + 0.02, top)
    solid((x0 + x1) / 2, z1, x1 - x0, t, floorY + 0.02, top)
    solid(x0, (z0 + z1) / 2, t, z1 - z0, floorY + 0.02, top)
    solid(x1, (z0 + z1) / 2, t, z1 - z0, floorY + 0.02, top)
  }
  railAround(gallery, 12.2, 11.2, 18.2, 16.2)
  railAround(attic, 12.2, 11.2, 18.2, 16.2)
  // Two tables on the gallery walk along the stained glass. The void starts at x 12.2.
  const alongGlass = (z: number) => {
    prop('bay_suppers', 9.7, gallery, z, Math.PI / 2, false)
    solid(9.7, z, 0.48, 1.02, gallery, gallery + 0.68)
    prop('stool', 10.32, gallery, z - 0.4, 0.3)
    prop('stool', 10.32, gallery, z + 0.4, 0.7)
    prop('bay_tankard', 9.7, gallery + 0.74, z - 0.18, 0.4)
    prop('bay_bottle_short', 9.7, gallery + 0.74, z + 0.22, 0.5)
  }
  alongGlass(12.15)
  alongGlass(13.85)
    leafDoor('inn:attic:2', 2, 10.15, 11.45, 10.95, attic, ceil, 1, false)
    spanSolid(10.05, 11.55, 11.22, attic, ceil - 0.08, 'x', 0.28)

  solid(6.45, 11.2, 0.28, 0.28, y, y + 2.7)
  solid(6.45, 14.8, 0.28, 0.28, y, y + 2.7)
  const gy = groundY(7.2, 13)
  const step = sized('bay_step')
  if (step) place('bay_step', 7.55, gy + step[1] / 2, 13, step[0], step[1], step[2], { ry: Math.PI / 2 }, 'none')
  else place('bay_plinth', 7.72, gy + 0.05, 13, 1.35, 0.08, 0.55, {}, 'none')
  const cresset = sized('bay_cresset')
  if (cresset) {
    place('bay_cresset', 8.02 - cresset[0] / 2, y + 1.55, 14.45, cresset[0], cresset[1], cresset[2], {}, 'none')
    lampAt(8.02 - cresset[0] / 2 - 0.24, y + 1.72, 14.45, '#ffb060', 4, 6)
  }
  const dado = sized('bay_dado')
  if (dado) {
    place('bay_dado', 12.35, y + dado[1] / 2, south - 0.08, dado[0], dado[1], dado[2], { ry: Math.PI }, 'none')
    place('bay_dado', 18.7, y + dado[1] / 2, south - 0.08, dado[0], dado[1], dado[2], { ry: Math.PI }, 'none')
  }
  bench(6.7, gy, 16.15, Math.PI / 2)
  solid(6.7, 16.15, 0.45, 1.1, gy, gy + 0.5)
  // Round barrels beside the steps, outside the door span (z 12.22–13.78). One lies on its side.
  prop('bay_cask', 7.2, groundY(7.2, 10.35), 10.35, 0.4, true)
  prop('bay_cask', 7.4, groundY(7.4, 10.95), 10.95, 1.1, true)
  place('bay_cask', 6.72, groundY(6.72, 10.62) + cask[0] / 2, 10.62, cask[0], cask[1], cask[2], { rz: Math.PI / 2 }, 'none')
  prop('bay_cask', 7.25, groundY(7.25, 17.4), 17.4, 0.25, true)
  prop('bay_cask', 7.45, groundY(7.45, 18.0), 18.0, 0.8, true)
  for (let i = 0; i < 7; i++) {
    const t = i / 6
    const lx = 5.55 + t * 1.7
    const lz = 10.5 + t * 5.0
    const sag = Math.sin(Math.PI * t) * 0.42
    lampAt(lx, y + 5.2 - sag, lz, '#ffd2a0', 1.4, 3.2)
  }

  if (rubble) place('bay_rubble', 22.32, y + rubble[1], 15.12, rubble[0] * 2.2, rubble[1] * 2.2, rubble[2] * 2.2, { ry: 0.7 }, 'none')
  prop('bay_logs', 24.7, groundY(24.7, 7.7), 7.7, 0.3, true)
  prop('bay_cask', 25.7, groundY(25.7, 7.55), 7.55, 0.8, true)
  for (const [sx, sz] of [[23.3, 12.4], [23.3, 11.1], [24.4, 10.45], [25.6, 10.45], [26.5, 10.45]] as const) {
    place('bay_plinth', sx, groundY(sx, sz) + 0.04, sz, 0.62, 0.06, 0.4, { ry: sx * 0.2 }, 'none')
  }
  sprout('grass', 28.6, 7.6, 0.8, 0.4)
  sprout('grass', 24.2, 7.15, 0.7, 1.1)
  sprout('grass', 28.2, 10.8, 0.75, 0.2)
  const screenY = groundY(26.5, 11.45)
  place('plank', 26.7, screenY + 0.7, 11.45, 4.8, 0.9, 0.08, {}, 'none')
  place('post', 24.35, screenY + 0.75, 11.45, 0.14, 1.5, 0.14, {}, 'none')
  place('post', 29.05, screenY + 0.75, 11.45, 0.14, 1.5, 0.14, {}, 'none')
  solid(26.7, 11.45, 4.8, 0.14, screenY, screenY + 1.15)

  const privy = sized('bay_privy')
  if (privy) {
    const px = 27.05
    const pz = 8.7
    const py = groundY(px, pz)
    prop('bay_privy', px, py, pz, 0, false)
    const southFace = pz + privy[2] / 2
    const northFace = pz - privy[2] / 2
    const westFace = px - privy[0] / 2
    const eastFace = px + privy[0] / 2
    const head = py + 2.15
    solid(px, northFace + 0.08, privy[0] * 0.9, 0.14, py, head)
    solid(westFace + 0.08, pz, 0.14, privy[2] * 0.82, py, head)
    solid(eastFace - 0.08, pz, 0.14, privy[2] * 0.82, py, head)
    const gap = 1.18
    const jamb = (privy[0] * 0.9 - gap) / 2
    solid(px - (gap + jamb) / 2, southFace - 0.08, jamb, 0.16, py, head)
    solid(px + (gap + jamb) / 2, southFace - 0.08, jamb, 0.16, py, head)
    solid(px, southFace - 0.08, gap, 0.16, py + 2.05, head)
    solid(px, pz - 0.05, 0.5, 0.32, py, py + 0.46)
    INTERIOR_LEAVES.push({ id: 'inn:privy:0', floor: 0, hx: px - gap / 2 + 0.02, hy: py, hz: southFace - 0.1, swing: -1 })
  }
}

function furnish(b: Building) {
  const y = b.y
  const up = y + b.storey
  if (b.id === 'lodge') {
    prop('hearth', -103.35, y, -84.2, Math.PI / 2, true)
    glow(-102.7, y + 0.7, -84.2)
    table(-96.2, y, -84.4, 1.6, 0.9)
    prop('chair', -95.4, y, -83.55, 0.15)
    prop('chair', -97, y, -85.25, Math.PI)
    prop('rug', -96.2, y + 0.02, -84.2)
    bed(-99.2, y, -78.4)
    prop('pillow', -99.2, y + 0.58, -77.6)
    prop('candle', -97.4, y + 0.62, -78.2)
    shelf(-92.2, y, -87.4, 2.2, 0.35, 4)
    prop('tools', -92.4, y, -75.7, 0)
    kitProp('crate', -90.6, y, -78.4, 0.4, true)
    chimney(b, -99, -86)
  } else if (b.id === 'workshop') {
    prop('forge', 96.4, y, -94.2, 0.4, true)
    glow(96.4, y + 0.85, -93.6)
    prop('anvil', 90.2, y, -92.4, 0.6, true)
    table(93.4, y, -86.2, 1.6, 0.8)
    prop('tools', 86.2, y, -86.4, -Math.PI / 2)
    shelf(98.4, y, -86.6, 0.35, 2.2, 3)
    kitProp('crate', 88.6, y, -84.4, 0.5, true)
    kitProp('barrel', 99.2, y, -84.6, 0.8, true)
    prop('candle', 93.4, y + TABLE_TOP, -86.2)
  } else if (b.id === 'shop') {
    prop('counter', -12.4, y, 14.6, 0, true)
    stock(-12.4, y + 0.92, 14.35, 5, 'x', 1.6)
    prop('book', -11.5, y + 0.92, 14.7, 0.3)
    prop('mortar', -13.2, y + 0.92, 14.65)
    shelf(-16.4, y, 15.6, 0.35, 2, 4)
    prop('rug', -12.2, y + 0.02, 11.2)
    sack(-13.2, y, 8.6, 0.4)
    kitProp('crate', -8.6, y, 16.2, 0.4, true)
    kitProp('barrel', -8.6, y, 9.2, 0.2, true)
    kitProp('lantern', -12.4, y + 1.7, 14.2)
    glow(-12.4, y + 2.15, 14.2)
    hang('herb_bundle', -15.2, y + 2.55, 16.4, 0.4)
    table(-10.4, up, 15.2, 1.2, 0.7)
    prop('chair', -9.2, up, 15.2, -Math.PI / 2)
    prop('books', -10.4, up + TABLE_TOP, 15.3, 0.4)
    prop('candle', -10.8, up + TABLE_TOP, 15.0)
    bench(-8.6, up, 10.6, Math.PI / 2)
  } else if (b.id === 'inn') {
    furnishInn(b, y, up)
  } else if (b.id === 'bakery') {
    prop('oven', -14.8, y, 24.85, 0, true)
    glow(-14.8, y + 0.55, 25.35)
    table(-10.2, y, 33.2, 1.6, 0.8)
    prop('tray', -10.2, y + TABLE_TOP, 33.15, 0.2)
    prop('bread', -9.5, y + TABLE_TOP, 33.45)
    prop('bread', -10.7, y + 0.9, 33.0, 0.6)
    shelf(-16.2, y, 32.4, 0.35, 2, 3)
    sack(-8.8, y, 33.6, 0.6)
    kitProp('crate', -16.2, y, 26.2, 0.2, true)
    kitProp('barrel', -8.8, y, 26.4, 1.1, true)
    prop('candle', -10.2, y + TABLE_TOP, 32.7)
    chimney(b, -16, 34)
  } else if (b.id === 'apothecary') {
    prop('counter', 87.6, y, 8.05, 0, true)
    stock(87.6, y + 0.92, 8.12, 6, 'x', 1.7)
    stock(87.6, y + 0.92, 8.32, 4, 'x', 1.2)
    prop('mortar', 86.8, y + 0.92, 8.28)
    prop('books', 88.4, y + 0.92, 8.3, 0.4)
    prop('candle', 87.9, y + 0.92, 8.28)
    prop('cabinet', 88.2, y, 4.72, 0, true)
    prop('hearth', 83.15, y, 14.6, -Math.PI / 2, true)
    chimney(b, 83.2, 14.8)
    table(86.4, y, 16.15, 1.35, 0.75)
    prop('mortar', 86.15, y + TABLE_TOP, 16.2, 0.4)
    prop('tray', 86.7, y + TABLE_TOP, 16.05, 0.6)
    hang('herb_bundle', 85.2, y + 2.35, 15.7, 0.2)
    hang('herb_bundle', 85.7, y + 2.5, 15.85, 0.7)
    hang('herb_bundle', 86.2, y + 2.4, 15.65, 1.1)
    prop('rug', 88.2, y + 0.02, 11.2)
    kitProp('lantern', 87.6, y + 1.55, 7.7)
    glow(87.6, y + 1.9, 7.7)
    glow(84.7, y + 1.05, 14.2)
    const deskTop = up + (sized('desk')?.[1] ?? 0.76)
    prop('desk', 84.7, up, 7.15, 0, true)
    prop('chair', 84.7, up, 7.85, 0.05)
    prop('books', 84.45, deskTop, 7.05, 0.3)
    prop('book', 84.7, deskTop + 0.16, 7.12, 0.2)
    prop('candle', 84.95, deskTop, 7.22)
    glow(84.95, up + 1.35, 7.2)
    prop('bedstead', 89.2, up, 15.15, 0, true)
    table(91.15, up, 15.15, 0.55, 0.45)
    prop('candle', 91.15, up + TABLE_TOP, 15.15)
    glow(91.15, up + 1.2, 15.15)
    shelf(84.7, up, 10.4, 0.38, 1.6, 3)
  } else if (b.id === 'farmhouse') {
    prop('hearth', -92.4, y, 58.7, 0, true)
    glow(-92.4, y + 0.65, 59.25)
    table(-90.2, y, 70.2, 1.6, 0.9)
    prop('chair', -89.4, y, 69.55, Math.PI)
    prop('chair', -91, y, 70.85, 0.1)
    prop('rug', -91, y + 0.02, 68.8)
    prop('bread', -90.2, y + TABLE_TOP, 70.15)
    bed(-96.2, y, 70.4)
    prop('pillow', -96.2, y + 0.58, 71.1)
    shelf(-86.6, y, 70.6, 0.35, 2, 3)
    kitProp('crate', -86.4, y, 60.8, 0.2, true)
    kitProp('barrel', -97.2, y, 62.2, 0.7, true)
    chimney(b, -96, 60)
  } else if (b.id === 'barn') {
    prop('hay', -78.4, y, 86.2, 0.2, true)
    prop('hay', -78.2, y, 90.4, 0.6, true)
    prop('hay', -70.2, y, 88.4, 0.3, true)
    prop('tools', -81.75, y, 82.4, -Math.PI / 2)
    kitProp('crate', -80.2, y, 84.2, 0.3, true)
    kitProp('barrel', -70.4, y, 82.6, 1, true)
    prop('lantern', -76.4, y + 1.6, 86)
    glow(-76.4, y + 2.1, 86)
  } else if (b.id === 'mill') {
    const gear = sized('gear')
    if (gear) place('gear', 92.2, y + 0.72, 80.2, 1.35, gear[1], 1.35, { rx: Math.PI / 2 }, 'none')
    table(90.4, y, 80.6, 1.4, 0.75)
    sack(84.6, y, 82.2, 0.4)
    sack(85.4, y, 82.8, 1.1)
    shelf(82.5, y, 70.4, 0.38, 1.6, 3)
    kitProp('barrel', 82.8, y, 73.2, 0.2, true)
    prop('candle', 90.4, y + TABLE_TOP, 80.5)
    glow(90.4, y + 1.5, 80.4)
    table(91.2, up, 78.4, 1.2, 0.7)
    prop('books', 91.2, up + TABLE_TOP, 78.5, 0.3)
    sack(88.4, up, 80.2)
    prop('candle', 91.6, up + TABLE_TOP, 78.2)
    glow(91.4, up + 1.4, 78.4)
  } else if (b.id === 'storehouse') {
    kitProp('crate', 110.4, y, 76.2, 0.4, true)
    kitProp('crate', 108.2, y, 80.4, 0.8, true)
    kitProp('barrel', 104.6, y, 81.2, 0.3, true)
    shelf(111.2, y, 74.2, 0.35, 2, 2)
    sack(106.2, y, 72.6, 0.3)
    prop('tools', 112.2, y, 80.6, Math.PI / 2)
    prop('candle', 108.2, y + 0.85, 80.2)
    glow(108.2, y + 1.6, 80.2)
  } else if (b.id === 'church') {
    for (const row of [0, 3, 6]) prop('pew', -23.15, y, row, -Math.PI / 2, true)
    table(-29.2, y, 7.4, 1.4, 0.7)
    prop('candelabra', -29.2, y + TABLE_TOP, 7.35)
    prop('book', -28.7, y + TABLE_TOP, 7.55, 0.4)
    prop('candle', -23.8, y, 0.2)
    prop('candle', -23.8, y, 6.2)
    glow(-29.2, y + 1.5, 7.4)
    glow(-23.6, y + 1.35, 3)
    kitProp('lantern', -24.4, y + 1.15, 8.2)
  } else if (b.id === 'north-house') {
    // Mender's cottage. Sewing bench under the south window, breakfast to the east, bed in the north corner.
    prop('sewbench', 12.4, y, -6.35, 0, true)
    prop('stool', 12.4, y, -7.25, 0.1)
    prop('candle', 13.05, y + (sized('sewbench')?.[1] ?? 0.78), -6.35)
    prop('chair', 16.7, y, -8.7, 0.4)
    prop('cloak', 16.7, y + 0.42, -8.62, 0.3)
    const board = y + (sized('dining')?.[1] ?? 0.75)
    prop('dining', 17.35, y, -7.55, 0.15, true)
    prop('bowl', 17.05, board, -7.45)
    prop('kettle', 17.55, board, -7.7, 0.4)
    prop('bread', 17.55, board, -7.35, 0.2)
    prop('hearth', 15.2, y, -15.1, 0, true)
    prop('pot', 15.2, y + 0.02, -14.6, 0.2)
    glow(15.2, y + 1.05, -13.7)
    chimney(b, 12, -14)
    prop('bedstead', 12.25, y, -14.5, Math.PI, true)
    hang('pegs', 10.55, y + 1.55, -13.3, -Math.PI / 2)
    prop('washstand', 13.7, y, -14.35, Math.PI, true)
    prop('rug', 14.6, y + 0.02, -9.2)
  } else if (b.id === 'south-house') {
    // Family home. Dining nook on the west window, sleeping alcove screened to the east.
    prop('wallbench', 8.85, y, 28.15, -Math.PI / 2, true)
    const board = y + (sized('dining')?.[1] ?? 0.75)
    prop('dining', 10.55, y, 28.15, 0, true)
    prop('bowl', 10.15, board, 28.05)
    prop('bowl', 10.55, board, 28.35)
    prop('bowl', 10.95, board, 28.05)
    prop('bread', 10.55, board, 27.85, 0.4)
    prop('chair', 11.45, y, 28.15, -Math.PI / 2)
    prop('chair', 10.55, y, 29.15, Math.PI)
    prop('candle', 10.9, board, 28.15)
    glow(10.7, y + 1.15, 28.15)
    prop('dresser', 14.6, y, 26.7, 0, true)
    prop('screen', 15.15, y, 33.9, Math.PI / 2, true)
    prop('bedstead', 16.95, y, 36.15, 0, true)
    prop('toy', 16.55, y, 34.15, 0.6)
    hang('coats', 8.85, y + 1.7, 29.7, -Math.PI / 2)
    prop('chest', 14.35, y, 35.6, 0.4, true)
    hang('patch', 17.62, y + 1.75, 30.4, Math.PI / 2)
    prop('rug', 12.2, y + 0.02, 31.4, 0.2)
  }
}

/** Stone landing and steps from the workshop's south door down to the falling grade. */
function workshopStoop() {
  const b = BUILDINGS.find((item) => item.id === 'workshop')
  if (!b) return
  const floor = b.y + 0.02
  const x = 94
  const outer = b.z1 + 0.32
  const landFar = outer + 1.4
  const zc = (outer + landFar) / 2
  const gLand = groundY(x, zc)
  const landH = Math.max(0.45, floor - Math.min(gLand, floor - 0.15) + 0.4)
  box('stone', x, floor - landH / 2, zc, 2.1, landH, landFar - outer)
  solid(x, zc, 1.9, landFar - outer + 0.06, floor - 0.2, floor, { climb: true })
  let z = landFar
  let top = floor
  for (let i = 0; i < 9; i++) {
    const next = z + 0.32
    const g = groundY(x, next)
    if (top <= g + 0.1) break
    const stepTop = top - Math.min(0.18, top - g)
    const pier = Math.max(0.4, stepTop - g + 0.4)
    box('stone', x, stepTop - pier / 2, next, 1.8, pier, 0.4)
    solid(x, next, 1.6, 0.42, stepTop - 0.16, stepTop, { stair: true })
    z = next
    top = stepTop
  }
  for (let px = b.x0 + 1.2; px < b.x1; px += 1.4) {
    if (Math.abs(px - x) < 1.7) continue
    const gz = groundY(px, b.z1 + 0.35)
    if (floor - gz < 0.45) continue
    box('stone', px, (gz + floor) / 2, b.z1 + 0.28, 1.2, floor - gz, 0.45)
  }
}

function rock(x: number, z: number, w: number, d: number, h: number) {
  const y = groundY(x, z)
  PROPS.push({ k: 'stone', x, y: y + h / 2, z, sx: w, sy: h, sz: d, draw: false })
  solid(x, z, w, d, y, y + h)
  const face = KIT.cliff_face?.size
  if (face && (h >= 4 || Math.max(w, d) >= 8)) {
    const alongX = w >= d
    const length = alongX ? w : d
    const yaw = alongX ? 0 : Math.PI / 2
    const nx = Math.max(1, Math.round(length / (face[0] * 0.78)))
    const ny = Math.max(1, Math.round(h / (face[1] * 0.82)))
    const u = Math.min(length / nx / face[0], h / ny / face[1], 1.02)
    for (let i = 0; i < nx; i++) {
      for (let iy = 0; iy < ny; iy++) {
        const t = -length / 2 + (length / nx) * (i + 0.5)
        const px = alongX ? x + t : x
        const pz = alongX ? z : z + t
        const py = y - 0.55 + face[1] * u * iy + (face[1] * u) / 2
        const jitter = ((i * 5 + iy * 3) % 5 - 2) * 0.05
        const stretch = 0.94 + (i % 3) * 0.05
        place('cliff_face', px, py, pz, face[0] * u * stretch, face[1] * u, face[2] * u * 0.85, { ry: yaw + jitter }, 'none')
      }
    }
    const toe = KIT.rock_a?.size
    if (toe) {
      const end = length / 2 - 0.4
      for (const sign of [-1, 1]) {
        const px = alongX ? x + sign * end : x + d * 0.15
        const pz = alongX ? z + w * 0.02 : z + sign * end
        const tu = Math.min(1.1, h / toe[1])
        place('rock_a', px, y + (toe[1] * tu) / 3, pz, toe[0] * tu * 0.7, toe[1] * tu * 0.55, toe[2] * tu * 0.7, { ry: yaw + sign }, 'none')
      }
    }
    return
  }
  const asset = Math.max(w, d) >= 6 || h > 2.2 ? 'rock_a' : 'rock_b'
  const size = KIT[asset]?.size ?? [3.2, 2.2, 3]
  if (Math.max(w, d) < 6) {
    const u = Math.min(w / size[0], h / size[1], d / size[2], 1.35)
    const yaw = (Math.abs(Math.round(x * 3 + z)) % 5) * 0.18
    place(asset, x, y + (size[1] * u) / 2, z, size[0] * u, size[1] * u, size[2] * u, { ry: yaw }, 'none')
    return
  }
  const nx = Math.max(1, Math.round(w / size[0]))
  const nz = Math.max(1, Math.round(d / size[2]))
  const ny = Math.max(1, Math.round(h / size[1]))
  const u = Math.min((w / nx) / size[0], (h / ny) / size[1], (d / nz) / size[2], 1.25)
  for (let ix = 0; ix < nx; ix++) {
    for (let iz = 0; iz < nz; iz++) {
      for (let iy = 0; iy < ny; iy++) {
        const px = x - w / 2 + (w / nx) * (ix + 0.5)
        const pz = z - d / 2 + (d / nz) * (iz + 0.5)
        const py = y + size[1] * u * iy + (size[1] * u) / 2
        place(asset, px, py, pz, size[0] * u, size[1] * u, size[2] * u, {}, 'none')
      }
    }
  }
}

let treeCount = 0

function tree(x: number, z: number, s = 1) {
  const y = groundY(x, z)
  const kind = ['tree_a', 'tree_b', 'tree_c'][treeCount % 3]
  treeCount++
  const size = (KIT[`${kind}_trunk`] ?? KIT[kind])?.size ?? [4.2, 7.2, 4.4]
  const h = size[1] * s
  const yaw = rnd(treeCount) * Math.PI * 2
  const scale: [number, number, number] = [size[0] * s, h, size[2] * s]
  // The canopy and trunk share one centered mesh pair. Some exports keep both parts on the trunk id.
  if (KIT[kind]) place(kind, x, y + h / 2, z, scale[0], scale[1], scale[2], { ry: yaw }, 'none')
  place(`${kind}_trunk`, x, y + h / 2, z, scale[0], scale[1], scale[2], { ry: yaw }, 'none')
  solid(x, z, 0.45 * s, 0.45 * s, y, y + 2.4 * s)
  PROPS.push({ k: 'timber', x, y: y + 1.2 * s, z, sx: 0.4 * s, sy: 2.4 * s, sz: 0.4 * s, draw: false })
  PROPS.push({ k: 'leaf', x, y: y + h * 0.62, z, sx: scale[0] * 0.8, sy: h * 0.4, sz: scale[2] * 0.8, draw: false })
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
    box(spec.id === 'stone' ? 'stone' : 'timber', spec.x, y - 0.06, spec.z, 20, 0.16, 4.4)
    wall(spec.x, spec.z - 2.45, 18, 0.35, y, y + 0.85, 'timber')
    wall(spec.x, spec.z + 2.45, 18, 0.35, y, y + 0.85, 'timber')
    lamp(spec.x - 8, spec.z + 2.2, y)
  }
  for (let i = -2; i <= 2; i++) {
    box('stone', FORD.x + i * 1.5, 0.18, FORD.z + (i % 2) * 0.8, 0.9, 0.22, 0.7)
  }
}

function buildVillage() {
  const lodge = house('lodge', -104, -90, -88, -76, 4.4, 'timber', 'slate', [
    { side: 'e', at: -82 },
    { side: 's', at: -96 },
  ], { s: [-98, -92], e: [-86] })
  const workshop = house('workshop', 86, -98, 102, -82, 4.3, 'stone', 'slate', [
    { side: 's', at: 94 },
    { side: 'e', at: -90 },
  ], { w: [-92, -86], s: [90] })
  const shop = house(
    'shop',
    -18,
    6,
    -6,
    18,
    5.6,
    'plaster',
    'clay',
    [
      { side: 'e', at: 12, open: true },
      { side: 'e', at: 12, open: true, floor: 1 },
      { side: 'n', at: -12 },
    ],
    { n: [-14, -10], e: [8, 16], s: [-14, -10] },
    false,
    2,
    [wellAgainst({ x0: -18, z0: 6, x1: -6, z1: 18 }, 'w', 'n')],
  )
  const inn = house('inn', 8, 6, 22, 20, 5.6, 'plaster', 'clay', [
    { side: 'w', at: 13 },
    { side: 'e', at: 17.6 },
  ], { w: [8, 17], s: [12, 18], n: [12, 18] }, false, 3)
  const bakery = house('bakery', -18, 24, -6, 36, 4.4, 'plaster', 'clay', [
    { side: 'e', at: 30 },
    { side: 'w', at: 30 },
  ], { e: [26, 34], s: [-14, -10] })
  const church = house('church', -32, -6, -20, 10, 5.2, 'stone', 'slate', [
    { side: 's', at: -26 },
    { side: 'n', at: -26 },
  ], { s: [-29, -21], e: [2, 6] }, false, 2, [wellAgainst({ x0: -32, z0: -6, x1: -20, z1: 10 }, 'w', 'n')])
  const shaft = KIT.tower?.size
  const spire = KIT.roof_tower?.size
  if (shaft && spire) {
    const tx = -33.3
    const tz = -4.6
    const cy = terraced(tx, tz)
    box('stone', tx + 0.35, cy + 0.28, tz + 0.2, 3.4, 0.7, 3.4)
    place('tower', tx, cy + shaft[1] / 2, tz, shaft[0], shaft[1], shaft[2], {}, 'none')
    place('roof_tower', tx, cy + shaft[1] + spire[1] / 2 - 0.25, tz, spire[0], spire[1], spire[2], {}, 'none')
    solid(tx, tz, 2.1, 2.1, cy, cy + shaft[1])
  }
  const northHouse = house('north-house', 10, -16, 20, -4, 4.3, 'plaster', 'clay', [
    { side: 's', at: 15 },
    { side: 'e', at: -10 },
  ], { s: [12, 18] })
  const southHouse = house('south-house', 8, 26, 18, 38, 4.3, 'plaster', 'slate', [
    { side: 'w', at: 32 },
    { side: 's', at: 13 },
  ], { w: [28, 36] })
  const apo = house('apothecary', 82, 4, 96, 18, 5.6, 'plaster', 'slate', [
    { side: 'w', at: 11 },
    { side: 'e', at: 11 },
  ], { w: [7, 15], s: [86, 92] }, false, 2, [wellAgainst({ x0: 82, z0: 4, x1: 96, z1: 18 }, 'e', 's')])
  const farm = house('farmhouse', -100, 58, -84, 74, 4.4, 'plaster', 'clay', [
    { side: 'e', at: 66 },
    { side: 'w', at: 66 },
  ], { e: [62, 70], s: [-96, -88] })
  const barn = house('barn', -82, 78, -66, 94, 5, 'timber', 'clay', [
    { side: 's', at: -74, gap: 2.8 },
    { side: 'n', at: -74, gap: 2.8 },
  ], { e: [82, 90] }, false, 2, [wellAgainst({ x0: -82, z0: 78, x1: -66, z1: 94 }, 'e', 's')])
  const mill = house('mill', 80, 68, 96, 84, 5.6, 'timber', 'slate', [
    { side: 'w', at: 76 },
    { side: 's', at: 88 },
  ], { w: [72, 80], s: [84, 92] }, false, 2, [wellAgainst({ x0: 80, z0: 68, x1: 96, z1: 84 }, 'e', 'n')])
  const store = house('storehouse', 100, 70, 114, 84, 4.2, 'timber', 'slate', [
    { side: 'w', at: 77 },
    { side: 's', at: 107 },
  ], { w: [73, 81] })
  for (const combat of [lodge, workshop, shop, inn, bakery, church, northHouse, southHouse, apo, farm, barn, mill, store]) {
    combat.combat = true
  }
  house('cloister', -62, -14, -34, 14, 5.2, 'stone', 'slate', [
    { side: 'n', at: -48, gap: 3.4, open: true },
    { side: 's', at: -48, gap: 3.4, open: true },
    { side: 'e', at: 0, gap: 3.4, open: true },
    { side: 'w', at: 0, gap: 3.4, open: true },
    { side: 'n', at: -48, gap: 3.4, open: true, floor: 1 },
    { side: 's', at: -48, gap: 3.4, open: true, floor: 1 },
    { side: 'e', at: 0, gap: 3.4, open: true, floor: 1 },
    { side: 'w', at: 0, gap: 3.4, open: true, floor: 1 },
  ], {}, true, 2)
  BUILDINGS[BUILDINGS.length - 1].open = true

  furnish(lodge)
  furnish(workshop)
  workshopStoop()
  furnish(shop)
  furnish(inn)
  furnish(bakery)
  furnish(apo)
  furnish(farm)
  furnish(barn)
  furnish(mill)
  furnish(store)
  furnish(church)
  furnish(northHouse)
  furnish(southHouse)

  const shopY = shop.y
  deck(-6.22, 9.6, -2.1, 14.4, shopY + shop.storey, 'wood', 0.02)
  wall(-2.1, 12, 0.15, 4.4, shopY + shop.storey, shopY + shop.storey + 0.85, 'timber')
  wall(-3.9, 9.6, 3.2, 0.15, shopY + shop.storey, shopY + shop.storey + 0.85, 'timber')
  wall(-3.9, 14.4, 3.2, 0.15, shopY + shop.storey, shopY + shop.storey + 0.85, 'timber')
  bed(-12, shopY + shop.storey, 13, 1.2, 1.8)
  LIGHTS.push({ x: -12, y: shopY + shop.storey + 1.6, z: 12 })

  const cy = BUILDINGS.find((b) => b.id === 'cloister')!.y
  deck(-61.9, -8, -58, 8, cy + STOREY, 'stone')
  deck(-38, -8, -34.2, 8, cy + STOREY, 'stone')
  flight(-58.6, 8.2, 'z', -1, 10, cy, 1.8, STOREY / 10)
  flight(-37.4, 8.2, 'z', -1, 10, cy, 1.8, STOREY / 10)
  wall(-59.4, -8, 2.2, 0.2, cy + STOREY, cy + STOREY + 0.9, 'timber')
  wall(-59.4, 6.2, 2.2, 0.2, cy + STOREY, cy + STOREY + 0.9, 'timber')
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
  box('water', -48, cy + TABLE_TOP, 0, 2.2, 0.16, 2.2)
  lamp(-48, 6, cy)
  bench(-56.2, cy, 2.4, Math.PI / 2)
  bench(-40.2, cy, -2.2, -Math.PI / 2)
  prop('planter', -54.2, cy, 4.2, 0.4)
  prop('planter', -42.2, cy, -4.4, 1.1)
  prop('shrub', -58.4, cy, -4.6, 0.8)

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
  BUILDINGS.push({ id: 'greenhouse', x0: 100, z0: 6, x1: 116, z1: 22, y: gy, h: 3.3, wall: 'glass', roof: 'glass', open: true, floors: 1, storey: 3.3 })
  LIGHTS.push({ x: 108, y: gy + 2.2, z: 14 })
  kitProp('crate', 102.2, gy, 8.2, 0.4, true)
  kitProp('barrel', 113.4, gy, 19.6, 0.8, true)
  for (const [px, pz] of [
    [103.4, 9],
    [103.4, 14],
    [103.4, 19],
    [112.6, 9.5],
    [112.6, 14.5],
    [112.6, 19.2],
  ] as Array<[number, number]>) {
    prop('planter', px, gy, pz, px)
    prop('flower', px + 0.35, gy, pz + 0.2, pz)
  }

  const tower = house('watchtower', 2, -110, 12, -100, 5.5, 'stone', 'stone', [{ side: 's', at: 7, gap: 2.2, open: true }], {}, true, 2, [], ['s'])
  const ty = tower.y
  deck(3.1, -108.8, 10.9, -101.1, ty + 4.2, 'stone')
  flight(7, -91.6, 'z', -1, 14, ty, 2, 4.2 / 14)
  wall(3.4, -108.6, 0.3, 5.2, ty + 4.2, ty + 5.3, 'stone')
  wall(10.6, -108.6, 0.3, 5.2, ty + 4.2, ty + 5.3, 'stone')
  wall(4.2, -101.3, 2.2, 0.3, ty + 4.2, ty + 5.3, 'stone')
  wall(9.8, -101.3, 2.2, 0.3, ty + 4.2, ty + 5.3, 'stone')
  box('stone', 7, ty + 6.4, -109.2, 1.4, 2.2, 1.4)
  LIGHTS.push({ x: 7, y: ty + 5.4, z: -105 })
  kitProp('crate', 5.2, ty + 4.2, -107.4, 0.4, true)
  kitProp('barrel', 8.8, ty + 4.2, -103.2, 0.2, true)
  prop('stool', 4.6, ty + 4.2, -104.6, 0.4)
  prop('candle', 6.4, ty + 4.2, -106.2)

  const wheel = KIT.wheel?.size ?? [0.4, 2.6, 2.6]
  place('wheel', 62.1, 1.35, 84, wheel[0], wheel[1], wheel[2], {}, 'none')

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
    const size = KIT.stall?.size ?? [w, 2.3, 1.6]
    const u = w / size[0]
    place('stall', x, y + (size[1] * u) / 2, z, size[0] * u, size[1] * u, size[2] * u, { ry: x > 0 ? Math.PI : 0 }, 'none')
    PROPS.push({ k: 'wood', x, y: y + (size[1] * u) / 2, z, sx: size[0] * u, sy: size[1] * u, sz: size[2] * u, draw: false })
  }
  stall(-4.8, 30)
  stall(6.6, 22)
  stall(6.2, 44, 2.1)
  kitProp('crate', -6.6, groundY(-6.6, 33.4), 33.4, 0.4, true)
  kitProp('barrel', 8.4, groundY(8.4, 24.2), 24.2, 0.6, true)
  kitProp('barrel', -7.2, groundY(-7.2, 46.2), 46.2, 1.2, true)
  kitProp('sack', 7.6, groundY(7.6, 42.4), 42.4, 0.4)
  const clutter: Array<[string, number, number, number]> = [
    ['barrel', 7.4, 36, 0],
    ['barrel', 7.8, 36.7, 0.6],
    ['crate', -6.4, 38, 0.4],
    ['crate', -6.8, 18, 1.2],
    ['barrel', -5.6, 46, 0.2],
  ]
  for (const [asset, cx, cz, ry] of clutter) {
    const cy = groundY(cx, cz)
    const size = KIT[asset]?.size ?? (asset === 'barrel' ? [0.7, 0.9, 0.7] : [0.9, 0.75, 0.9])
    place(asset, cx, cy + size[1] / 2, cz, size[0], size[1], size[2], { ry }, 'none')
  }
  sack(-5.2, groundY(-5.2, 30), 30.6, 0.4)
  sack(7.1, groundY(7.1, 22.8), 22.8, 1.2)
  bench(-4.6, groundY(-4.6, 21), 21, Math.PI / 2)
  bench(4.4, groundY(4.4, 18), 18, Math.PI / 2)
  bench(-4.2, groundY(-4.2, 40), 40, Math.PI / 2)
  const streetSide: Record<string, Door['side']> = { shop: 'e', bakery: 'e', inn: 'w', apothecary: 'w' }
  const streetSign: Record<string, string> = { shop: 'sign_shop', bakery: 'sign_bake', inn: 'sign_inn', apothecary: 'sign_apo' }
  for (const [id, side] of Object.entries(streetSide)) {
    const entrance = ENTRANCES.find((item) => item.building === id && item.side === side)
    const host = BUILDINGS.find((item) => item.id === id)
    if (id === 'inn') continue
    const signId = streetSign[id]
    const sign = sized(signId)
    if (!entrance || !sign || !host) continue
    const yaw = Math.atan2(entrance.nx, -entrance.nz)
    const reach = 0.12 + sign[2] / 2
    place(signId, entrance.x + entrance.nx * reach, host.y + 2.55, entrance.z + entrance.nz * reach, sign[0], sign[1], sign[2], { ry: yaw }, 'none')
  }
  const fascia = (x0: number, z0: number, x1: number, z1: number, y: number) => {
    const dx = x1 - x0
    const dz = z1 - z0
    const length = Math.hypot(dx, dz)
    const n = Math.max(1, Math.round(length))
    const yaw = Math.abs(dz) > Math.abs(dx) ? Math.PI / 2 : 0
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n
      place('plank', x0 + dx * t, y, z0 + dz * t, 1.02, 0.12, 0.08, { ry: yaw }, 'none')
    }
  }
  const shopHost = BUILDINGS.find((item) => item.id === 'shop')
  const bakeHost = BUILDINGS.find((item) => item.id === 'bakery')
  const innHost = BUILDINGS.find((item) => item.id === 'inn')
  const apoHost = BUILDINGS.find((item) => item.id === 'apothecary')
  if (shopHost) fascia(-5.78, 6.4, -5.78, 17.6, shopHost.y + 2.95)
  if (bakeHost) fascia(-5.78, 24.4, -5.78, 35.6, bakeHost.y + 2.95)
  if (innHost) fascia(7.78, 6.4, 7.78, 19.6, innHost.y + 2.95)
  if (apoHost) fascia(81.78, 4.4, 81.78, 17.6, apoHost.y + 2.95)
  const planterAt = (x: number, z: number) => prop('planter', x, groundY(x, z), z, 0.2)
  if (shopHost) {
    planterAt(-5.45, 8)
    planterAt(-5.45, 16)
  }
  if (bakeHost) {
    planterAt(-5.45, 26)
    planterAt(-5.45, 34)
  }
  if (innHost) {
    planterAt(7.45, 8)
    planterAt(7.45, 17)
  }
  if (apoHost) {
    planterAt(81.45, 7)
    planterAt(81.45, 15)
  }
  const goodsAt = (asset: string, x: number, z: number, lift: number, yaw = 0) => prop(asset, x, groundY(x, z) + lift, z, yaw)
  goodsAt('goods', -4.15, 30.7, 0)
  goodsAt('tray', -4.8, 29.55, 1.02, 0.2)
  goodsAt('bread', 6.15, 22.55, 1.02, 0.4)
  goodsAt('goods', 6.9, 43.4, 0)
  goodsAt('pebbles', -18.4, 6.3, 0)
  goodsAt('pebbles', -5.7, 18.3, 0)
  goodsAt('pebbles', 8.3, 5.8, 0)
  goodsAt('pebbles', 22.3, 20.2, 0)
  goodsAt('pebbles', 81.6, 4.2, 0)
  if (KIT.cart) {
    const cart = KIT.cart.size
    const cx = 9.6
    const cz = 31.5
    place('cart', cx, groundY(cx, cz) + cart[1] / 2, cz, cart[0], cart[1], cart[2], { ry: 1.2 }, 'none')
  }
  const shrub = (x: number, z: number, s = 0.65) => {
    const size = KIT.canopy?.size
    if (!size) return
    if (pathDist(x, z) < 2.8) return
    if (BUILDINGS.some((item) => x > item.x0 - 0.3 && x < item.x1 + 0.3 && z > item.z0 - 0.3 && z < item.z1 + 0.3)) return
    const y = groundY(x, z)
    place('canopy', x, y + size[1] * s * 0.42, z, size[0] * s, size[1] * s * 0.85, size[2] * s, { ry: rnd(x + z) * 6 }, 'none')
  }
  for (const [x, z] of [
    [-4.2, 8],
    [5.2, 40],
    [24, 8],
    [60, 20],
    [64, 28],
    [80, 22],
    [-82, 56],
    [-102, 76],
    [78, 66],
    [-20, 20],
  ] as Array<[number, number]>) shrub(x, z, 0.55 + rnd(x * 3 + z) * 0.35)
  const fy = groundY(-8, 21)
  box('stone', -8, fy + 0.35, 21, 2.2, 0.7, 2.2)
  box('water', -8, fy + 0.72, 21, 1.3, 0.12, 1.3)
  box('stone', -8, fy + 1.15, 21, 0.35, 0.9, 0.35)
}

function buildDressing() {
  const blocks: Array<[number, number, number, number, number]> = [
    [-22, -80, 28, 10, 6],
    [-78, -6, 12, 26, 6],
    [66, 1, 10, 12, 5],
    [-22, 64, 12, 7, 4.2],
    [24, 66, 11, 6, 3.6],
    [-18, -28, 16, 6, 6],
    [-12, -94, 10, 4, 9],
    [22, -94, 12, 4, 9],
  ]
  for (const [x, z, w, d, h] of blocks) rock(x, z, w, d, h)
  const bermY = groundY(0, 59)
  box('stone', 0, bermY + 0.85, 59, 34, 1.7, 2.4)
  solid(0, 59, 34, 2.4, bermY, bermY + 2.45)
  rock(75.5, 6.2, 3.2, 2.4, 1.9)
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
  const bushSize = KIT.canopy?.size
  if (bushSize) {
    let bushes = 0
    for (let i = 0; i < 180 && bushes < 48; i++) {
      const x = -112 + rnd(i + 91) * 210
      const z = -112 + rnd(i + 133) * 210
      if (Math.abs(x) < 16 && z > 4 && z < 48) continue
      if (avoid(x, z)) continue
      const s = 0.42 + rnd(i + 17) * 0.38
      const y = groundY(x, z)
      place('canopy', x, y + bushSize[1] * s * 0.42, z, bushSize[0] * s, bushSize[1] * s * 0.85, bushSize[2] * s, { ry: rnd(x + z) * 6 }, 'none')
      bushes++
    }
  }
  let reeds = 0
  for (let i = 0; i < RIVER.length && reeds < 28; i += 2) {
    for (const side of [-1, 1]) {
      const x = RIVER[i][0] + side * (5.6 + (i % 3) * 0.35)
      const z = RIVER[i][1] + side * 0.8
      if (Math.abs(x) > 112 || Math.abs(z) > 112) continue
      if (pathDist(x, z) < 2.2 || onBridge(x, z)) continue
      sprout('reed', x, z, 0.75 + (i % 4) * 0.12, i * 0.55)
      if (reeds % 3 === 0) sprout('flower', x + side * 0.45, z + 0.3, 0.7 + (i % 3) * 0.25, i)
      reeds++
    }
  }
  let tufts = 0
  for (let i = 0; i < 420 && tufts < 72; i++) {
    const x = -112 + rnd(i + 5) * 220
    const z = -112 + rnd(i + 23) * 220
    if (avoid(x, z)) continue
    if (Math.abs(x) < 9 && z > 2 && z < 52) continue
    sprout('grass', x, z, 0.65 + rnd(i + 2) * 0.7, rnd(i + 4) * 6)
    if (i % 4 === 0) sprout('flower', x + 0.22, z + 0.16, 0.55 + rnd(i + 8) * 0.7, i * 0.3)
    tufts++
  }
  const apo = BUILDINGS.find((item) => item.id === 'apothecary')
  if (apo) {
    prop('planter', apo.x0 - 0.7, groundY(apo.x0 - 0.7, 9.4), 9.4, 0.4)
    prop('planter', apo.x0 - 0.7, groundY(apo.x0 - 0.7, 12.6), 12.6, -0.3)
    prop('planter', apo.x1 + 0.75, groundY(apo.x1 + 0.75, 9.5), 9.5, 0.6)
    prop('planter', apo.x1 + 0.75, groundY(apo.x1 + 0.75, 12.5), 12.5, -0.4)
    for (let i = -2; i <= 2; i++) {
      place('plank', apo.x0 - 0.85, apo.y + 2.62, 11 + i * 0.42, 1.15, 0.05, 0.4, { rx: 0.22 }, 'none')
    }
    const bed: Array<[string, number, number, number]> = [
      ['leafwide', 97.55, 14.5, 2.15],
      ['leafwide', 98.45, 13.2, 1.9],
      ['leafwide', 97.45, 9.2, 2.05],
      ['bloom', 98.2, 15.2, 1.85],
      ['bloom', 97.85, 10.5, 1.75],
      ['bloom', 98.8, 8.75, 1.9],
      ['woody', 98.05, 12.4, 2.05],
      ['woody', 97.65, 11.2, 1.85],
      ['woody', 98.65, 14.15, 1.75],
    ]
    for (const [asset, x, z, scale] of bed) {
      if (Math.abs(z - 11) < 0.85 && x < 102) continue
      sprout(asset, x, z, scale, x * 0.2)
    }
  }
  let shrubs = 0
  for (let i = 0; i < 240 && shrubs < 36; i++) {
    const x = -110 + rnd(i + 61) * 216
    const z = -110 + rnd(i + 88) * 216
    if (avoid(x, z)) continue
    if (Math.abs(x) < 12 && z > 4 && z < 48) continue
    sprout('shrub', x, z, 0.7 + rnd(i + 9) * 0.55, rnd(i + 11) * 6)
    shrubs++
  }
  const ridge = KIT.mountain?.size
  if (ridge) {
    // Long axis stays tangential. Centers sit past the playable bound so a ridge cannot swallow the valley.
    const ranges: Array<[number, number, number, number, number]> = [
      [-78, -228, 0.04, 1.2, 3.8],
      [18, -214, -0.06, 1.35, 4.4],
      [118, -222, 0.1, 1.05, 3.2],
      [-24, -300, 0.02, 1.55, 3.5],
      [96, -308, -0.08, 1.25, 2.9],
      [236, -16, Math.PI / 2, 1.15, 3.4],
      [248, 78, Math.PI / 2 + 0.08, 1.05, 2.7],
      [-240, 12, Math.PI / 2, 1.2, 3.6],
      [-252, -74, Math.PI / 2 - 0.1, 1.0, 2.8],
      [-46, 236, Math.PI, 1.15, 3.1],
      [86, 248, Math.PI + 0.08, 1.1, 2.6],
    ]
    for (const [x, z, ry, wide, tall] of ranges) {
      const sy = ridge[1] * tall
      const foot = groundY(clamp(x, -110, 110), clamp(z, -110, 110))
      place('mountain', x, foot + sy * 0.12, z, ridge[0] * wide, sy, ridge[2] * (0.85 + wide * 0.35), { ry }, 'none')
    }
  }

  const mantleY = groundY(-28, 18)
  box('stone', -28, mantleY + 1.1, 18, 2.6, 2.2, 2.6)
  box('stone', -28, mantleY + 2.28, 18, 2.8, 0.16, 2.8)
  solid(-28, 18, 2.6, 2.6, mantleY, mantleY + 2.2, { climb: true })
  MANTLE_LEDGE.h = mantleY + 2.2

  const cartY = groundY(0, 54)
  const cart = KIT.cart?.size ?? [2, 1.5, 4]
  const cartScale = 1.15 / cart[1]
  // The wagon's length is its local depth. Turn it across the street so it stays clear of the north wall.
  place('cart', 0, cartY + (cart[1] * cartScale) / 2, 54, cart[0] * cartScale, cart[1] * cartScale, cart[2] * cartScale, { ry: Math.PI / 2 }, 'none')
  PROPS.push({ k: 'wood', x: 0, y: cartY + 0.62, z: 54, sx: 2.2, sy: 1.25, sz: 1.3, draw: false })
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
  { id: 'inn-stair', x: 10.12, z: 8.8 },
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

/** Splat weights for the terrain shader: paving, grass, dirt. Rock comes from slope. */
export function terrainWeights(x: number, z: number): [number, number, number] {
  const path = 1 - smooth(2.3, 4.6, pathDist(x, z))
  const river = 1 - smooth(5.1, 12.5, riverDist(x, z))
  const y = groundY(x, z)
  const farm = z > 72 && x < -28 ? 0.7 : 0
  let worn = 0
  for (const door of ENTRANCES) {
    const d = Math.hypot(x - door.x, z - door.z)
    if (d < 3.4) worn = Math.max(worn, 1 - smooth(0.6, 3.4, d))
  }
  const dirt = clamp(river * 0.9 + farm * 0.5 + (y < 1.15 ? 0.4 : 0) + worn * 0.8, 0, 1)
  const pave = path * (1 - river * 0.85)
  const grass = clamp((1 - pave) * (1 - dirt * 0.7), 0, 1)
  return [pave, grass, dirt]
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
  if (x < -10 && z < 16) return [62, 96, 58]
  if (z > 80 && x < -40) return [186, 156, 62]
  return [78, 108, 62]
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
    inn: view(9.8, 12.6, 0.85, -0.08),
    'inn-owner': view(15.2, 13.15, -Math.PI / 2, -0.03),
    'inn-east': view(16.2, 13, Math.PI / 2, -0.02),
    'inn-room': view(11.5, 13.6, 1.2, -0.08, terraced(11.5, 13.6) + 3.125),
    gallery: view(-59.4, 1, 0.4, -0.14, cloister.y + STOREY),
    cloister: view(-50.5, 0.5, 0.15, -0.04),
    court: view(-48, 3.2, Math.PI, -0.05),
    'cloister-south': view(-48, 22, Math.PI, -0.14),
    riverbank: view(40, -36, 0.55, -0.08),
    bridge: view(50, 16, Math.PI, -0.04),
    apothecary: view(88.2, 10.5, Math.PI, -0.32),
    'apo-study': view(88.2, 9.15, -2.7, -0.38, terraced(87, 8) + 3.125),
    'apo-front': view(74, 16, 0.9, -0.04),
    street: view(2.2, 19.5, -2.15, -0.02),
    greenhouse: view(108, 14, 0.2, -0.08),
    farm: view(-76, 60, -2.4, -0.05),
    mill: view(86.2, 74.2, 0.65, -0.06),
    'farm-room': view(-88.4, 66.2, -0.45, -0.08),
    church: view(-16, 24, Math.PI + 0.55, -0.02),
    barn: view(-74, 102, Math.PI, -0.08),
    shop: view(-8.4, 12.5, -1.13, -0.08),
    threshold: view(-12, 2.4, 0, -0.02),
    'shop-loft': view(-12, 13, 0.4, -0.02, terraced(-12, 13) + 3.125),
    'inn-loft': view(10.5, 12.0, 0.6, -0.04, terraced(10.5, 12) + 3.125),
    'inn-attic': view(10.6, 10.4, 0.4, -0.02, terraced(10.6, 10.4) + 6.25),
    nave: view(-26.4, -0.4, 0.28, -0.05),
    bakery: view(-10.6, 34.6, Math.PI, -0.1),
    workshop: view(93.2, -85.2, 2.75, -0.1),
    'north-door': view(15, -1.6, Math.PI, -0.04),
    'north-threshold': view(15, -2.2, Math.PI / 2, -0.06),
    'shop-balcony': view(-3.4, 12, -Math.PI / 2, -0.04, terraced(-12, 12) + 3.125),
    'shop-well': view(-14.2, 11.2, -2.4, -0.35, terraced(-12, 12) + 3.125),
    passage: view(7, -106, 0, 0.02),
    stair: view(16.5, 8.2, 0.7, 0.28, terraced(16.5, 8.2)),
    horizon: view(0, 42, Math.PI, -0.03),
  })
  PROBES.stone.y = cloister.y + 1.5
  PROBES.glass.y = green.y + 1.7
  PROBES.gallery.feet = cloister.y + STOREY
}

buildBridges()
buildVillage()
buildDressing()
finishViews()
bindTerrain(groundY)
bindWorld(BELLHOLLOW_SOLIDS, BELLHOLLOW_BOUND)

const LEAF_W = KIT.door_leaf?.size[0] ?? 1.12
const LEAF_H = KIT.door_leaf?.size[1] ?? 2.318
const LEAF_T = KIT.door_leaf?.size[2] ?? 0.12
const SWING = (95 * Math.PI) / 180

/** Closed leaves for every real door. Open arches and the shop balcony stay passages. */
export const DOOR_SPECS: DoorSpec[] = []

function buildDoorSpecs() {
  for (const entrance of ENTRANCES) {
    if (entrance.open) continue
    const building = BUILDINGS.find((item) => item.id === entrance.building)
    if (!building) continue
    const floor = entrance.floor ?? 0
    const alongX = Math.abs(entrance.nx) < 0.5
    const hy = building.y + floor * building.storey
    const hx = alongX ? entrance.x - entrance.gap / 2 + 0.04 : entrance.x - entrance.nx * (THICK / 2)
    const hz = alongX ? entrance.z - entrance.nz * (THICK / 2) : entrance.z - entrance.gap / 2 + 0.04
    const closed = alongX ? 0 : -Math.PI / 2
    let swing = alongX ? entrance.nz : -entrance.nx
    const centerBlocked = (yaw: number) => {
      const reach = LEAF_W * 0.55
      const x = hx + Math.cos(yaw) * reach
      const z = hz - Math.sin(yaw) * reach
      return shotBlocked(x, z, hy + 1)
    }
    if (centerBlocked(closed + swing * SWING) && !centerBlocked(closed - swing * SWING)) swing = -swing
    DOOR_SPECS.push({
      id: `${entrance.building}:${entrance.side}:${floor}:${entrance.at.toFixed(1)}`,
      building: entrance.building,
      floor,
      hx,
      hy,
      hz,
      closed,
      open: closed + swing * SWING,
      width: LEAF_W,
      height: LEAF_H,
      thick: LEAF_T,
    })
  }
  for (const leaf of INTERIOR_LEAVES) {
    DOOR_SPECS.push({
      id: leaf.id,
      building: 'inn',
      floor: leaf.floor,
      hx: leaf.hx,
      hy: leaf.hy,
      hz: leaf.hz,
      closed: 0,
      open: leaf.swing * SWING,
      width: LEAF_W,
      height: LEAF_H,
      thick: LEAF_T,
    })
  }
}

buildDoorSpecs()

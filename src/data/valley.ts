/**
 * Bellhollow Valley. One manifest for terrain, buildings, collision, loot, and the minimap.
 * The layout JSON named in the brief was not in the workspace; these coordinates follow the
 * labeled 240 m plan (north is −Z, X east) and the valley prompt. The painting is style only.
 */
import type { Collider, LootSpot } from './map'
import { bindTerrain, bindWorld } from './map'
import { KIT } from './kitManifest'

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
}

export const ENTRANCES: Entrance[] = []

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
export const INSTANCES: Instance[] = []
export const BELLHOLLOW_SOLIDS: Collider[] = []
export const LIGHTS: Array<[number, number, number]> = []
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
    solid(px, pz, w, d, top - 0.2, top, { stair: true })
  }
}

function glassPane(x: number, y: number, z: number, sx: number, sy: number, sz: number, visual = true) {
  if (visual) box('glass', x, y, z, sx, sy, sz)
  solid(x, z, Math.max(sx, 0.2), Math.max(sz, 0.2), y - sy / 2, y + sy / 2, { pass: true })
}

function frameAround(x: number, y: number, z: number, along: 'x' | 'z', width: number, height: number) {
  const t = 0.1
  const proud = 0.2
  const y0 = y - height / 2
  const y1 = y + height / 2
  if (along === 'x') {
    wall(x - width / 2, z, t, proud, y0, y1, 'timber', false)
    wall(x + width / 2, z, t, proud, y0, y1, 'timber', false)
    wall(x, z, width, proud, y1 - t, y1 + 0.02, 'timber', false)
    wall(x, z, width, proud, y0 - 0.02, y0 + t, 'timber', false)
  } else {
    wall(x, z - width / 2, proud, t, y0, y1, 'timber', false)
    wall(x, z + width / 2, proud, t, y0, y1, 'timber', false)
    wall(x, z, proud, width, y1 - t, y1 + 0.02, 'timber', false)
    wall(x, z, proud, width, y0 - 0.02, y0 + t, 'timber', false)
  }
}

const FACADE: Record<string, { wall: string; window: string; door: string }> = {
  plaster: { wall: 'wall_plaster', window: 'win_plaster', door: 'door_plaster' },
  stone: { wall: 'wall_stone', window: 'win_stone', door: 'door_stone' },
  timber: { wall: 'wall_timber', window: 'win_timber', door: 'door_timber' },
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
  outward: 1 | -1 = 1,
) {
  const thick = 0.52
  const spans = segments(a, b, doors, gap)
  const course = (c0: number, c1: number, y0: number, y1: number, kind = k) => {
    const mid = (c0 + c1) / 2
    const span = c1 - c0
    if (axis === 'z') wall(fixed, mid, thick, span, y0, y1, kind, false)
    else wall(mid, fixed, span, thick, y0, y1, kind, false)
  }
  for (const [c0, c1] of spans) {
    if (windows.length === 0) course(c0, c1, base, top)
    else {
      course(c0, c1, base, base + 1.05)
      course(c0, c1, base + 2.4, top)
      for (const [d0, d1] of segments(c0, c1, windows, 1.15)) course(d0, d1, base + 1.05, base + 2.4)
      for (const wx of windows) {
        if (wx <= c0 + 0.2 || wx >= c1 - 0.2) continue
        const y = base + 1.7
        if (axis === 'z') {
          glassPane(fixed, y, wx, thick + 0.08, 1.2, 0.95, false)
          frameAround(fixed, y, wx, 'z', 1.15, 1.4)
        } else {
          glassPane(wx, y, fixed, 0.95, 1.2, thick + 0.08, false)
          frameAround(wx, y, fixed, 'x', 1.15, 1.4)
        }
      }
    }
  }
  const set = FACADE[k] ?? FACADE.plaster
  const module = KIT[set.wall]?.size
  const yaw = facadeYaw(axis, outward)
  if (module) {
    const lay = (c0: number, c1: number) => {
      const span = c1 - c0
      if (span < 1.15) return
      const n = Math.max(1, Math.round(span / module[0]))
      const start = c0 + (span - n * module[0]) / 2
      for (let i = 0; i < n; i++) {
        const center = start + module[0] * (i + 0.5)
        if (doors.some((door) => Math.abs(door - center) < gap * 0.5 + 0.2)) continue
        const windowed = windows.some((wx) => Math.abs(wx - center) < module[0] * 0.48)
        const asset = windowed ? set.window : set.wall
        const size = KIT[asset]?.size ?? module
        const px = axis === 'z' ? fixed : center
        const pz = axis === 'z' ? center : fixed
        place(asset, px, base + size[1] / 2, pz, size[0], size[1], size[2], { ry: yaw }, 'none')
      }
    }
    for (const [c0, c1] of spans) lay(c0, c1)
    for (const door of doors) {
      if (openDoors.includes(door)) continue
      const size = KIT[set.door]?.size
      if (!size) continue
      const px = axis === 'z' ? fixed : door
      const pz = axis === 'z' ? door : fixed
      place(set.door, px, base + size[1] / 2, pz, size[0], size[1], size[2], { ry: yaw }, 'none')
    }
  }
  for (const door of doors) {
    const px = axis === 'z' ? fixed : door
    const pz = axis === 'z' ? door : fixed
    if (!openDoors.includes(door)) {
      if (axis === 'z') wall(fixed, door, thick, gap, base + 2.5, top, k, false)
      else wall(door, fixed, gap, thick, base + 2.5, top, k, false)
    }
    const rise = gap / 2
    PROPS.push({ k: 'arch', x: px, y: base + 2.35 - rise / 2, z: pz, sx: gap, sy: rise, sz: 0.42, draw: false })
  }
}

function house(id: string, x0: number, z0: number, x1: number, z1: number, h: number, wallK: string, roofK: string, doors: Door[], windows: Partial<Record<Door['side'], number[]>> = {}, open = false) {
  const y = terraced((x0 + x1) / 2, (z0 + z1) / 2)
  const b: Building = { id, x0, z0, x1, z1, y, h, wall: wallK, roof: roofK, open }
  BUILDINGS.push(b)
  const bySide = { n: [] as number[], s: [] as number[], e: [] as number[], w: [] as number[] }
  const openDoors = { n: [] as number[], s: [] as number[], e: [] as number[], w: [] as number[] }
  const outward = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] } as const
  const gap = Math.max(1.9, ...doors.map((door) => door.gap ?? 1.9))
  for (const door of doors) {
    bySide[door.side].push(door.at)
    if (door.open) openDoors[door.side].push(door.at)
    const [nx, nz] = outward[door.side]
    const x = door.side === 'e' ? x1 : door.side === 'w' ? x0 : door.at
    const z = door.side === 'n' ? z0 : door.side === 's' ? z1 : door.at
    ENTRANCES.push({
      building: id,
      side: door.side,
      at: door.at,
      x,
      z,
      gap,
      open: !!door.open,
      nx,
      nz,
    })
  }
  addFacade('x', z0, x0, x1, y, y + h, wallK, bySide.n, windows.n ?? [], openDoors.n, gap, -1)
  addFacade('x', z1, x0, x1, y, y + h, wallK, bySide.s, windows.s ?? [], openDoors.s, gap, 1)
  addFacade('z', x1, z0, z1, y, y + h, wallK, bySide.e, windows.e ?? [], openDoors.e, gap, 1)
  addFacade('z', x0, z0, z1, y, y + h, wallK, bySide.w, windows.w ?? [], openDoors.w, gap, -1)
  if (!open) {
    const midX = (x0 + x1) / 2
    const midZ = (z0 + z1) / 2
    solid(midX, midZ, x1 - x0 + 0.4, z1 - z0 + 0.4, y + h - 0.05, y + h + 0.15)
    layFloor(x0 + 0.8, z0 + 0.8, x1 - 0.8, z1 - 0.8, y)
    placeRoof(b)
  }
  return b
}

const ROOFS = ['roof_66', 'roof_68', 'roof_88', 'roof_810', 'roof_812', 'roof_814']

function placeRoof(b: Building) {
  const w = b.x1 - b.x0 + 0.4
  const d = b.z1 - b.z0 + 0.4
  const eaves = b.y + (KIT.wall_plaster?.size[1] ?? 3.12)
  let best: { id: string; ry: number; scale: number; score: number } | null = null
  for (const id of ROOFS) {
    const size = KIT[id]?.size
    if (!size) continue
    for (const ry of [0, Math.PI / 2]) {
      const rw = ry === 0 ? size[0] : size[2]
      const rd = ry === 0 ? size[2] : size[0]
      const scale = Math.max(w / rw, d / rd)
      if (scale > 1.7 || scale < 0.72) continue
      const overflow = Math.abs(rw * scale - w) + Math.abs(rd * scale - d)
      const score = overflow + Math.abs(scale - 1) * 1.5
      if (!best || score < best.score) best = { id, ry, scale, score }
    }
  }
  if (!best) return
  const size = KIT[best.id].size
  const y = eaves + (size[1] * best.scale) / 2 - 0.22
  place(
    best.id,
    (b.x0 + b.x1) / 2,
    y,
    (b.z0 + b.z1) / 2,
    size[0] * best.scale,
    size[1] * best.scale,
    size[2] * best.scale,
    { ry: best.ry },
    'none',
  )
}

function layFloor(x0: number, z0: number, x1: number, z1: number, y: number) {
  const size = KIT.floor?.size
  if (!size || x1 - x0 < 1 || z1 - z0 < 1) return
  for (let x = x0 + size[0] / 2; x < x1; x += size[0]) {
    for (let z = z0 + size[2] / 2; z < z1; z += size[2]) {
      place('floor', x, y + size[1] / 2 + 0.02, z, size[0], size[1], size[2], {}, 'none')
    }
  }
}

function chimney(b: Building, x: number, z: number) {
  const size = KIT.chimney?.size ?? [0.95, 3.1, 1]
  const eaves = b.y + (KIT.wall_plaster?.size[1] ?? 3.12)
  place('chimney', x, eaves + size[1] * 0.42, z, size[0], size[1], size[2], {}, 'none')
  PROPS.push({ k: 'stone', x, y: eaves + size[1] * 0.42, z, sx: size[0], sy: size[1], sz: size[2], draw: false })
}

function lamp(x: number, z: number, y: number) {
  const post = KIT.post?.size ?? [0.22, 3, 0.22]
  const lantern = KIT.lantern?.size ?? [0.28, 0.55, 0.28]
  place('post', x, y + post[1] / 2, z, post[0], post[1], post[2], {}, 'none')
  place('lantern', x, y + post[1] + lantern[1] / 2, z, lantern[0], lantern[1], lantern[2], {}, 'none')
  PROPS.push({ k: 'glow', x, y: y + post[1], z, sx: lantern[0], sy: lantern[1], sz: lantern[2], draw: false })
  LIGHTS.push([x, y + post[1] - 0.2, z])
}

function table(x: number, y: number, z: number, sx = 1.6, sz = 0.9) {
  const height = KIT.table?.size[1] ?? 0.78
  place('table', x, y + height / 2, z, sx, height, sz, {}, 'none')
  PROPS.push({ k: 'wood', x, y: y + height / 2, z, sx, sy: height, sz, draw: false })
}

function shelf(x: number, y: number, z: number, sx: number, sz: number, bottles = 4) {
  const height = KIT.shelf?.size[1] ?? 1.9
  place('shelf', x, y + height / 2, z, Math.max(sx, 0.4), height, Math.max(sz, 0.35), {}, 'none')
  PROPS.push({ k: 'timber', x, y: y + height / 2, z, sx, sy: height, sz, draw: false })
  for (let i = 0; i < bottles; i++) {
    const t = bottles === 1 ? 0.5 : i / (bottles - 1)
    const along = Math.max(sx, sz)
    const px = sx >= sz ? x - sx / 2 + 0.25 + t * (sx - 0.5) : x
    const pz = sz > sx ? z - sz / 2 + 0.25 + t * (sz - 0.5) : z
    if (along < 0.4) continue
    box('bottle', px, y + 1.95, pz, 0.16, 0.4, 0.16)
  }
}

function bed(x: number, y: number, z: number, sx = 1.3, sz = 2.1) {
  const height = KIT.bed?.size[1] ?? 0.7
  place('bed', x, y + height / 2, z, sx, height, sz, {}, 'none')
  PROPS.push({ k: 'wood', x, y: y + height / 2, z, sx, sy: height, sz, draw: false })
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
    shelf(89, y, 6.2, 2.4, 0.4, 5)
    table(89, y, 9.5, 1.5, 0.85)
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
  PROPS.push({ k: 'stone', x, y: y + h / 2, z, sx: w, sy: h, sz: d, draw: false })
  solid(x, z, w, d, y, y + h)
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
      { side: 'n', at: -12 },
    ],
    { n: [-14, -10], e: [8, 16], s: [-14, -10] },
  )
  const inn = house('inn', 8, 6, 22, 20, 5.6, 'plaster', 'clay', [
    { side: 'w', at: 13 },
    { side: 'e', at: 13 },
  ], { w: [8, 17], s: [12, 18], n: [12, 18] })
  const bakery = house('bakery', -18, 24, -6, 36, 4.4, 'plaster', 'clay', [
    { side: 'e', at: 30 },
    { side: 'w', at: 30 },
  ], { e: [26, 34], s: [-14, -10] })
  const church = house('church', -32, -6, -20, 10, 5.2, 'stone', 'slate', [
    { side: 's', at: -26 },
    { side: 'n', at: -26 },
  ], { s: [-30, -22], e: [0, 6] })
  const shaft = KIT.tower?.size
  const spire = KIT.roof_tower?.size
  if (shaft && spire) {
    const cy = terraced(-26, 2)
    place('tower', -29.2, cy + shaft[1] / 2, -3.2, shaft[0], shaft[1], shaft[2], {}, 'none')
    place('roof_tower', -29.2, cy + shaft[1] + spire[1] / 2 - 0.25, -3.2, spire[0], spire[1], spire[2], {}, 'none')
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
  ], { w: [7, 15], s: [86, 92] })
  const farm = house('farmhouse', -100, 58, -84, 74, 4.4, 'plaster', 'clay', [
    { side: 'e', at: 66 },
    { side: 'w', at: 66 },
  ], { e: [62, 70], s: [-96, -88] })
  const barn = house('barn', -82, 78, -66, 94, 5, 'timber', 'clay', [
    { side: 's', at: -74, gap: 2.8 },
    { side: 'n', at: -74, gap: 2.8 },
  ], { e: [82, 90] })
  const mill = house('mill', 80, 68, 96, 84, 5.6, 'timber', 'slate', [
    { side: 'w', at: 76 },
    { side: 's', at: 88 },
  ], { w: [72, 80], s: [84, 92] })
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

/** Splat weights for the terrain shader: paving, grass, dirt. Rock comes from slope. */
export function terrainWeights(x: number, z: number): [number, number, number] {
  const path = 1 - smooth(2.3, 4.6, pathDist(x, z))
  const river = 1 - smooth(5.1, 12.5, riverDist(x, z))
  const y = groundY(x, z)
  const farm = z > 72 && x < -28 ? 0.7 : 0
  const dirt = clamp(river * 0.9 + farm * 0.5 + (y < 1.15 ? 0.4 : 0), 0, 1)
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
    'north-door': view(15, -1.6, Math.PI, -0.04),
    'north-threshold': view(15, -2.2, Math.PI / 2, -0.06),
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

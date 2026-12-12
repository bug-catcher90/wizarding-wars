/**
 * Bellhollow Valley. One manifest for terrain, buildings, collision, loot, and the minimap.
 * Map authority: docs/bellhollow/VILLAGE-MAP.md (+ villageLayout.ts for exact footprints).
 * Building packs: docs/bellhollow/BUILDING-PIPELINE.md.
 * North is −Z, east is +X, playable square −120..+120.
 * Pilot lots: inn, Ollivanders, Pippin's — shop exteriors provisional until pack acceptance.
 */
import { Euler, Quaternion, Vector3 } from 'three'
import type { Collider, LootSpot } from './map'
import { bindTerrain, bindWorld, shotBlocked } from './map'
import { BAY as BAY_MESH } from './bayManifest'
import { DRESS } from './dressManifest'
import { INN_SHELL } from './innAssembly'
import { KIT } from './kitManifest'
import { OLLIVANDERS_SHELL, PIPPIN_SHELL } from './shopAssembly'
import type { DoorSpec } from '../game/doors'
import {
  VILLAGE_ALLEYS,
  VILLAGE_BOULDERS,
  VILLAGE_BRIDGES,
  VILLAGE_EDGE_SITES,
  VILLAGE_FORD,
  VILLAGE_FORESTS,
  VILLAGE_LAKE,
  VILLAGE_LANDMARKS,
  VILLAGE_LOTS,
  VILLAGE_RIDGES,
  VILLAGE_RIVER,
  VILLAGE_ROADS,
  VILLAGE_SQUARE,
  VILLAGE_WINDMILL,
} from './villageLayout'
import { valleyHeightAt } from './valleyHeight'

export {
  VILLAGE_LOTS,
  VILLAGE_ORIGIN,
  VILLAGE_LANDMARKS,
  VILLAGE_EDGE_SITES,
  VILLAGE_LAKE,
  VILLAGE_SQUARE,
  VILLAGE_WINDMILL,
  lotById,
  lotBySource,
} from './villageLayout'
export { valleyHeightAt, VALLEY_FLOOR_Y } from './valleyHeight'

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

/** Hogsmeade river arc. The three bridges and the ford sit on it. */
export const RIVER: Array<[number, number]> = VILLAGE_RIVER.map((point) => [...point] as [number, number])

export const FORD = { ...VILLAGE_FORD }

export const ROADS: Array<Array<[number, number]>> = VILLAGE_ROADS.map((road) => road.map((point) => [...point] as [number, number]))
export const ALLEYS: Array<Array<[number, number]>> = VILLAGE_ALLEYS.map((road) => road.map((point) => [...point] as [number, number]))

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

function nearestOnPolylines(x: number, z: number, lines: Array<Array<[number, number]>>) {
  let best = 999
  let px = x
  let pz = z
  for (const road of lines) {
    for (let i = 1; i < road.length; i++) {
      const ax = road[i - 1][0]
      const az = road[i - 1][1]
      const bx = road[i][0]
      const bz = road[i][1]
      const dx = bx - ax
      const dz = bz - az
      const len2 = dx * dx + dz * dz || 1
      const t = clamp(((x - ax) * dx + (z - az) * dz) / len2, 0, 1)
      const qx = ax + dx * t
      const qz = az + dz * t
      const d = Math.hypot(x - qx, z - qz)
      if (d < best) {
        best = d
        px = qx
        pz = qz
      }
    }
  }
  return { dist: best, x: px, z: pz }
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

export function pathDist(x: number, z: number) {
  return Math.min(nearestOnPolylines(x, z, ROADS).dist, nearestOnPolylines(x, z, ALLEYS).dist)
}

function alleyDist(x: number, z: number) {
  return nearestOnPolylines(x, z, ALLEYS).dist
}

function roadDist(x: number, z: number) {
  return nearestOnPolylines(x, z, ROADS).dist
}

function segNear(x: number, z: number, x0: number, z0: number, x1: number, z1: number, pad: number) {
  const dx = x1 - x0
  const dz = z1 - z0
  const len2 = dx * dx + dz * dz || 1
  const t = clamp(((x - x0) * dx + (z - z0) * dz) / len2, 0, 1)
  return Math.hypot(x - (x0 + dx * t), z - (z0 + dz * t)) < pad
}

function blendDisc(x: number, z: number, cx: number, cz: number, r: number, target: number, y: number, soft = 8) {
  const d = Math.hypot(x - cx, z - cz)
  if (d >= r) return y
  const t = smooth(Math.max(0, r - soft), r, d)
  return target * (1 - t) + y * t
}

function lotPad(lot: (typeof VILLAGE_LOTS)[number]) {
  const cx = (lot.x0 + lot.x1) / 2
  const cz = (lot.z0 + lot.z1) / 2
  const local = valleyHeightAt(cx, cz)
  // West High Street terrace shares the inn street grade so Pippin's / Ollivanders aren't sunken.
  if (lot.id === 'apothecary' || lot.id === 'ollivanders' || lot.id === 'cauldrons' || lot.id === 'west-cottage') {
    const street = valleyHeightAt(5.5, 13)
    return street * 0.88 + local * 0.12
  }
  // Hog's Head seats near river-shelf height (east-bank grade), not the west rim cliff.
  if (lot.id === 'hogs-head' || lot.id.startsWith('hogs-head-wing')) {
    const shelf = valleyHeightAt(-62, 16)
    return shelf * 0.92 + Math.min(local, shelf + 1.2) * 0.08
  }
  // Post / Quill climb with the east approach so door lintels clear the grade.
  if (lot.id === 'post' || lot.id === 'quill') {
    const approach = Math.max(valleyHeightAt(34, (lot.z0 + lot.z1) / 2), valleyHeightAt(22, (lot.z0 + lot.z1) / 2), local)
    return approach * 0.72 + local * 0.28
  }
  // Seat the plaza ring on the fountain terrace so shops aren't buried under a hill.
  const d = Math.hypot(cx - VILLAGE_SQUARE.x, cz - VILLAGE_SQUARE.z)
  const apron = VILLAGE_SQUARE.r + 16
  if (d < apron) {
    const plaza = valleyHeightAt(VILLAGE_SQUARE.x, VILLAGE_SQUARE.z)
    const w = 1 - smooth(VILLAGE_SQUARE.r + 1, apron, d)
    return plaza * w + local * (1 - w)
  }
  return local
}

function rectDistLot(x: number, z: number, lot: (typeof VILLAGE_LOTS)[number]) {
  const dx = x < lot.x0 ? lot.x0 - x : x > lot.x1 ? x - lot.x1 : 0
  const dz = z < lot.z0 ? lot.z0 - z : z > lot.z1 ? z - lot.z1 : 0
  return Math.hypot(dx, dz)
}

/** Road height at a centerline point: follow the valley, but meet nearby lot pads. */
function streetGrade(x: number, z: number) {
  let g = valleyHeightAt(x, z)
  let nearest = 10
  let pad = g
  for (const lot of VILLAGE_LOTS) {
    const d = rectDistLot(x, z, lot)
    if (d < nearest) {
      nearest = d
      pad = lotPad(lot)
    }
  }
  if (nearest < 10) {
    const w = 1 - smooth(1.2, 10, nearest)
    g = pad * w + g * (1 - w)
  }
  return g
}

/**
 * Procedural valley heightfield, then street shelves and lot pads for play.
 * Base relief comes from valleyHeight.ts (FBM + ridged massifs + river carve + terraces).
 */
/** Soft paved courtyard covering the Zonko ↔ Gladrags ↔ inn core. */
function villageCoreDist(x: number, z: number) {
  // Axis-aligned core of the main town, then distance outside that pad.
  const x0 = -9
  const x1 = 21
  const z0 = -23
  const z1 = 18
  const dx = x < x0 ? x0 - x : x > x1 ? x - x1 : 0
  const dz = z < z0 ? z0 - z : z > z1 ? z - z1 : 0
  return Math.hypot(dx, dz)
}

function terraced(x: number, z: number) {
  let y = valleyHeightAt(x, z)
  // Roads never grade through the river channel — crossings ride the bridge deck.
  const overWash = riverDist(x, z) < RIVER_HALF + 1.2
  const main = nearestOnPolylines(x, z, ROADS)
  if (!overWash && main.dist < 5.2) {
    const grade = streetGrade(main.x, main.z)
    const across = 1 - smooth(1.4, 5.2, main.dist)
    y = grade * across + y * (1 - across)
  }
  const alley = nearestOnPolylines(x, z, ALLEYS)
  if (!overWash && alley.dist < 2.6) {
    const grade = streetGrade(alley.x, alley.z)
    const across = 1 - smooth(0.7, 2.6, alley.dist)
    y = grade * across + y * (1 - across)
  }
  // High Street + Zonko/Gladrags courtyard — one shared paved shelf.
  {
    const hs = valleyHeightAt(5.5, 13)
    const core = 1 - smooth(0.5, 7, villageCoreDist(x, z))
    if (core > 0.01) y = hs * core + y * (1 - core)
  }
  // Plaza green + soft apron out to the ring of doors (wider than the cobble disc).
  const squarePad = valleyHeightAt(VILLAGE_SQUARE.x, VILLAGE_SQUARE.z)
  y = blendDisc(x, z, VILLAGE_SQUARE.x, VILLAGE_SQUARE.z, VILLAGE_SQUARE.r + 11, squarePad, y, 9)
  for (const lot of VILLAGE_LOTS) {
    const cx = (lot.x0 + lot.x1) / 2
    const cz = (lot.z0 + lot.z1) / 2
    const r = Math.max(lot.x1 - lot.x0, lot.z1 - lot.z0) * 0.55 + 1.8
    y = blendDisc(x, z, cx, cz, r, lotPad(lot), y, 2.4)
  }
  // Authored ridge pads still punch silhouette on the rim.
  for (const ridge of VILLAGE_RIDGES) {
    const rr = Math.max(ridge.w, ridge.d) * 0.65
    y = blendDisc(x, z, ridge.x, ridge.z, rr, y + ridge.h * 0.28, y, 10)
  }
  // Mantle grab pad — flatten approach and lip so the climb test stays fair on the rim.
  {
    const pad = valleyHeightAt(MANTLE_LEDGE.x - 2.4, MANTLE_LEDGE.z)
    y = blendDisc(x, z, MANTLE_LEDGE.x - 1.2, MANTLE_LEDGE.z, 5.5, pad, y, 3)
  }
  return y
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

/**
 * Rendered heightfield — river stays carved under bridges (no deck fill).
 * Gameplay walking uses groundY, which seats feet on bridge decks via solids + override.
 */
export function terrainSurfaceY(x: number, z: number) {
  let y = terraced(x, z)
  const d = riverDist(x, z)
  if (d < 14) {
    // Steeper bank cleavage into the channel, then a soft apron out to dry ground.
    const shelf = smooth(RIVER_HALF, RIVER_HALF + 2.2, d)
    const apron = smooth(RIVER_HALF + 2.2, 13, d)
    const bank = 0.05 + (y - 0.55) * shelf
    y = bank * (1 - apron) + y * apron
    if (d > RIVER_HALF && d < RIVER_HALF + 3.2) y -= (1 - smooth(RIVER_HALF, RIVER_HALF + 3.2, d)) * 0.45
  }
  const dl = lakeDist(x, z)
  if (dl < VILLAGE_LAKE.r + 6) {
    const lakeFloor = 0.05
    const wet = 1 - smooth(VILLAGE_LAKE.r - 1.2, VILLAGE_LAKE.r + 4.5, dl)
    y = lakeFloor * wet + y * (1 - wet)
  }
  // Slight road bed settle — splat paving is the only road surface (no raised slab layer).
  const road = roadDist(x, z)
  if (road < 4.8) y -= (1 - smooth(0.5, 4.8, road)) * 0.12
  const alley = alleyDist(x, z)
  if (alley < 2.8) y -= (1 - smooth(0.5, 2.8, alley)) * 0.08
  // Door / wall apron AFTER road carve — shell floors and lintels stay above grade.
  let nearestShell: { b: Building; dist: number } | null = null
  for (const b of BUILDINGS) {
    if (b.open) continue
    const dist = rectDist(x, z, b)
    if (dist >= 4.2) continue
    if (!nearestShell || dist < nearestShell.dist) nearestShell = { b, dist }
  }
  if (nearestShell) {
    const t = smooth(0.2, 4.2, nearestShell.dist)
    y = nearestShell.b.y * (1 - t) + y * t
  }
  let nearestDoor: { host: Building; dist: number } | null = null
  for (const door of ENTRANCES) {
    if ((door.floor ?? 0) > 0) continue
    const host = BUILDINGS.find((b) => b.id === door.building)
    if (!host) continue
    const dist = Math.hypot(x - door.x, z - door.z)
    if (dist >= 5.2) continue
    if (!nearestDoor || dist < nearestDoor.dist) nearestDoor = { host, dist }
  }
  if (nearestDoor) {
    const t = smooth(1.2, 5.2, nearestDoor.dist)
    y = nearestDoor.host.y * (1 - t) + y * t
  }
  for (const b of BUILDINGS) {
    if (b.open) continue
    if (x > b.x0 + 0.02 && x < b.x1 - 0.02 && z > b.z0 + 0.02 && z < b.z1 - 0.02) return b.y + 0.02
  }
  return y
}

export function groundY(x: number, z: number) {
  const bridge = BRIDGES.find((b) => Math.abs(x - b.x) <= b.w / 2 && Math.abs(z - b.z) <= b.d / 2)
  if (bridge) return bridge.y
  return terrainSurfaceY(x, z)
}

export function lakeDist(x: number, z: number) {
  return Math.hypot(x - VILLAGE_LAKE.x, z - VILLAGE_LAKE.z)
}

export function inWater(x: number, z: number) {
  if (onBridge(x, z)) return false
  if (lakeDist(x, z) < VILLAGE_LAKE.r - 0.4) return true
  return riverDist(x, z) < RIVER_HALF + 0.05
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
  const set = FACADE[facade === 'mesh' ? k : (facade ?? k)] ?? FACADE.plaster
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
  // Drawn bay_* shells own plaster/frames/roof. Collision stays here; meshed lots use visual wall thickness.
  const dress = facade !== 'inn' && facade !== 'mesh'
  const thick = facade === 'inn' || facade === 'mesh' ? THICK : COLLIDE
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
  // Always draw stair treads/rails when the PLAN has a well — a 2-storey shell with
  // invisible stairs fails vernacular consistency (see docs/bellhollow/VERNACULAR.md).
  // Kit wall modules stay suppressed via facade 'mesh'; stairs are not kit walls.
  const showMesh = true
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

function paintFloor(x0: number, z0: number, x1: number, z1: number, top: number, holes: Hole[]) {
  for (const rect of clippedRects(x0, z0, x1, z1, holes)) {
    PROPS.push({
      k: 'plaster',
      x: (rect.x0 + rect.x1) / 2,
      y: top - 0.05,
      z: (rect.z0 + rect.z1) / 2,
      sx: rect.x1 - rect.x0,
      sy: 0.08,
      sz: rect.z1 - rect.z0,
      draw: true,
    })
  }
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

/**
 * Twisted combat shell — lot AABB is the local footprint, rotated by `yaw` around its centre.
 * `door.at` is metres from the face centre along the wall (0 = mid-door).
 */
function angledShell(
  id: string,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  wallK: string,
  roofK: string,
  doors: Door[],
  floors: number,
  yaw: number,
  padY?: number,
) {
  const cx = (x0 + x1) / 2
  const cz = (z0 + z1) / 2
  const hw = (x1 - x0) / 2
  const hd = (z1 - z0) / 2
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  const world = (lx: number, lz: number) => ({ x: cx + c * lx - s * lz, z: cz + s * lx + c * lz })
  const corners = [world(-hw, -hd), world(hw, -hd), world(hw, hd), world(-hw, hd)]
  const bx0 = Math.min(...corners.map((p) => p.x)) - 0.15
  const bx1 = Math.max(...corners.map((p) => p.x)) + 0.15
  const bz0 = Math.min(...corners.map((p) => p.z)) - 0.15
  const bz1 = Math.max(...corners.map((p) => p.z)) + 0.15
  const y = padY ?? terraced(cx, cz)
  const wallH = floors * STOREY
  const b: Building = {
    id,
    x0: bx0,
    z0: bz0,
    x1: bx1,
    z1: bz1,
    y,
    h: wallH,
    wall: wallK,
    roof: roofK,
    open: false,
    floors,
    storey: STOREY,
  }
  BUILDINGS.push(b)

  const mat = wallK === 'stone' ? 'stone' : wallK === 'timber' ? 'timber' : 'plaster'
  const faces: Array<{ side: Door['side']; lx0: number; lz0: number; lx1: number; lz1: number; nx: number; nz: number }> = [
    { side: 'n', lx0: -hw, lz0: -hd, lx1: hw, lz1: -hd, nx: s, nz: -c },
    { side: 's', lx0: -hw, lz0: hd, lx1: hw, lz1: hd, nx: -s, nz: c },
    { side: 'e', lx0: hw, lz0: -hd, lx1: hw, lz1: hd, nx: c, nz: s },
    { side: 'w', lx0: -hw, lz0: -hd, lx1: -hw, lz1: hd, nx: -c, nz: -s },
  ]

  const laySegment = (ax: number, az: number, bx: number, bz: number) => {
    const len = Math.hypot(bx - ax, bz - az)
    if (len < 0.35) return
    const mx = (ax + bx) / 2
    const mz = (az + bz) / 2
    const ry = Math.atan2(bx - ax, bz - az)
    for (let fl = 0; fl < floors; fl++) {
      box(mat, mx, y + fl * STOREY + STOREY / 2, mz, THICK * 1.15, STOREY, len, { ry })
    }
    const n = Math.max(2, Math.ceil(len / 1.1))
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n
      solid(ax + (bx - ax) * t, az + (bz - az) * t, 0.95, 0.95, y, y + wallH)
    }
  }

  for (const face of faces) {
    const a = world(face.lx0, face.lz0)
    const bpt = world(face.lx1, face.lz1)
    const len = Math.hypot(bpt.x - a.x, bpt.z - a.z)
    const fx = (bpt.x - a.x) / len
    const fz = (bpt.z - a.z) / len
    const mid = world((face.lx0 + face.lx1) / 2, (face.lz0 + face.lz1) / 2)
    const door = doors.find((d) => d.side === face.side)
    if (!door) {
      laySegment(a.x, a.z, bpt.x, bpt.z)
      continue
    }
    const gap = door.gap ?? DOOR_CLEAR
    const along = door.at
    const doorX = mid.x + fx * along
    const doorZ = mid.z + fz * along
    const half = gap / 2
    // Split the wall around the door gap.
    const g0x = doorX - fx * half
    const g0z = doorZ - fz * half
    const g1x = doorX + fx * half
    const g1z = doorZ + fz * half
    laySegment(a.x, a.z, g0x, g0z)
    laySegment(g1x, g1z, bpt.x, bpt.z)
    // Lintel above the door on every floor except a clear ground opening.
    box(mat, doorX, y + STOREY * 0.85, doorZ, THICK * 1.15, STOREY * 0.35, gap + 0.2, { ry: Math.atan2(fx, fz) })
    for (let fl = 1; fl < floors; fl++) {
      box(mat, doorX, y + fl * STOREY + STOREY / 2, doorZ, THICK * 1.15, STOREY, gap + 0.15, { ry: Math.atan2(fx, fz) })
      solid(doorX, doorZ, 0.9, 0.9, y + fl * STOREY, y + wallH)
    }
    ENTRANCES.push({
      building: id,
      side: face.side,
      at: along,
      x: doorX,
      z: doorZ,
      gap,
      open: !!door.open,
      nx: face.nx,
      nz: face.nz,
      floor: door.floor ?? 0,
    })
  }

  // Floor pads on every storey + pitched box roof aligned to the twist.
  const floorW = Math.max(1.5, (x1 - x0) * 0.7)
  const floorD = Math.max(1.5, (z1 - z0) * 0.7)
  for (let fl = 0; fl < floors; fl++) {
    const fy = y + fl * STOREY + 0.12
    layFloor(cx - floorW / 2, cz - floorD / 2, cx + floorW / 2, cz + floorD / 2, fy, [])
    solid(cx, cz, floorW, floorD, fy - 0.12, fy, { climb: true, inset: 0.02 })
  }
  const roofMat = roofK === 'slate' ? 'slate' : roofK === 'stone' ? 'stone' : 'clay'
  const roofY = y + wallH + 0.35
  box(roofMat, cx, roofY, cz, (x1 - x0) * 1.08, 0.55, (z1 - z0) * 1.08, { ry: yaw })
  solid(cx, cz, (x1 - x0) * 0.85, (z1 - z0) * 0.85, y + wallH - 0.15, y + wallH + 0.2)
  buryFootprint(b)
  return b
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
  padY?: number,
) {
  const y = padY ?? terraced((x0 + x1) / 2, (z0 + z1) / 2)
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
    const finish = wallK === 'stone' ? 'stone' : wallK === 'timber' ? 'timber' : 'oak'
    // Inn keeps facade 'inn' (breach + thickness). Shops use 'mesh' so inn-only openings do not leak.
    const facade = id === 'inn' ? 'inn' : id === 'ollivanders' || id === 'apothecary' ? 'mesh' : wallK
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
  const meshed = id === 'inn' || id === 'ollivanders' || id === 'apothecary'
  if (!meshed) placeCorners(b, wallK, blocks, openUpper)
  if (!open) {
    // The inn well is the north-west corner. A second dogleg in that shaft reaches the attic.
    // The taproom well runs to the south wall on both upper floors. The doglegs stay in the north-west shaft.
    const innWell: Hole = { cx: 13.3, cz: 16.2, hw: 1.7, hd: 3.8 }
    // Ollivanders mezzanine well over customer/counter (concept 07) — east of x≈−3.55.
    const ollivandersGallery: Hole = { cx: -1.95, cz: 12.2, hw: 1.55, hd: 1.65 }
    const holes: Hole[] =
      id === 'inn'
        ? [
            dogleg(wellAgainst({ x0, z0, x1, z1 }, 'w', 'n'), y, id, { mouthRail: false }),
            dogleg(wellAgainst({ x0, z0, x1, z1 }, 'w', 'n'), y + STOREY, id),
            { cx: 9.9, cz: 10.9, hw: 1.6, hd: 0.45 },
            innWell,
          ]
        : id === 'ollivanders'
          ? [...stairs.map((stair) => dogleg(stair, y, id)), ollivandersGallery]
          : stairs.map((stair) => dogleg(stair, y, id))
    // Floor tiles + climb solids on every storey. Meshed shells also draw wood boards;
    // kit tiles stay so stairs/loft match collision (VERNACULAR consistency).
    layFloor(x0, z0, x1, z1, y + 0.02, [], 0.28)
    floorSolids(x0, z0, x1, z1, y + 0.02, [])
    for (let level = 1; level < floors; level++) {
      const top = y + level * STOREY
      layFloor(x0, z0, x1, z1, top, holes)
      floorSolids(x0, z0, x1, z1, top, holes)
    }
    if (meshed) {
      const wallTop = y + floors * STOREY
      const w = Math.round(x1 - x0)
      const d = Math.round(z1 - z0)
      solid((x0 + x1) / 2, (z0 + z1) / 2, w - THICK * 2, d - THICK * 2, wallTop - 0.18, wallTop + 0.04)
      paintFloor(x0, z0, x1, z1, wallTop, [])
    } else placeRoof(b)
    buryFootprint(b)
  }
  return b
}

/**
 * Rocky undercroft for shells on irregular grade — stone piers + low skirt that meet
 * local terrain, not a brown dirt box. Uses valleyHeightAt so supports sit on raw ground.
 */
function buryFootprint(b: Building) {
  const cx = (b.x0 + b.x1) / 2
  const cz = (b.z0 + b.z1) / 2
  const w = b.x1 - b.x0
  const d = b.z1 - b.z0
  const stone = (x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
    if (sy < 0.12) return
    PROPS.push({ k: 'stone', x, y, z, sx, sy, sz, draw: true })
  }
  const grade = (x: number, z: number) => valleyHeightAt(x, z)
  // Perimeter piers where the floor sits above local ground.
  const ring: Array<[number, number]> = [
    [b.x0 + 0.6, b.z0 + 0.6],
    [cx, b.z0 + 0.45],
    [b.x1 - 0.6, b.z0 + 0.6],
    [b.x1 - 0.45, cz],
    [b.x1 - 0.6, b.z1 - 0.6],
    [cx, b.z1 - 0.45],
    [b.x0 + 0.6, b.z1 - 0.6],
    [b.x0 + 0.45, cz],
  ]
  let lowest = b.y
  for (const [px, pz] of ring) {
    const gy = grade(px, pz)
    lowest = Math.min(lowest, gy)
    const rise = b.y - gy
    if (rise < 0.2) continue
    const h = rise + 0.15
    const s = 0.7 + (Math.abs(Math.round(px * 3 + pz)) % 3) * 0.12
    stone(px, gy + h / 2 - 0.05, pz, s, h, s * 0.9)
    // Nested toe rock so the pier blends into the slope.
    if (rise > 0.7) {
      const toe = Math.min(0.55, rise * 0.35)
      stone(px + (px < cx ? -0.35 : 0.35), gy + toe / 2, pz + (pz < cz ? -0.2 : 0.2), s * 1.15, toe, s * 1.05)
    }
  }
  // Low continuous skirt from the lowest grade up under the pad (closes white floor edge).
  const skirtH = Math.max(0.45, b.y - lowest + 0.2)
  const skirtY = b.y - skirtH / 2
  const t = 0.55
  stone(cx, skirtY, b.z0 - t * 0.35, w + t, skirtH, t)
  stone(cx, skirtY, b.z1 + t * 0.35, w + t, skirtH, t)
  stone(b.x0 - t * 0.35, skirtY, cz, t, skirtH, d + t * 0.2)
  stone(b.x1 + t * 0.35, skirtY, cz, t, skirtH, d + t * 0.2)
  // Thin under-slab so the floor never reads as a floating white plate.
  stone(cx, b.y - 0.2, cz, Math.max(1.2, w - 0.8), 0.45, Math.max(1.2, d - 0.8))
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

/** Place authored `bay_wand_shelf` units along a wall run (concept 03 wand boxes). */
function wandShelfRun(y: number, along: 'x' | 'z', cx: number, cz: number, run: number, yaw: number) {
  const unit = sized('bay_wand_shelf')
  const span = unit?.[0] ?? 1.15
  const n = Math.max(1, Math.floor(run / (span * 0.98)))
  const used = n * span
  const start = -used / 2 + span / 2
  for (let i = 0; i < n; i++) {
    const o = start + i * span
    const x = along === 'x' ? cx + o : cx
    const z = along === 'z' ? cz + o : cz
    prop('bay_wand_shelf', x, y, z, yaw, true)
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
  // Soft cover — no collision so players can walk / crouch through the foliage.
  place(asset, x, gy + (size[1] * scale) / 2, z, size[0] * scale, size[1] * scale, size[2] * scale, { ry: yaw }, 'none')
}

/**
 * Tall soft bush (canopy) — high enough to hide a crouching body (~1.2 m) and
 * camouflage a walking one. Always collision-none so the thickets stay walkable.
 */
function softBush(x: number, z: number, scale = 1.7, yaw = 0) {
  const size = KIT.canopy?.size
  if (!size) return
  const gy = groundY(x, z)
  const h = size[1] * scale
  place('canopy', x, gy + h * 0.42, z, size[0] * scale, h, size[2] * scale, { ry: yaw }, 'none')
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

function cutRuns(a0: number, a1: number, gaps: Array<[number, number]>) {
  const spans: Array<[number, number]> = []
  let cursor = Math.min(a0, a1)
  const end = Math.max(a0, a1)
  const ordered = gaps
    .map(([g0, g1]) => [Math.min(g0, g1), Math.max(g0, g1)] as [number, number])
    .filter(([g0, g1]) => g1 > cursor && g0 < end)
    .sort((left, right) => left[0] - right[0])
  for (const [g0, g1] of ordered) {
    const left = Math.max(cursor, Math.min(g0, end))
    if (left - cursor > 0.08) spans.push([cursor, left])
    cursor = Math.max(cursor, Math.min(g1, end))
  }
  if (end - cursor > 0.08) spans.push([cursor, end])
  return spans
}

/** Untextured partition. Gaps are doorways: open to 2.15 m, solid above. */
function grayWall(
  axis: 'x' | 'z',
  fixed: number,
  a0: number,
  a1: number,
  base: number,
  top: number,
  gaps: Array<[number, number]> = [],
  collide = true,
) {
  const thick = 0.22
  const head = base + 2.15
  const put = (mid: number, len: number, y0: number, y1: number) => {
    if (y1 - y0 < 0.08 || len < 0.08) return
    const y = (y0 + y1) / 2
    const sy = y1 - y0
    if (axis === 'x') PROPS.push({ k: 'plaster', x: mid, y, z: fixed, sx: len, sy, sz: thick, draw: true })
    else PROPS.push({ k: 'plaster', x: fixed, y, z: mid, sx: thick, sy, sz: len, draw: true })
    if (!collide) return
    if (axis === 'x') solid(mid, fixed, len, thick, y0, y1)
    else solid(fixed, mid, thick, len, y0, y1)
  }
  for (const [s0, s1] of cutRuns(a0, a1, gaps)) put((s0 + s1) / 2, s1 - s0, base, top)
  if (top <= head) return
  for (const [g0, g1] of gaps) {
    const lo = Math.max(Math.min(a0, a1), Math.min(g0, g1))
    const hi = Math.min(Math.max(a0, a1), Math.max(g0, g1))
    if (hi - lo < 0.2) continue
    put((lo + hi) / 2, hi - lo, head, top)
  }
}

function shellStorey(
  axis: 'x' | 'z',
  fixed: number,
  a0: number,
  a1: number,
  base: number,
  storey: number,
  floors: number,
  doors: number[],
  windows: number[],
) {
  for (let floor = 0; floor < floors; floor++) {
    const bottom = base + floor * storey
    const top = bottom + storey
    const doorGaps = floor === 0 ? doors.map((at) => [at - 0.72, at + 0.72] as [number, number]) : []
    const winGaps = windows.map((at) => [at - 0.62, at + 0.62] as [number, number])
    grayWall(axis, fixed, a0, a1, bottom, top, [...doorGaps, ...winGaps], false)
    for (const at of windows) grayWall(axis, fixed, at - 0.62, at + 0.62, bottom, bottom + 0.95, [], false)
  }
}

function wellRail(floorY: number, x0: number, z0: number, x1: number, z1: number) {
  const top = floorY + 0.9
  const t = 0.08
  const y = (floorY + top) / 2
  const sy = top - floorY
  const mark = (x: number, z: number, w: number, d: number) => {
    PROPS.push({ k: 'timber', x, y, z, sx: w, sy, sz: d, draw: true })
    solid(x, z, w, d, floorY + 0.02, top)
  }
  mark((x0 + x1) / 2, z0, x1 - x0, t)
  mark(x0, (z0 + z1) / 2, t, z1 - z0)
  mark(x1, (z0 + z1) / 2, t, z1 - z0)
}

/**
 * Plan B as a gray box with concept-art placeholders.
 * Ground: taproom + service. Gallery / attic rooms around the south well.
 * Keep-outs: combat lane z≈13, staff aisle north of the bar, stair apron.
 * Drawn shells: bay_inn, bay_ollivanders, bay_pippin (collision stays on solids).
 */
function furnishInn(b: Building, y: number, up: number) {
  const gallery = up
  const attic = y + 2 * b.storey
  const ceil = y + b.floors * b.storey
  const west = b.x0 + THICK
  const east = b.x1 - THICK
  const north = b.z0 + THICK
  const south = b.z1 - THICK

  shellStorey('z', b.x0 + THICK / 2, b.z0, b.z1, y, b.storey, b.floors, [13], [8, 17])
  shellStorey('z', b.x1 - THICK / 2, b.z0, b.z1, y, b.storey, b.floors, [17.6], [])
  shellStorey('x', b.z0 + THICK / 2, b.x0, b.x1, y, b.storey, b.floors, [], [12, 18])
  shellStorey('x', b.z1 - THICK / 2, b.x0, b.x1, y, b.storey, b.floors, [], [12, 18])

  // Ground. The stair shaft owns the north-west. Service is east of it.
  grayWall('x', 9.35, 11.45, 15.15, y, gallery, [[12.55, 13.75]])
  leafDoor('inn:service:0', 0, 12.55, 13.75, 9.35, y, gallery, 1, false)
  grayWall('z', 15.15, north, 10.35, y, gallery, [[7.5, 8.7]])
  grayWall('x', 10.35, 15.15, east, y, gallery)
  grayWall('z', 15.15, 10.35, 15.55, y, gallery, [[12.15, 14.25]])
  grayWall('x', 15.55, 15.15, east, y, gallery, [[17.7, 18.9]])

  // Joined bar — long counter + west return + backbar dressing (frozen aisle north of it).
  prop('bay_longbar', 11.45, y, 10.973, 0, false)
  prop('bay_return', 9.1, y, 11.74, 0, false)
  // Collision footprint matches the graybox bar probe at (13.2, 10.85); aisle at z≈10.05 stays clear.
  solid(13.2, 10.85, 3.2, 0.8, y, y + 1.04)
  prop('bay_backbar', 10.72, y, 9.36, 0, false)
  stock(10.72, y + 1.15, 9.55, 5, 'x', 3.6)
  stock(10.72, y + 1.85, 9.55, 4, 'x', 3.4)
  kitProp('barrel', 11.3, y, 10.84, -Math.PI / 2, false)
  kitProp('barrel', 12.17, y, 10.84, -Math.PI / 2, false)
  prop('bay_chair', 10.15, y, 11.74, 0.2, false)
  prop('bay_chair', 11.65, y, 11.76, 0.2, false)
  prop('bay_chair', 12.95, y, 11.72, 0.2, false)
  prop('bay_board', 11.1, y + 1.05, 10.97, 0.1, false)
  prop('bay_pitcher', 12.4, y + 1.05, 10.9, 0.4, false)
  prop('bay_ledger', 10.4, y + 1.05, 10.95, 0.2, false)

  // Hearth breast on the east wall (blocks chest shot at 21.1,13; mouth at 18.5 stays open).
  PROPS.push({ k: 'stone', x: 21.15, y: y + 0.72, z: 13.1, sx: 0.7, sy: 1.44, sz: 1.6, draw: true })
  solid(21.15, 13.1, 0.7, 1.6, y, y + 1.44)
  prop('bay_hearthflame', 21.0, y + 0.55, 13.1, 0, false)
  prop('bay_settle', 15.15, y, 18.57, Math.PI, true)
  prop('bay_settle', 8.66, y, 15.15, Math.PI / 2, true)
  prop('bay_settle', 21.34, y, 16.85, -Math.PI / 2, true)

  // Taproom tables — south of the fight lane (z 12.55–13.45 keep-out).
  prop('bay_suppers', 11.05, y, 15.2, 0, true)
  prop('bay_chair', 11.05, y, 14.34, Math.PI, false)
  prop('bay_chair', 11.9, y, 15.2, -Math.PI / 2, false)
  prop('bay_chair', 11.05, y, 16.06, 0, false)
  table(16.3, y, 15.55, 2.4, 0.72)
  prop('bay_bench', 16.3, y, 16.15, 0, false)
  prop('bay_chair', 14.65, y, 15.55, Math.PI / 2, false)
  prop('bay_chair', 17.95, y, 15.55, -Math.PI / 2, false)
  table(9.8, y, 17.85, 2.4, 0.72)
  prop('bay_chair', 11.45, y, 17.85, -Math.PI / 2, false)
  prop('bay_suppers', 18.7, y, 18.0, 0, true)
  prop('bay_chair', 18.7, y, 17.2, Math.PI, false)
  prop('bay_chair', 17.95, y, 18.0, Math.PI / 2, false)
  prop('bay_cupboard', 9.4, y, 19.35, Math.PI, true)
  prop('bay_curtain', 8.56, y + 1.0, 8.0, Math.PI / 2, false)
  prop('bay_curtain', 8.56, y + 1.0, 17.0, Math.PI / 2, false)
  prop('bay_curtain', 12.0, y + 1.0, 19.43, Math.PI, false)
  prop('bay_curtain', 18.0, y + 1.0, 19.43, Math.PI, false)

  // Service / kitchen north of the hatch wall.
  prop('bay_cookfire', 10.05, y, 6.83, 0, true)
  prop('bay_logs', 8.9, y, 6.85, 0.4, false)
  table(12.0, y, 7.4, 1.35, 0.62)
  prop('bay_flour', 8.85, y, 7.7, 0.3, false)
  shelf(8.62, y, 7.5, 0.4, 1.4, 4)
  prop('bay_larder', 14.55, y, 7.1, 0, true)
  prop('bay_tub', 15.85, y, 6.9, 0.4, false)
  kitProp('barrel', 16.05, y, 7.3, 0.5, true)
  prop('bay_curtain', 12.0, y + 1.0, 6.57, 0, false)

  // Gallery rooms. The well's east and west edges are rails, so the rooms look down.
  grayWall('x', 12.35, west, 11.55, gallery, attic, [[9.2, 10.4]])
  grayWall('x', 16.15, west, 11.55, gallery, attic, [[9.2, 10.4]])
  grayWall('z', 15.15, north, 12.3, gallery, attic, [[7.7, 8.9], [10.9, 12.1]])
  grayWall('x', 10.25, 15.15, east, gallery, attic)
  grayWall('x', 15.55, 15.15, east, gallery, attic, [[17.7, 18.9]])
  wellRail(gallery, 11.6, 12.4, 15.0, south)
  prop('bay_settle', 8.66, gallery, 8.6, Math.PI / 2, true)
  prop('bay_bench', 10.15, gallery, 6.72, 0, false)
  prop('bay_bench', 15.9, gallery, 6.72, 0, false)
  kitProp('crate', 12.9, gallery, 8.4, 0.15, true)
  prop('bay_cupboard', 8.65, gallery, 10.4, Math.PI / 2, true)
  prop('bay_dropleaf', 12.6, gallery, 10.6, Math.PI / 2, true)
  prop('bay_chair', 11.85, gallery, 10.6, -Math.PI / 2, false)
  bed(9.4, gallery, 18.15)
  bed(10.6, gallery, 18.15)
  prop('bay_dropleaf', 12.55, gallery, 18.3, 0.2, false)
  bed(20.15, gallery, 18.05)
  prop('bay_quilt', 20.15, gallery + 0.55, 18.05, 0.2, false)
  bed(18.5, gallery, 16.7)
  kitProp('crate', 9.2, gallery, 16.3, 0.15, true)

  // Attic rooms, stacked on the gallery. The landing fills everything north of the well.
  grayWall('x', 12.25, west, 11.55, attic, ceil, [[9.2, 10.4]])
  grayWall('x', 16.15, west, 11.55, attic, ceil, [[9.2, 10.4]])
  grayWall('z', 15.15, north, 12.2, attic, ceil, [[8.6, 9.8], [11.0, 12.2]])
  grayWall('x', 10.3, 15.15, east, attic, ceil)
  grayWall('x', 15.35, 15.15, east, attic, ceil, [[17.7, 18.9]])
  wellRail(attic, 11.6, 12.4, 15.0, south)
  // Shut door on the north wall of the north room. The shell is behind it.
  PROPS.push({ k: 'timber', x: 18.4, y: attic + 1.15, z: north + 0.16, sx: 1.2, sy: 2.2, sz: 0.08, draw: true })
  solid(18.4, north + 0.16, 1.2, 0.12, attic, ceil)
  kitProp('crate', 10.5, attic, 17.5, 0.3, true)
  kitProp('sack', 12.2, attic, 18.2, 0.5, false)
  shelf(20.8, attic, 17.0, 0.4, 1.6, 3)

  // Warm tungsten pools + cool breach moon (frozen).
  glow(12.4, y + 2.55, 11.55, { color: '#ffc48a', intensity: 5.5, distance: 9 })
  glow(16.6, y + 2.55, 16.4, { color: '#ffc48a', intensity: 5, distance: 8 })
  glow(15.15, y + 0.9, 19.05, { color: '#ff7a28', intensity: 6, distance: 9 })
  glow(9.7, y + 1.9, 10.97, { color: '#ffb060', intensity: 2.2, distance: 4 })
  glow(8.55, y + 1.7, 14.2, { color: '#ffc48a', intensity: 2.4, distance: 5 })
  glow(12.4, gallery + 2.2, 10.4, { color: '#ffc48a', intensity: 3.5, distance: 7 })
  glow(10.6, gallery + 2.2, 17.4, { color: '#ffc48a', intensity: 3, distance: 6 })
  glow(19.2, gallery + 2.2, 16.8, { color: '#ffc48a', intensity: 3, distance: 6 })
  glow(21.55, y + 1.45, 15.0, { color: '#9eb4c8', intensity: 1.4, distance: 4.2 })
  glow(7.2, y + 1.85, 8.0, { color: '#ffc48a', intensity: 2.2, distance: 5 })
  glow(7.2, y + 1.85, 17.0, { color: '#ffc48a', intensity: 2.2, distance: 5 })
  prop('bay_chandelier', 12.2, y + 2.2, 11.55, 0, false)
  prop('bay_chandelier', 16.6, y + 2.2, 16.4, 0, false)
  prop('lantern', 8.55, y + 1.55, 14.2, Math.PI / 2, false)

  // bay_inn owns the west frontage; porch posts stay as separate dressing.
  prop('bay_porch', 7.7, y, 11.2, Math.PI / 2, false)
  prop('bay_porch', 7.7, y, 14.8, Math.PI / 2, false)

  const privy = sized('bay_privy')
  if (privy) {
    // East of the inn, north of the post office lot (z≤14).
    const px = 24.6
    const pz = 16.8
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

/**
 * Vernacular outline on a combat shell — concept-art silhouette without changing the AABB.
 * Adds bowed jewel shopfront, jettied upper storey, secondary gable/dormer, crooked chimney.
 * Decorative only (no new collision) so door lanes stay clear.
 */
function dressShopfront(b: Building, side: 'e' | 'w' | 'n' | 's', accent: 'burgundy' | 'green' | 'navy', labelYaw = 0) {
  const y = b.y
  const cx = (b.x0 + b.x1) / 2
  const cz = (b.z0 + b.z1) / 2
  const out = side === 'e' ? 1 : side === 'w' ? -1 : side === 's' ? 1 : -1
  const alongX = side === 'n' || side === 's'
  const door = ENTRANCES.find((d) => d.building === b.id && d.side === side)
  const hx = door?.x ?? (alongX ? cx : side === 'e' ? b.x1 : b.x0)
  const hz = door?.z ?? (alongX ? (side === 's' ? b.z1 : b.z0) : cz)
  const faceX = alongX ? cx : side === 'e' ? b.x1 : b.x0
  const faceZ = alongX ? (side === 's' ? b.z1 : b.z0) : cz
  const faceW = alongX ? b.x1 - b.x0 : b.z1 - b.z0
  const paint = accent === 'burgundy' ? 'cloth' : accent === 'green' ? 'herb' : 'slate'
  const wallTop = y + b.floors * b.storey

  // Bowed shopfront — three stepped bays so the street face reads curved, not a flat stamp.
  const bayDepths = [0.95, 1.25, 0.95]
  const baySpans = [0.85, 1.35, 0.85]
  let along = -1.55
  for (let i = 0; i < 3; i++) {
    const depth = bayDepths[i]
    const span = baySpans[i]
    const mid = along + span / 2
    along += span + 0.08
    const bx = alongX ? hx + mid : hx + out * (depth / 2 + 0.08)
    const bz = alongX ? hz + out * (depth / 2 + 0.08) : hz + mid
    PROPS.push({
      k: paint,
      x: bx,
      y: y + 1.35,
      z: bz,
      sx: alongX ? span : depth,
      sy: 2.55,
      sz: alongX ? depth : span,
      draw: true,
    })
    // Leaded glass panes.
    PROPS.push({
      k: 'glass',
      x: alongX ? bx : bx + out * (depth * 0.35),
      y: y + 1.45,
      z: alongX ? bz + out * (depth * 0.35) : bz,
      sx: alongX ? span * 0.72 : 0.06,
      sy: 1.55,
      sz: alongX ? 0.06 : span * 0.72,
      draw: true,
    })
  }
  // Cloth valance under the bay cornice.
  PROPS.push({
    k: 'cloth',
    x: alongX ? hx : hx + out * 0.7,
    y: y + 2.55,
    z: alongX ? hz + out * 0.7 : hz,
    sx: alongX ? 3.4 : 0.12,
    sy: 0.28,
    sz: alongX ? 0.12 : 3.4,
    draw: true,
  })

  // Jettied upper storey — overhanging plaster + timber brackets (top-heavy silhouette).
  if (b.floors > 1) {
    const jet = 0.72
    const jetY = y + b.storey + b.storey * 0.48
    const jetH = b.storey * 0.92
    PROPS.push({
      k: 'plaster',
      x: alongX ? cx : faceX + out * (jet / 2),
      y: jetY,
      z: alongX ? faceZ + out * (jet / 2) : cz,
      sx: alongX ? faceW * 0.92 : jet,
      sy: jetH,
      sz: alongX ? jet : faceW * 0.92,
      draw: true,
    })
    // Dark timber framing strips on the jetty face.
    for (const t of [-0.32, 0, 0.32]) {
      PROPS.push({
        k: 'timber',
        x: alongX ? cx + t * faceW : faceX + out * (jet - 0.06),
        y: jetY,
        z: alongX ? faceZ + out * (jet - 0.06) : cz + t * faceW,
        sx: alongX ? 0.14 : 0.1,
        sy: jetH * 0.92,
        sz: alongX ? 0.1 : 0.14,
        draw: true,
      })
    }
    // Horizontal jetty sole / corbel plate.
    PROPS.push({
      k: 'timber',
      x: alongX ? cx : faceX + out * (jet / 2),
      y: y + b.storey - 0.06,
      z: alongX ? faceZ + out * (jet / 2) : cz,
      sx: alongX ? faceW * 0.94 : jet + 0.1,
      sy: 0.16,
      sz: alongX ? jet + 0.1 : faceW * 0.94,
      draw: true,
    })
    // Side returns so the overhang reads in three-quarter view.
    for (const sign of [-1, 1] as const) {
      const rx = alongX ? (sign < 0 ? b.x0 : b.x1) + sign * 0.2 : faceX + out * (jet / 2)
      const rz = alongX ? faceZ + out * (jet / 2) : (sign < 0 ? b.z0 : b.z1) + sign * 0.2
      PROPS.push({
        k: 'timber',
        x: rx,
        y: jetY,
        z: rz,
        sx: alongX ? 0.35 : jet,
        sy: jetH * 0.9,
        sz: alongX ? jet : 0.35,
        draw: true,
      })
    }
  }

  // Secondary steep gable + dormer — breaks the flat kit roof rectangle.
  const gableOut = out * 1.15
  const gableX = alongX ? cx + faceW * 0.12 : faceX + gableOut
  const gableZ = alongX ? faceZ + gableOut : cz - faceW * 0.08
  PROPS.push({
    k: b.roof === 'slate' ? 'slate' : 'clay',
    x: gableX,
    y: wallTop + 1.35,
    z: gableZ,
    sx: alongX ? 3.2 : 2.4,
    sy: 2.5,
    sz: alongX ? 2.4 : 3.2,
    ry: alongX ? 0 : Math.PI / 2,
    draw: true,
  })
  // Peak finial / ridge stub.
  PROPS.push({
    k: 'timber',
    x: gableX,
    y: wallTop + 2.75,
    z: gableZ,
    sx: 0.18,
    sy: 0.9,
    sz: 0.18,
    draw: true,
  })
  // Nested dormer on the opposite roof pitch.
  const dormX = alongX ? cx - faceW * 0.22 : cx - out * 0.4
  const dormZ = alongX ? cz - out * 0.35 : cz + faceW * 0.18
  PROPS.push({
    k: 'plaster',
    x: dormX,
    y: wallTop + 0.55,
    z: dormZ,
    sx: 1.4,
    sy: 1.3,
    sz: 1.5,
    draw: true,
  })
  PROPS.push({
    k: b.roof === 'slate' ? 'slate' : 'clay',
    x: dormX,
    y: wallTop + 1.35,
    z: dormZ,
    sx: 1.7,
    sy: 0.85,
    sz: 1.7,
    draw: true,
  })

  // Crooked chimney stack — tall stone + terracotta pot cue.
  const chimX = alongX ? b.x0 + 1.1 : cx + (side === 'e' ? -1.4 : 1.4)
  const chimZ = alongX ? cz + (side === 's' ? -1.2 : 1.2) : b.z1 - 1.1
  chimney(b, chimX, chimZ)
  PROPS.push({
    k: 'stone',
    x: chimX + 0.12,
    y: wallTop + 2.1,
    z: chimZ - 0.08,
    sx: 0.55,
    sy: 2.4,
    sz: 0.55,
    ry: 0.18,
    draw: true,
  })
  PROPS.push({
    k: 'clay',
    x: chimX + 0.12,
    y: wallTop + 3.45,
    z: chimZ - 0.08,
    sx: 0.28,
    sy: 0.55,
    sz: 0.28,
    draw: true,
  })

  // Sign, lanterns, curb clutter.
  const bayX = alongX ? hx : hx + out * 1.05
  const bayZ = alongX ? hz + out * 1.05 : hz
  prop('bay_sign', bayX + (alongX ? 0 : out * 0.45), y + 2.85, bayZ + (alongX ? out * 0.45 : 0), labelYaw, false)
  prop('bay_bracket', bayX + (alongX ? 0 : out * 0.2), y + 3.15, bayZ + (alongX ? out * 0.2 : 0), labelYaw, false)
  prop('lantern', bayX + (alongX ? -1.35 : out * 0.35), y + 1.85, bayZ + (alongX ? out * 0.35 : -1.35), labelYaw, false)
  prop('lantern', bayX + (alongX ? 1.35 : out * 0.35), y + 1.85, bayZ + (alongX ? out * 0.35 : 1.35), labelYaw, false)
  const curbX = alongX ? hx - 1.55 : hx + out * 1.55
  const curbZ = alongX ? hz + out * 1.55 : hz - 1.55
  kitProp('barrel', curbX, groundY(curbX, curbZ), curbZ, 0.35, true)
  kitProp('crate', curbX + (alongX ? 0.95 : out * 0.2), groundY(curbX, curbZ + 0.75), curbZ + (alongX ? 0.2 : 0.75), -0.4, true)
  kitProp('barrel', curbX + (alongX ? -0.7 : out * 0.35), groundY(curbX, curbZ + 0.9), curbZ + (alongX ? 0.55 : 0.9), 0.8, true)
  glow(bayX, y + 1.5, bayZ, { color: '#ffb060', intensity: 3.2, distance: 6.5 })
  glow(gableX, wallTop + 0.4, gableZ, { color: '#ffc48a', intensity: 1.6, distance: 4 })
}

/** Lean wand shop: tiny customer bay, shelves behind counter, office+stairs, loft bedroom. */
function furnishOllivanders(b: Building) {
  const y = b.y
  const up = y + b.storey
  const west = b.x0 + THICK
  const east = b.x1 - THICK
  const south = b.z1 - THICK
  // Concept 07/08/09 — tiny customer bay; door lane z 10.9–11.5 empty E→W.
  // Counter faces east (yaw −π/2). Shelves behind counter + wrap south/west.
  prop('bay_wand_counter', -3.05, y, 13.5, -Math.PI / 2, true)
  prop('bay_chair', -1.95, y, 13.15, Math.PI / 2, false)
  prop('bay_wand_lamp', -3.05, y + 1.08, 13.35, 0.2, false)
  prop('bay_ledger_open', -3.15, y + 1.08, 13.65, 0.15, false)
  // Dense wand walls behind counter (south of door lane) + west wall + south wall.
  // Shelf mesh front is −Y; yaw 0 faces +Z. Face shelves toward the customer (+X / east).
  wandShelfRun(y, 'z', -3.95, 14.15, 3.45, Math.PI / 2)
  wandShelfRun(y, 'z', west + 0.22, 14.2, 3.3, -Math.PI / 2)
  wandShelfRun(y, 'x', -5.4, south - 0.22, 3.2, 0)
  prop('bay_wand_rack', -3.95, y, 12.55, Math.PI / 2, true)
  prop('bay_wand_ladder', -4.25, y, 13.7, Math.PI / 2 + 0.08, false)
  for (const [bx, bz, yaw] of [
    [-3.65, 14.6, 0.2],
    [-3.55, 14.85, -0.4],
    [-3.7, 13.2, 0.5],
    [-5.3, 13.4, -0.2],
    [-5.45, 13.65, 0.3],
    [-5.2, 15.1, -0.5],
    [-4.1, 15.25, 0.15],
    [-6.5, 13.5, -0.35],
    [-6.35, 14.9, 0.4],
    [-4.6, 15.4, -0.2],
  ] as const) {
    prop('bay_wand_box', bx, y + 0.02, bz, yaw, false)
  }
  // Dress — coat rack, cage, bulb (concept 07/09); keep door lane clear.
  prop('bay_wand_coatrack', -1.55, y, 12.55, 0.4, false)
  hang('bay_wand_cage', -1.7, y + 2.85, 12.7, 0.2)
  hang('bay_wand_bulb', -2.6, y + 3.05, 12.9, 0)
  hang('bay_wand_pot', -5.0, y + 2.95, 13.8, 0.15)
  // Office strip west — desk tucked south; SW stairs behind counter.
  table(-5.55, y, 14.95, 1.1, 0.55)
  prop('bay_chair', -5.55, y, 15.55, 0, false)
  prop('bay_wand_tools', -5.3, y + 0.72, 15.05, -0.35, false)
  prop('bay_key', -5.2, y + 0.74, 14.95, 0.4, false)
  kitProp('crate', -6.15, y, 15.55, 0.4, true)
  kitProp('barrel', -4.75, y, 15.75, -0.3, true)
  glow(-5.4, y + 2.35, 14.1, { color: '#ffc48a', intensity: 5.2, distance: 8 })
  glow(-3.05, y + 1.55, 13.5, { color: '#ffb060', intensity: 3.4, distance: 5 })
  glow(-2.6, y + 2.7, 12.9, { color: '#ffd090', intensity: 2.6, distance: 4 })
  glow(east - 0.55, y + 1.9, 12.9, { color: '#ffc070', intensity: 3.2, distance: 5 })
  glow(east - 0.55, y + 1.9, 13.8, { color: '#ffc070', intensity: 3.0, distance: 5 })
  // Loft = shopkeeper living floor (whole storey west of mezzanine well).
  // Stair arrives SW; keep apron clear. Sleeping south, sitting by east well, desk west.
  bed(-5.35, up, 15.05)
  prop('bay_quilt', -5.35, up + 0.55, 15.05, 0.1, false)
  table(-5.55, up, 13.35, 1.05, 0.55)
  prop('bay_chair', -5.55, up, 12.75, Math.PI, false)
  prop('bay_wand_lamp', -5.35, up + 0.72, 13.3, 0.12, false)
  prop('bay_ledger_open', -5.6, up + 0.72, 13.25, -0.2, false)
  prop('bay_key', -5.25, up + 0.74, 13.4, 0.3, false)
  // Personal shelves + wardrobe strip on west wall (not shop stock density).
  wandShelfRun(up, 'z', west + 0.22, 13.9, 2.3, -Math.PI / 2)
  kitProp('crate', -6.2, up, 15.5, 0.35, true)
  kitProp('sack', -4.4, up, 15.55, -0.4, false)
  // Sitting nook overlooking the shop well (mezzanine edge ~x −3.55).
  prop('bay_settle', -4.05, up, 12.35, Math.PI / 2, true)
  prop('bay_chair', -2.55, up, 14.55, -0.4, false)
  hang('bay_wand_cage', -4.15, up + 2.55, 12.9, 0.25)
  hang('bay_wand_pot', -5.0, up + 2.65, 13.5, 0.3)
  prop('bay_curtain', -2.35, up + 0.15, 11.05, Math.PI / 2, false)
  prop('bay_runner', -4.8, up + 0.02, 13.8, 0.2, false)
  glow(-5.2, up + 1.65, 14.2, { color: '#ffc48a', intensity: 3.8, distance: 7 })
  glow(-3.9, up + 1.5, 12.5, { color: '#ffd090', intensity: 2.4, distance: 4.5 })
  glow(-2.2, up + 1.8, 13.5, { color: '#ffc070', intensity: 2.2, distance: 4 })
  // Curb — parcels / broom read with shell; keep swing clear.
  prop('bay_wand_parcel', 0.75, groundY(0.75, 10.2), 10.2, 0.2, false)
  prop('bay_wand_broom', 0.55, groundY(0.55, 10.05), 10.05, 0.35, false)
  kitProp('barrel', 0.95, groundY(0.95, 12.6), 12.6, -0.3, true)
}

/** Potion shop — counter, bottle walls, workbench, loft study. */
function furnishApothecary(b: Building) {
  const y = b.y
  const up = y + b.storey
  const west = b.x0 + THICK
  const north = b.z0 + THICK
  const south = b.z1 - THICK
  // Clear E–W lane through both doors at z≈3.5; SW stairs own the south-west corner.
  // Footprint x −8..0, z 2..9.8 (west High Street terrace, south of Ollivanders).
  prop('bay_bar', -3.0, y, 6.6, 0, true)
  prop('bay_chair', -3.0, y, 5.8, Math.PI, false)
  shelf(-3.5, y, south - 0.35, 2.0, 0.35, 6)
  prop('bay_cookfire', -2.4, y, 7.6, 0, true)
  table(-2.4, y, 5.2, 1.3, 0.65)
  stock(-2.4, y + 0.72, 5.2, 3, 'x', 1.0)
  kitProp('barrel', -2.0, y, 8.2, 0.4, true)
  kitProp('crate', -3.0, y, 8.3, -0.5, true)
  prop('bay_pot', -2.2, y + 0.72, 5.35, 0.3, false)
  prop('bay_rack', -2.0, y + 1.4, 7.9, Math.PI / 2, false)
  glow(-4, y + 2.2, 5.5, { color: '#ffc48a', intensity: 4.2, distance: 7 })
  glow(-2.4, y + 1.2, 7.4, { color: '#ff7a28', intensity: 3.5, distance: 5 })
  // Loft study / drying loft. Stairs own SW corner.
  table(-2.4, up, 5.0, 1.3, 0.7)
  shelf(-3.2, up, north + 0.35, 1.6, 0.35, 4)
  kitProp('sack', -1.8, up, 5.4, 0.4, false)
  bed(-2.0, up, 7.4)
  glow(-2.4, up + 1.7, 5.0, { color: '#ffc48a', intensity: 3, distance: 5.5 })
  prop('bay_sign', 0.55, y + 2.85, 3.5, Math.PI / 2, false)
  prop('bay_bracket', 0.35, y + 3.15, 3.5, Math.PI / 2, false)
}

/** Place the authored bay_* shell at its measured centre, lifted to the lot pad. */
function placeBayShell(b: Building) {
  if (b.id === 'inn') {
    const mesh = BAY_MESH.bay_inn
    if (!mesh) return
    const authoredGround = 2.35
    place('bay_inn', INN_SHELL.x, INN_SHELL.y + (b.y - authoredGround), INN_SHELL.z, mesh.size[0], mesh.size[1], mesh.size[2], {}, 'none')
    return
  }
  if (b.id === 'ollivanders') {
    const mesh = BAY_MESH.bay_ollivanders
    if (!mesh) return
    place('bay_ollivanders', OLLIVANDERS_SHELL.x, OLLIVANDERS_SHELL.y + b.y, OLLIVANDERS_SHELL.z, mesh.size[0], mesh.size[1], mesh.size[2], {}, 'none')
    return
  }
  if (b.id === 'apothecary') {
    const mesh = BAY_MESH.bay_pippin
    if (!mesh) return
    place('bay_pippin', PIPPIN_SHELL.x, PIPPIN_SHELL.y + b.y, PIPPIN_SHELL.z, mesh.size[0], mesh.size[1], mesh.size[2], {}, 'none')
  }
}

function furnish(b: Building) {
  if (b.id === 'inn') furnishInn(b, b.y, b.y + b.storey)
  else if (b.id === 'ollivanders') furnishOllivanders(b)
  else if (b.id === 'apothecary') furnishApothecary(b)
  placeBayShell(b)
}

/** Square fountain — basin, water, and a short spout column. */
function plazaFountain(x: number, z: number) {
  const y = groundY(x, z)
  box('stone', x, y + 0.16, z, 4.4, 0.32, 4.4)
  solid(x, z, 4.2, 4.2, y, y + 0.32, { climb: true, inset: 0.02 })
  box('water', x, y + 0.38, z, 3.5, 0.1, 3.5)
  box('stone', x, y + 0.95, z, 1.5, 1.2, 1.5)
  solid(x, z, 1.35, 1.35, y + 0.32, y + 1.55)
  box('stone', x, y + 1.75, z, 0.4, 0.55, 0.4)
  glow(x, y + 1.2, z, { color: '#9ec4e8', intensity: 1.2, distance: 6 })
}

/** Village well with a timber winch frame. */
function plazaWell(x: number, z: number) {
  const y = groundY(x, z)
  box('stone', x, y + 0.55, z, 1.9, 1.1, 1.9)
  solid(x, z, 1.7, 1.7, y, y + 1.1)
  box('timber', x - 0.7, y + 1.7, z, 0.16, 1.4, 0.16)
  box('timber', x + 0.7, y + 1.7, z, 0.16, 1.4, 0.16)
  box('timber', x, y + 2.45, z, 1.6, 0.14, 0.14)
  kitProp('barrel', x + 0.35, y + 1.15, z + 0.55, 0.4, false)
}

/** Hand pump on the docks. */
function plazaPump(x: number, z: number) {
  const y = groundY(x, z)
  box('stone', x, y + 0.12, z, 1.2, 0.24, 1.2)
  solid(x, z, 1.1, 1.1, y, y + 0.24, { climb: true })
  box('metal', x, y + 0.85, z, 0.28, 1.3, 0.28)
  solid(x, z, 0.35, 0.35, y + 0.24, y + 1.5)
  box('metal', x + 0.35, y + 1.15, z, 0.55, 0.12, 0.12)
}

/** Roadside notice board. */
function plazaNotice(x: number, z: number) {
  const y = groundY(x, z)
  box('timber', x, y + 1.1, z, 0.14, 2.2, 0.14)
  box('timber', x, y + 1.55, z + 0.08, 1.2, 0.9, 0.08)
  solid(x, z, 0.3, 0.3, y, y + 2.1)
}

/** Hitching rail. */
function plazaHitch(x: number, z: number) {
  const y = groundY(x, z)
  box('timber', x - 1.1, y + 0.7, z, 0.14, 1.2, 0.14)
  box('timber', x + 1.1, y + 0.7, z, 0.14, 1.2, 0.14)
  box('timber', x, y + 1.15, z, 2.4, 0.12, 0.12)
  solid(x, z, 2.3, 0.35, y, y + 1.2)
}

function buildLandmarks() {
  for (const mark of VILLAGE_LANDMARKS) {
    if (mark.kind === 'fountain') plazaFountain(mark.x, mark.z)
    else if (mark.kind === 'well') plazaWell(mark.x, mark.z)
    else if (mark.kind === 'pump') plazaPump(mark.x, mark.z)
    else if (mark.kind === 'notice') plazaNotice(mark.x, mark.z)
    else if (mark.kind === 'hitch') plazaHitch(mark.x, mark.z)
  }
}

/** Thin stone treads outside a door when the grade sits below the shell floor. */
function doorStoop(door: Entrance) {
  const building = BUILDINGS.find((item) => item.id === door.building)
  if (!building || (door.floor ?? 0) > 0) return
  const floor = building.y + 0.02
  const alongX = Math.abs(door.nx) < 0.5
  const run = Math.max(door.gap + 0.35, 1.55)
  let top = floor
  let along = 0.2
  // Sample past the apron blend so a shelf lip still earns stoops.
  const g0 = Math.min(
    groundY(door.x + door.nx * 0.5, door.z + door.nz * 0.5),
    groundY(door.x + door.nx * 1.4, door.z + door.nz * 1.4),
  )
  if (floor - g0 < 0.28) return
  for (let i = 0; i < 10; i++) {
    const cx = door.x + door.nx * along
    const cz = door.z + door.nz * along
    const g = groundY(cx, cz)
    if (top <= g + 0.12) break
    const stepTop = Math.max(g + 0.14, top - 0.18)
    const tread = 0.32
    const w = alongX ? run : tread
    const d = alongX ? tread : run
    box('stone', cx, stepTop - 0.1, cz, w, 0.2, d)
    solid(cx, cz, w - 0.08, d - 0.08, stepTop - 0.16, stepTop, { climb: true, stair: true })
    top = stepTop
    along += tread
    if (top <= g + 0.2) break
  }
}

function shellStoops() {
  for (const door of ENTRANCES) {
    if (door.building === 'inn') continue
    doorStoop(door)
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
  // Seat on the lowest nearby sample so slope rocks don't float on the downhill lip.
  const y = Math.min(
    groundY(x, z),
    groundY(x + w * 0.28, z),
    groundY(x - w * 0.28, z),
    groundY(x, z + d * 0.28),
    groundY(x, z - d * 0.28),
  )
  const embed = Math.min(0.42, h * 0.22)
  const base = y - embed
  PROPS.push({ k: 'stone', x, y: base + h / 2, z, sx: w, sy: h, sz: d, draw: false })
  solid(x, z, w, d, base, base + h)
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
        const py = base - 0.2 + face[1] * u * iy + (face[1] * u) / 2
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
        const ty = Math.min(groundY(px, pz), base) - embed * 0.4
        place('rock_a', px, ty + (toe[1] * tu) / 3, pz, toe[0] * tu * 0.7, toe[1] * tu * 0.55, toe[2] * tu * 0.7, { ry: yaw + sign }, 'none')
      }
    }
    return
  }
  const asset = Math.max(w, d) >= 6 || h > 2.2 ? 'rock_a' : 'rock_b'
  const size = KIT[asset]?.size ?? [3.2, 2.2, 3]
  if (Math.max(w, d) < 6) {
    const u = Math.min(w / size[0], h / size[1], d / size[2], 1.35)
    const yaw = (Math.abs(Math.round(x * 3 + z)) % 5) * 0.18
    place(asset, x, base + (size[1] * u) / 2, z, size[0] * u, size[1] * u, size[2] * u, { ry: yaw }, 'none')
    return
  }
  const nx = Math.max(1, Math.round(w / size[0]))
  const nz = Math.max(1, Math.round(d / size[2]))
  const ny = Math.max(1, Math.round(h / size[1]))
  const u = Math.min(w / nx / size[0], h / ny / size[1], d / nz / size[2], 1.25)
  for (let ix = 0; ix < nx; ix++) {
    for (let iz = 0; iz < nz; iz++) {
      for (let iy = 0; iy < ny; iy++) {
        const px = x - w / 2 + (w / nx) * (ix + 0.5)
        const pz = z - d / 2 + (d / nz) * (iz + 0.5)
        const localY = Math.min(groundY(px, pz), base)
        const py = localY - embed * 0.5 + size[1] * u * iy + (size[1] * u) / 2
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

/** Tile cobble at ~road splat density so bridge decks match the rocky pavement. */
function layCobbleDeck(cx: number, cz: number, w: number, d: number, top: number) {
  const tile = 2.4
  const nx = Math.max(1, Math.round(w / tile))
  const nz = Math.max(1, Math.round(d / tile))
  const tw = w / nx
  const td = d / nz
  const x0 = cx - w / 2
  const z0 = cz - d / 2
  for (let ix = 0; ix < nx; ix++) {
    for (let iz = 0; iz < nz; iz++) {
      const x = x0 + (ix + 0.5) * tw
      const z = z0 + (iz + 0.5) * td
      // Slight height jitter so tiles read as laid stone, not one stretched slab.
      const lift = ((ix + iz) % 3) * 0.008
      PROPS.push({ k: 'cobble', x, y: top - 0.06 + lift, z, sx: tw + 0.04, sy: 0.18, sz: td + 0.04, draw: true })
    }
  }
}

function buildBridges() {
  for (const spec of VILLAGE_BRIDGES) {
    const alongZ = Math.abs(Math.cos(spec.yaw)) > 0.7
    // West span is longer so the Magic Neep road clears the river bend on the deck.
    // Docks span reaches the Hog's Head approach so the far bank is not a cliff off the deck.
    const span = spec.id === 'west' ? 26 : spec.id === 'docks' ? 22 : 16
    const width = 5.6
    const half = span / 2
    const endA = {
      x: spec.x - (alongZ ? 0 : half),
      z: spec.z - (alongZ ? half : 0),
    }
    const endB = {
      x: spec.x + (alongZ ? 0 : half),
      z: spec.z + (alongZ ? half : 0),
    }
    // Deck seats on the dry banks — channel under the middle stays open for the river.
    const bankA = terraced(endA.x, endA.z)
    const bankB = terraced(endB.x, endB.z)
    const y = Math.max(bankA, bankB, 1.65) + 0.06
    const bridge: Bridge = { id: spec.id, x: spec.x, z: spec.z, w: alongZ ? width : span, d: alongZ ? span : width, y }
    BRIDGES.push(bridge)

    // Rocky deck — tiled cobble matching road splat scale (no timber, no end blocks).
    solid(spec.x, spec.z, bridge.w, bridge.d, y - 0.2, y, { climb: true, inset: 0.02 })
    layCobbleDeck(spec.x, spec.z, bridge.w, bridge.d, y)
    // Under-deck stone arch beam — keeps a clear hole for the river.
    if (alongZ) {
      PROPS.push({ k: 'stone', x: spec.x, y: y - 0.42, z: spec.z, sx: width * 0.55, sy: 0.36, sz: span * 0.55, draw: true })
    } else {
      PROPS.push({ k: 'stone', x: spec.x, y: y - 0.42, z: spec.z, sx: span * 0.55, sy: 0.36, sz: width * 0.55, draw: true })
    }
    // Slim stone piers at the waterline only (not bank-end blocks on the grass).
    const pierAt = RIVER_HALF + 0.35
    for (const along of [-pierAt, pierAt]) {
      for (const side of [-1, 1] as const) {
        const qx = alongZ ? spec.x + side * (width / 2 - 0.55) : spec.x + along
        const qz = alongZ ? spec.z + along : spec.z + side * (width / 2 - 0.55)
        if (riverDist(qx, qz) > RIVER_HALF + 1.6) continue
        const base = 0.05
        const h = y - base - 0.08
        if (h < 0.5) continue
        PROPS.push({ k: 'stone', x: qx, y: base + h / 2, z: qz, sx: 0.55, sy: h, sz: 0.55, draw: true })
        solid(qx, qz, 0.5, 0.5, base, y - 0.02)
      }
    }
    // Low cobble curbs — same rocky pavement language as the deck / roads.
    const curbH = 0.42
    if (alongZ) {
      PROPS.push({ k: 'cobble', x: spec.x - width / 2 + 0.2, y: y + curbH / 2, z: spec.z, sx: 0.32, sy: curbH, sz: span - 1.2, draw: true })
      PROPS.push({ k: 'cobble', x: spec.x + width / 2 - 0.2, y: y + curbH / 2, z: spec.z, sx: 0.32, sy: curbH, sz: span - 1.2, draw: true })
      solid(spec.x - width / 2 + 0.2, spec.z, 0.32, span - 1.2, y, y + curbH)
      solid(spec.x + width / 2 - 0.2, spec.z, 0.32, span - 1.2, y, y + curbH)
    } else {
      PROPS.push({ k: 'cobble', x: spec.x, y: y + curbH / 2, z: spec.z - width / 2 + 0.2, sx: span - 1.2, sy: curbH, sz: 0.32, draw: true })
      PROPS.push({ k: 'cobble', x: spec.x, y: y + curbH / 2, z: spec.z + width / 2 - 0.2, sx: span - 1.2, sy: curbH, sz: 0.32, draw: true })
      solid(spec.x, spec.z - width / 2 + 0.2, span - 1.2, 0.32, y, y + curbH)
      solid(spec.x, spec.z + width / 2 - 0.2, span - 1.2, 0.32, y, y + curbH)
    }
  }
  for (let i = -2; i <= 2; i++) {
    PROPS.push({
      k: 'stone',
      x: FORD.x + i * 1.2,
      y: 0.18,
      z: FORD.z + (i % 2) * 0.7,
      sx: 0.9,
      sy: 0.22,
      sz: 0.7,
      draw: true,
    })
  }
}

/** Lots with mapped interiors + facade outline (High Street pilot). */
const FURNISHED_LOTS = new Set(['inn', 'ollivanders', 'apothecary'])

function buildVillage() {
  // Hogsmeade lots as shells. Inn + Ollivanders + Pippin's are the High Street pilot.
  const shells: Building[] = []
  for (const lot of VILLAGE_LOTS) {
    const openShell = !FURNISHED_LOTS.has(lot.id)
    const doors: Door[] = [{ side: lot.door.side, at: lot.door.at, open: openShell }]
    if (lot.back) doors.push({ side: lot.back.side, at: lot.back.at, open: openShell })
    const yaw = lot.yaw ?? 0
    let built: Building
    // Any authored yaw uses the twisted shell; door.at is face-centre offset for those lots.
    if (lot.yaw != null && Math.abs(yaw) > 0.01) {
      built = angledShell(lot.id, lot.x0, lot.z0, lot.x1, lot.z1, lot.wall, lot.roof, doors, lot.floors, yaw, lotPad(lot))
    } else {
      // Keep stair wells off door lanes: E–W two-storey shells use SW stairs + north-half doors.
      const stairCorner =
        lot.id === 'honeydukes'
          ? (['e', 'n'] as const)
          : lot.id === 'hogs-head'
            ? (['w', 'n'] as const)
            : lot.id === 'apothecary' ||
                lot.id === 'ollivanders' ||
                lot.id === 'cauldrons' ||
                lot.id === 'post' ||
                lot.id === 'quill' ||
                lot.id === 'square-house-a' ||
                lot.id === 'square-house-c'
              ? (['w', 's'] as const)
              : (['w', 'n'] as const)
      built = house(
        lot.id,
        lot.x0,
        lot.z0,
        lot.x1,
        lot.z1,
        lot.floors * STOREY,
        lot.wall,
        lot.roof,
        doors,
        lot.windows ?? {},
        false,
        lot.floors,
        lot.floors > 1 ? [wellAgainst({ x0: lot.x0, z0: lot.z0, x1: lot.x1, z1: lot.z1 }, stairCorner[0], stairCorner[1])] : [],
        [],
        lotPad(lot),
      )
    }
    built.combat = true
    shells.push(built)
    // L / T annexes share the main lot pad; no extra doors — stock rooms / kitchens.
    for (const [wingIndex, wing] of (lot.wings ?? []).entries()) {
      const annex = house(
        `${lot.id}-wing-${wingIndex}`,
        wing.x0,
        wing.z0,
        wing.x1,
        wing.z1,
        STOREY,
        lot.wall,
        lot.roof,
        [],
        {},
        false,
        1,
        [],
        [],
        built.y,
      )
      annex.combat = false
    }
  }

  for (const id of FURNISHED_LOTS) {
    const shell = shells.find((item) => item.id === id)
    if (shell) furnish(shell)
  }

  // Plaza fountain, wells, pump, notice board, hitching rails.
  buildLandmarks()
  buildPavement()

  // Cobble apron between the docks bridge and Hog's Head door — same tile language as decks.
  const dockY = groundY(-78, 16)
  layCobbleDeck(-78, 15.5, 8, 3.0, dockY + 0.12)
  solid(-78, 15.5, 8, 3.0, dockY - 0.05, dockY + 0.12, { climb: true, stair: true, inset: 0.02 })

  // Community garden beds east of the Magic Neep door (toward the west-bridge road).
  const neep = shells.find((item) => item.id === 'magic-neep')
  const gardenBeds: Array<[number, number]> = neep
    ? [
        [neep.x1 + 3.2, (neep.z0 + neep.z1) / 2 - 3],
        [neep.x1 + 3.2, (neep.z0 + neep.z1) / 2],
        [neep.x1 + 3.2, (neep.z0 + neep.z1) / 2 + 3],
      ]
    : [
        [-39, -54],
        [-39, -51],
        [-39, -48],
      ]
  for (const [hx, hz] of gardenBeds) {
    box('dirt', hx, groundY(hx, hz) + 0.1, hz, 2.4, 0.16, 1.2)
    box('herb', hx, groundY(hx, hz) + 0.38, hz, 2.1, 0.45, 0.8)
  }

  plantForests()
  placeBoulders()
  buildEdgeSites()
  buildWindmill(VILLAGE_WINDMILL.x, VILLAGE_WINDMILL.z, VILLAGE_WINDMILL.yaw)
  buildRimBarrier()
  buildRiverEnds()

  // Market stalls on the plaza apron only — keep High Street between inn and Ollivanders clear.
  const stall = (x: number, z: number, w = 2.2) => {
    const y = groundY(x, z)
    const size = KIT.stall?.size ?? [w, 2.3, 1.6]
    const u = w / size[0]
    place('stall', x, y + (size[1] * u) / 2, z, size[0] * u, size[1] * u, size[2] * u, {}, 'none')
  }
  stall(38, -2)
  stall(28, -16)
  kitProp('crate', 40, groundY(40, -14), -14, 0.5, true)
  bench(32, groundY(32, -18), -18, 0.4)

  shellStoops()
}

/**
 * One rocky road surface via terrain splat only — no raised cobble props on top.
 * Steep grades get invisible climb solids so walks still step up.
 */
function buildPavement() {
  const layClimb = (lines: Array<Array<[number, number]>>, width: number, step: number) => {
    for (const road of lines) {
      for (let i = 1; i < road.length; i++) {
        const [x0, z0] = road[i - 1]
        const [x1, z1] = road[i]
        const len = Math.hypot(x1 - x0, z1 - z0)
        if (len < 0.2) continue
        const y0 = groundY(x0, z0)
        const y1 = groundY(x1, z1)
        const steep = Math.abs(y1 - y0) / len > 0.11
        if (!steep) continue
        const useStep = Math.min(step, 0.95)
        const n = Math.max(1, Math.ceil(len / useStep))
        let prevY = y0
        for (let s = 0; s <= n; s++) {
          const t = s / n
          const x = x0 + (x1 - x0) * t
          const z = z0 + (z1 - z0) * t
          if (onBridge(x, z) || riverDist(x, z) < RIVER_HALF + 0.8) continue
          if (lakeDist(x, z) < VILLAGE_LAKE.r - 1) continue
          if (BUILDINGS.some((b) => !b.open && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1)) continue
          const y = groundY(x, z)
          const rise = prevY - y
          if (rise > 0.12) {
            solid(x, z, width * 0.72, Math.min(useStep, 0.75), y - 0.02, y + 0.16, { climb: true, stair: true })
          }
          prevY = y
        }
      }
    }
  }
  layClimb(ROADS, 4.0, 1.35)
  layClimb(ALLEYS, 2.2, 1.15)
}

function nearExitLane(x: number, z: number, pad = 3.4) {
  for (const s of BELLHOLLOW_SPAWNS) if (Math.hypot(x - s.x, z - s.z) < 5.5) return true
  for (const site of BELLHOLLOW_LOADOUTS) if (Math.hypot(x - site.x, z - site.z) < 4.5) return true
  for (const [district, exits] of Object.entries(BELLHOLLOW_EXITS)) {
    const home = BELLHOLLOW_SPAWNS.find((s) => s.district === district)!
    for (const exit of exits) if (segNear(x, z, home.x, home.z, exit.x, exit.z, pad)) return true
  }
  return false
}

function plantForests() {
  for (const stand of VILLAGE_FORESTS) {
    let planted = 0
    for (let i = 0; i < stand.count * 6 && planted < stand.count; i++) {
      const ang = rnd(stand.x * 3 + stand.z + i) * Math.PI * 2
      const rad = Math.sqrt(rnd(stand.z * 5 + i + 2)) * stand.r
      const x = stand.x + Math.cos(ang) * rad
      const z = stand.z + Math.sin(ang) * rad
      if (Math.abs(x) > 115 || Math.abs(z) > 115) continue
      if (riverDist(x, z) < 7) continue
      if (pathDist(x, z) < 3.4) continue
      if (nearExitLane(x, z)) continue
      if (BUILDINGS.some((b) => x > b.x0 - 1.2 && x < b.x1 + 1.2 && z > b.z0 - 1.2 && z < b.z1 + 1.2)) continue
      tree(x, z, 0.95 + rnd(i + 9) * 0.7)
      planted++
    }
    // Tall grass, flowers, shrubs, and low canopy under the trees.
    let tufts = 0
    for (let i = 0; i < stand.count * 12 && tufts < stand.count * 5; i++) {
      const ang = rnd(stand.x * 7 + i + 3) * Math.PI * 2
      const rad = Math.sqrt(rnd(stand.z * 9 + i)) * stand.r * 0.95
      const x = stand.x + Math.cos(ang) * rad
      const z = stand.z + Math.sin(ang) * rad
      if (riverDist(x, z) < 6 || pathDist(x, z) < 2.8) continue
      if (nearExitLane(x, z, 2.4)) continue
      if (BUILDINGS.some((b) => rectDist(x, z, b) < 1.6)) continue
      // Tall grass / shrubs — crouch cover; soft (no collision).
      sprout('grass', x, z, 2.2 + rnd(i + 2) * 1.4, rnd(i + 4) * 6)
      if (i % 3 === 0) sprout('flower', x + 0.2, z + 0.15, 1.1 + rnd(i) * 0.7, i)
      if (i % 3 === 0) sprout('shrub', x - 0.15, z + 0.2, 2.6 + rnd(i + 6) * 1.4, rnd(i + 8) * 6)
      tufts++
    }
    let bushes = 0
    for (let i = 0; i < stand.count * 5 && bushes < Math.floor(stand.count * 0.7); i++) {
      const ang = rnd(stand.x * 11 + i + 5) * Math.PI * 2
      const rad = Math.sqrt(rnd(stand.z * 13 + i + 1)) * stand.r * 0.9
      const x = stand.x + Math.cos(ang) * rad
      const z = stand.z + Math.sin(ang) * rad
      if (riverDist(x, z) < 6.5 || pathDist(x, z) < 3.0) continue
      if (nearExitLane(x, z, 2.6)) continue
      if (BUILDINGS.some((b) => rectDist(x, z, b) < 1.8)) continue
      softBush(x, z, 1.55 + rnd(i + 19) * 0.85, rnd(x + z) * 6)
      bushes++
    }
  }
}

function placeBoulders() {
  for (const boulder of VILLAGE_BOULDERS) {
    if (pathDist(boulder.x, boulder.z) < 3.2) continue
    if (Math.hypot(boulder.x - VILLAGE_SQUARE.x, boulder.z - VILLAGE_SQUARE.z) < VILLAGE_SQUARE.r + 6) continue
    // Skip authored rocks on steep village grades — they read as floating.
    const slope =
      Math.abs(groundY(boulder.x + 1.2, boulder.z) - groundY(boulder.x - 1.2, boulder.z)) +
      Math.abs(groundY(boulder.x, boulder.z + 1.2) - groundY(boulder.x, boulder.z - 1.2))
    if (slope > 1.8 && Math.max(Math.abs(boulder.x), Math.abs(boulder.z)) < 70) continue
    rock(boulder.x, boulder.z, boulder.w, boulder.d, boulder.h)
  }
  for (const ridge of VILLAGE_RIDGES) rock(ridge.x, ridge.z, ridge.w * 0.55, ridge.d * 0.55, ridge.h * 0.7)
  // Extra scatter rocks — prefer the raised rim and forest fringe for hide cover.
  let placed = 0
  for (let i = 0; i < 480 && placed < 96; i++) {
    const x = -112 + rnd(i + 17) * 224
    const z = -112 + rnd(i + 41) * 224
    if (pathDist(x, z) < 4.0 || riverDist(x, z) < 8) continue
    if (BUILDINGS.some((b) => rectDist(x, z, b) < 3.5)) continue
    if (Math.hypot(x - VILLAGE_SQUARE.x, z - VILLAGE_SQUARE.z) < VILLAGE_SQUARE.r + 8) continue
    if (Math.hypot(x - MANTLE_LEDGE.x, z - MANTLE_LEDGE.z) < 6) continue
    if (VILLAGE_EDGE_SITES.some((site) => Math.hypot(x - site.x, z - site.z) < 5)) continue
    const rim = Math.max(Math.abs(x), Math.abs(z)) > 72
    const onFlank = riverDist(x, z) > 22
    const onForest = VILLAGE_FORESTS.some((stand) => Math.hypot(x - stand.x, z - stand.z) < stand.r)
    if (!rim && !onFlank && !onForest && Math.abs(x) < 70 && Math.abs(z) < 70) continue
    const slope =
      Math.abs(groundY(x + 1.4, z) - groundY(x - 1.4, z)) + Math.abs(groundY(x, z + 1.4) - groundY(x, z - 1.4))
    if (!rim && slope > 2.2) continue
    const s = 1.1 + rnd(i + 3) * (rim ? 2.8 : 2.2)
    rock(x, z, s, s * (0.65 + rnd(i) * 0.45), 0.85 + rnd(i + 5) * (rim ? 2.4 : 1.7))
    placed++
  }
}

/** Fringe shacks, rock-cut caves, sparse camps, and wells — graybox dressing only. */
function buildEdgeSites() {
  for (const site of VILLAGE_EDGE_SITES) {
    if (site.kind === 'shack') edgeShack(site.x, site.z, site.yaw)
    else if (site.kind === 'cave') edgeCave(site.x, site.z, site.yaw)
    else if (site.kind === 'camp') edgeCamp(site.x, site.z, site.yaw)
    else plazaWell(site.x, site.z)
  }
}

function edgeShack(x: number, z: number, yaw: number) {
  const y = groundY(x, z)
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  const local = (lx: number, lz: number) => ({ x: x + c * lx - s * lz, z: z + s * lx + c * lz })
  // 4×3.2 timber shell, open on +local-X (door face).
  const wall = (lx: number, lz: number, w: number, d: number) => {
    const p = local(lx, lz)
    box('timber', p.x, y + 1.15, p.z, w, 2.3, d)
    solid(p.x, p.z, Math.max(w, 0.35), Math.max(d, 0.35), y, y + 2.3)
  }
  wall(0, -1.55, 4.2, 0.28)
  wall(0, 1.55, 4.2, 0.28)
  wall(-1.95, 0, 0.28, 3.1)
  // Split front wall around the doorway.
  wall(1.95, -1.05, 0.28, 1.1)
  wall(1.95, 1.05, 0.28, 1.1)
  box('slate', x, y + 2.55, z, 4.6, 0.35, 3.6)
  const stoop = local(2.5, 0)
  box('stone', stoop.x, y + 0.08, stoop.z, 1.2, 0.16, 1.4)
  solid(stoop.x, stoop.z, 1.1, 1.3, y, y + 0.14, { climb: true, stair: true })
  const gear = local(2.8, 1.4)
  kitProp('barrel', gear.x, groundY(gear.x, gear.z), gear.z, yaw + 0.4, true)
  const crate = local(3.1, -1.2)
  kitProp('crate', crate.x, groundY(crate.x, crate.z), crate.z, yaw - 0.5, true)
}

/** Cave cut into a mountain face — thick rock shell, walkable chamber, mouth toward the valley. */
function edgeCave(x: number, z: number, yaw: number) {
  const y = groundY(x, z)
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  const local = (lx: number, lz: number) => ({ x: x + c * lx - s * lz, z: z + s * lx + c * lz })
  // Outer mountain mass behind the mouth (no climb — cliff).
  const mass = local(-3.2, 0)
  rock(mass.x, mass.z, 7.5, 8.5, 7.2)
  solid(mass.x, mass.z, 7.2, 8.2, y - 0.5, y + 7.5)
  // Side buttresses framing the mouth.
  for (const lz of [-3.4, 3.4]) {
    const p = local(-0.4, lz)
    rock(p.x, p.z, 3.6, 3.2, 5.4)
    solid(p.x, p.z, 3.4, 3.0, y - 0.2, y + 5.4)
  }
  // Overhang lintel.
  const lintel = local(0.6, 0)
  rock(lintel.x, lintel.z, 2.8, 5.2, 2.4)
  solid(lintel.x, lintel.z, 2.6, 5.0, y + 3.4, y + 5.6)
  // Chamber floor recessed into the rock.
  const pit = local(-1.6, 0)
  const pitY = y - 0.45
  box('stone', pit.x, pitY + 0.08, pit.z, 3.4, 0.18, 3.2)
  solid(pit.x, pit.z, 3.2, 3.0, pitY - 0.15, pitY + 0.14, { climb: true })
  // Chamber walls leave a mouth on +local-X.
  const chamber = (lx: number, lz: number, w: number, d: number, h: number) => {
    const p = local(lx, lz)
    solid(p.x, p.z, w, d, pitY, pitY + h)
    box('stone', p.x, pitY + h / 2, p.z, w, h, d)
  }
  chamber(-3.2, 0, 1.2, 3.6, 3.2)
  chamber(-1.6, -2.0, 3.2, 1.0, 3.2)
  chamber(-1.6, 2.0, 3.2, 1.0, 3.2)
  const stash = local(-2.2, 0.7)
  kitProp('crate', stash.x, pitY + 0.12, stash.z, yaw + 1.1, true)
  kitProp('sack', stash.x - c * 0.55, pitY + 0.12, stash.z - s * 0.55, yaw, false)
  kitProp('barrel', stash.x + c * 0.4, pitY + 0.12, stash.z + s * 0.9, yaw - 0.4, true)
}

function edgeCamp(x: number, z: number, yaw: number) {
  const y = groundY(x, z)
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  const local = (lx: number, lz: number) => ({ x: x + c * lx - s * lz, z: z + s * lx + c * lz })
  // Fire ring
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    const p = local(Math.cos(a) * 1.1, Math.sin(a) * 1.1)
    box('stone', p.x, y + 0.18, p.z, 0.45, 0.36, 0.4)
  }
  box('timber', x, y + 0.22, z, 0.7, 0.35, 0.7)
  PROPS.push({ k: 'glow', x, y: y + 0.55, z, sx: 0.5, sy: 0.5, sz: 0.5, draw: false })
  LIGHTS.push({ x, y: y + 0.7, z, color: '#ff9a4a', intensity: 4.5, distance: 9 })
  // Lean-to shelters from stall canvas / timber.
  for (const [lx, lz, ry] of [
    [-2.4, -1.6, 0.4],
    [2.2, -1.2, -0.5],
    [0.2, 2.6, 2.8],
  ] as Array<[number, number, number]>) {
    const p = local(lx, lz)
    const py = groundY(p.x, p.z)
    const size = KIT.stall?.size ?? [2.3, 2.0, 1.45]
    place('stall', p.x, py + size[1] * 0.42, p.z, size[0] * 0.85, size[1] * 0.85, size[2] * 0.85, { ry: yaw + ry }, 'none')
    solid(p.x, p.z, 1.6, 1.1, py, py + 1.2)
  }
  const gear = [
    [2.8, 1.4, 'crate'],
    [-2.6, 1.8, 'barrel'],
    [1.6, 2.8, 'sack'],
  ] as const
  for (const [lx, lz, asset] of gear) {
    const p = local(lx, lz)
    if (asset === 'sack') kitProp('sack', p.x, groundY(p.x, p.z), p.z, yaw, false)
    else kitProp(asset, p.x, groundY(p.x, p.z), p.z, yaw + lx * 0.1, true)
  }
  // Broken post ring — suggests an abandoned fence.
  for (let i = 0; i < 5; i++) {
    const a = 0.4 + i * 1.1
    const p = local(Math.cos(a) * 4.2, Math.sin(a) * 4.2)
    const py = groundY(p.x, p.z)
    box('timber', p.x, py + 0.55, p.z, 0.18, 1.1, 0.18)
    solid(p.x, p.z, 0.25, 0.25, py, py + 1.05)
  }
}

/** Quiet riverside windmill — tower + cap + wheel, clear of the High Street terrace. */
function buildWindmill(x: number, z: number, yaw: number) {
  const y = groundY(x, z)
  const tower = KIT.tower?.size ?? [2.4, 6.4, 2.4]
  const cap = KIT.roof_tower?.size ?? [5.6, 7.4, 5.4]
  const wheel = KIT.wheel?.size ?? [0.36, 2.66, 2.66]
  const tu = 1.15
  place('tower', x, y + (tower[1] * tu) / 2, z, tower[0] * tu, tower[1] * tu, tower[2] * tu, { ry: yaw }, 'none')
  solid(x, z, tower[0] * tu * 0.85, tower[2] * tu * 0.85, y, y + tower[1] * tu * 0.92)
  const capU = 0.55
  place(
    'roof_tower',
    x,
    y + tower[1] * tu * 0.72 + (cap[1] * capU) / 2,
    z,
    cap[0] * capU,
    cap[1] * capU,
    cap[2] * capU,
    { ry: yaw + 0.2 },
    'none',
  )
  // Mill wheel facing the river (west bank → wheel toward −X / river).
  const wx = x + Math.cos(yaw) * 1.55
  const wz = z + Math.sin(yaw) * 1.55
  const hubY = y + tower[1] * tu * 0.55
  place('wheel', wx, hubY, wz, wheel[0] * 1.4, wheel[1] * 1.35, wheel[2] * 1.35, { ry: yaw + Math.PI / 2 }, 'none')
  // Second wheel crossed for a fuller sail silhouette.
  place('wheel', wx, hubY, wz, wheel[0] * 1.4, wheel[1] * 1.35, wheel[2] * 1.35, { ry: yaw }, 'none')
  // Small mill yard props.
  kitProp('sack', x + 2.2, y, z + 1.1, yaw, false)
  kitProp('crate', x + 2.6, y, z - 1.0, yaw + 0.4, true)
  kitProp('barrel', x - 1.8, y, z + 1.6, yaw - 0.3, true)
  box('stone', x, y + 0.08, z, 5.2, 0.16, 5.2)
  solid(x, z, 5.0, 5.0, y, y + 0.12, { climb: true, stair: true })
}

/**
 * Unclimbable rim cliffs — solid walls (no climb/stair) just inside the bound,
 * dressed with mountain meshes and rock so players cannot walk off the map.
 */
function buildRimBarrier() {
  const ring = 114
  const thick = 7
  const step = 9
  for (let t = -120; t <= 120; t += step) {
    for (const [cx, cz, w, d] of [
      [t, -ring, step + 1.5, thick],
      [t, ring, step + 1.5, thick],
      [-ring, t, thick, step + 1.5],
      [ring, t, thick, step + 1.5],
    ] as Array<[number, number, number, number]>) {
      if (Math.abs(cx) > 118 && Math.abs(cz) > 118) continue
      // Leave gaps at the NE spring cleft and the south lake shore.
      if (riverDist(cx, cz) < 9) continue
      if (lakeDist(cx, cz) < VILLAGE_LAKE.r + 6) continue
      const foot = groundY(clamp(cx, -110, 110), clamp(cz, -110, 110))
      const top = foot + 16
      solid(cx, cz, w, d, foot - 1, top)
      rock(cx, cz, Math.min(w, 8), Math.min(d, 8), 5 + (Math.abs(t) % 5))
    }
  }
  // Inward-facing cliff buttresses so the wall reads as mountain, not a fence.
  const butts: Array<[number, number, number]> = [
    [0, -108, 0],
    [40, -108, 0.1],
    [-40, -108, -0.1],
    [0, 108, Math.PI],
    [50, 108, Math.PI],
    [-50, 108, Math.PI],
    [108, 0, -Math.PI / 2],
    [108, 40, -Math.PI / 2],
    [108, -40, -Math.PI / 2],
    [-108, 0, Math.PI / 2],
    [-108, 45, Math.PI / 2],
    [-108, -40, Math.PI / 2],
  ]
  for (const [x, z, yaw] of butts) {
    if (riverDist(x, z) < 12) continue
    const y = groundY(x, z)
    rock(x, z, 10, 8, 8)
    solid(x, z, 9.5, 7.5, y - 0.5, y + 12)
    const ridge = KIT.mountain?.size
    if (ridge) {
      const sy = ridge[1] * 1.6
      place('mountain', x, y + sy * 0.08, z, ridge[0] * 0.7, sy, ridge[2] * 0.55, { ry: yaw }, 'none')
    }
  }
}

/** Spring pool at the NE source; river empties into the south rim lake. */
function buildRiverEnds() {
  const spring = RIVER[0]
  const springY = groundY(spring[0], spring[1])
  // High spring pool carved into the NE mountain.
  box('stone', spring[0], springY + 0.35, spring[1], 6.5, 0.7, 6.5)
  solid(spring[0], spring[1], 6.2, 6.2, springY - 0.4, springY + 0.2, { climb: true })
  for (const [dx, dz] of [
    [-3.5, 0],
    [3.2, 1.2],
    [0.5, -3.4],
    [-2.2, 3.0],
  ] as Array<[number, number]>) {
    rock(spring[0] + dx, spring[1] + dz, 3.4, 3.0, 4.2)
  }
  // Cascade rocks just downhill of the spring.
  const cascade = RIVER[1]
  rock(cascade[0] + 2, cascade[1] - 1, 4.2, 3.2, 3.6)
  rock(cascade[0] - 2.5, cascade[1] + 1.5, 3.6, 3.0, 3.2)

  // Lake shore — reed-bank rocks and a low water pad so the world ends in still water.
  const lakeY = groundY(VILLAGE_LAKE.x, VILLAGE_LAKE.z - VILLAGE_LAKE.r * 0.35)
  for (const [dx, dz, s] of [
    [-14, -6, 4.2],
    [12, -8, 3.8],
    [-8, 10, 4.5],
    [10, 8, 3.6],
    [0, -12, 3.2],
  ] as Array<[number, number, number]>) {
    const lx = VILLAGE_LAKE.x + dx
    const lz = VILLAGE_LAKE.z + dz
    if (lakeDist(lx, lz) > VILLAGE_LAKE.r + 1) rock(lx, lz, s, s * 0.85, s * 0.7)
  }
  box('stone', VILLAGE_LAKE.x, lakeY + 0.12, VILLAGE_LAKE.z - 2, VILLAGE_LAKE.r * 1.35, 0.2, VILLAGE_LAKE.r * 1.1)
}

function buildDressing() {
  // Ridge pads outside the Hogsmeade street grid — keep clear of lots and approaches.
  const blocks: Array<[number, number, number, number, number]> = [
    [-22, -80, 28, 10, 6],
    [-78, -6, 12, 26, 6],
    [66, 1, 10, 12, 5],
    [-22, 72, 12, 7, 4.2],
    [28, 72, 11, 6, 3.6],
    [-18, -28, 16, 6, 6],
    [-12, -94, 10, 4, 9],
    [22, -94, 12, 4, 9],
  ]
  for (const [x, z, w, d, h] of blocks) rock(x, z, w, d, h)
  // South-gate berm just past the gate notice / road end.
  const bermY = groundY(0, 64)
  box('stone', 0, bermY + 0.85, 64, 30, 1.7, 2.2)
  solid(0, 64, 30, 2.2, bermY, bermY + 2.45)
  // Sightline veil solids for district spawn LOS (whisperwood↔quarry / whisperwood↔farm).
  solid(-8, -52, 14, 4, 2.2, 8.5)
  // Keep east of Brood and Peck on the north spur.
  solid(44, -52, 10, 3.5, 2.2, 8.5)
  solid(-44, -4, 10, 8, 2.0, 9.0)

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
    if (Math.hypot(x - MANTLE_LEDGE.x, z - MANTLE_LEDGE.z) < 4 || Math.hypot(x, z - 54) < 4) return true
    if (VILLAGE_EDGE_SITES.some((site) => Math.hypot(x - site.x, z - site.z) < 4.5)) return true
    return false
  }
  // Extra trees on the rim and fringe pockets beyond the named forest stands.
  let planted = 0
  for (let i = 0; i < 520 && planted < 120; i++) {
    const x = -115 + rnd(i) * 230
    const z = -115 + rnd(i + 40) * 230
    const rim = Math.max(Math.abs(x), Math.abs(z)) > 78
    const forest = x < -8 && z < 12
    const bank = x > 8 && x < 36 && z > -36 && z < 8
    const orchard = x < -40 && z > 40 && z < 80
    if (!rim && !forest && !bank && !orchard) continue
    if (avoid(x, z)) continue
    if (VILLAGE_EDGE_SITES.some((site) => Math.hypot(x - site.x, z - site.z) < 4.5)) continue
    tree(x, z, (rim ? 0.95 : 0.85) + rnd(i + 7) * (rim ? 0.7 : 0.55))
    planted++
  }
  let bushes = 0
  for (let i = 0; i < 360 && bushes < 120; i++) {
    const x = -112 + rnd(i + 91) * 210
    const z = -112 + rnd(i + 133) * 210
    if (Math.abs(x) < 16 && z > 4 && z < 48) continue
    if (avoid(x, z)) continue
    const onForest = VILLAGE_FORESTS.some((stand) => Math.hypot(x - stand.x, z - stand.z) < stand.r * 1.05)
    if (!onForest && Math.max(Math.abs(x), Math.abs(z)) < 70 && i % 3 !== 0) continue
    softBush(x, z, 1.5 + rnd(i + 17) * 0.9, rnd(x + z) * 6)
    bushes++
  }
  let reeds = 0
  for (let i = 0; i < RIVER.length && reeds < 28; i += 2) {
    for (const side of [-1, 1]) {
      const x = RIVER[i][0] + side * (5.6 + (i % 3) * 0.35)
      const z = RIVER[i][1] + side * 0.8
      if (Math.abs(x) > 112 || Math.abs(z) > 112) continue
      if (pathDist(x, z) < 2.2 || onBridge(x, z)) continue
      sprout('reed', x, z, 1.6 + (i % 4) * 0.35, i * 0.55)
      if (reeds % 3 === 0) sprout('flower', x + side * 0.45, z + 0.3, 1.0 + (i % 3) * 0.35, i)
      reeds++
    }
  }
  let tufts = 0
  for (let i = 0; i < 720 && tufts < 140; i++) {
    const x = -112 + rnd(i + 5) * 220
    const z = -112 + rnd(i + 23) * 220
    if (avoid(x, z)) continue
    if (Math.abs(x) < 9 && z > 2 && z < 52) continue
    const onForest = VILLAGE_FORESTS.some((stand) => Math.hypot(x - stand.x, z - stand.z) < stand.r)
    if (!onForest && i % 2 === 0 && Math.max(Math.abs(x), Math.abs(z)) < 65) continue
    // Forest grass stands taller for camouflage; yard pockets stay lower.
    const tall = onForest ? 2.4 + rnd(i + 2) * 1.3 : 0.9 + rnd(i + 2) * 0.7
    sprout('grass', x, z, tall, rnd(i + 4) * 6)
    if (i % 4 === 0) sprout('flower', x + 0.22, z + 0.16, onForest ? 1.2 + rnd(i + 8) * 0.6 : 0.55 + rnd(i + 8) * 0.7, i * 0.3)
    tufts++
  }
  // Soft yard grass in blank pockets between village shells (not on roads or the paved core).
  let yards = 0
  for (let i = 0; i < 260 && yards < 56; i++) {
    const x = -40 + rnd(i + 61) * 100
    const z = -40 + rnd(i + 77) * 90
    if (pathDist(x, z) < 2.6 || riverDist(x, z) < 7) continue
    if (villageCoreDist(x, z) < 5) continue
    if (Math.hypot(x - VILLAGE_SQUARE.x, z - VILLAGE_SQUARE.z) < VILLAGE_SQUARE.r + 1.5) continue
    if (BUILDINGS.some((b) => rectDist(x, z, b) < 1.2 || rectDist(x, z, b) > 7)) continue
    sprout('grass', x, z, 0.55 + rnd(i + 3) * 0.55, rnd(i + 9) * 6)
    if (i % 5 === 0) sprout('flower', x + 0.15, z - 0.1, 0.5 + rnd(i) * 0.45, i)
    yards++
  }
  const apo = BUILDINGS.find((item) => item.id === 'apothecary')
  if (apo) {
    const midZ = (apo.z0 + apo.z1) / 2
    prop('planter', apo.x0 - 0.7, groundY(apo.x0 - 0.7, midZ - 2.2), midZ - 2.2, 0.4)
    prop('planter', apo.x0 - 0.7, groundY(apo.x0 - 0.7, midZ + 2.2), midZ + 2.2, -0.3)
    prop('planter', apo.x1 + 0.75, groundY(apo.x1 + 0.75, midZ - 2.1), midZ - 2.1, 0.6)
    prop('planter', apo.x1 + 0.75, groundY(apo.x1 + 0.75, midZ + 2.1), midZ + 2.1, -0.4)
  }
  // Herb pots along the Magic Neep garden beds (outdoor placeholders only).
  const neep = BUILDINGS.find((item) => item.id === 'magic-neep')
  if (neep) {
    const gx = neep.x1 + 3.2
    const gz = (neep.z0 + neep.z1) / 2
    for (const [asset, x, z, scale] of [
      ['leafwide', gx + 0.6, gz - 2.4, 1.9],
      ['leafwide', gx + 0.4, gz + 2.2, 1.8],
      ['bloom', gx - 0.3, gz - 0.8, 1.7],
      ['bloom', gx + 0.8, gz + 0.6, 1.75],
      ['woody', gx - 0.2, gz + 1.4, 1.85],
    ] as Array<[string, number, number, number]>) {
      sprout(asset, x, z, scale, x * 0.2)
    }
  }
  let shrubs = 0
  for (let i = 0; i < 420 && shrubs < 96; i++) {
    const x = -110 + rnd(i + 61) * 216
    const z = -110 + rnd(i + 88) * 216
    if (avoid(x, z)) continue
    if (Math.abs(x) < 12 && z > 4 && z < 48) continue
    const onForest = VILLAGE_FORESTS.some((stand) => Math.hypot(x - stand.x, z - stand.z) < stand.r * 1.1)
    if (!onForest && i % 3 !== 0) continue
    // ~2–3.5× native shrub → roughly 1.3–2.3 m of soft cover.
    sprout('shrub', x, z, onForest ? 2.8 + rnd(i + 9) * 1.5 : 1.8 + rnd(i + 9) * 0.9, rnd(i + 11) * 6)
    shrubs++
  }
  const ridge = KIT.mountain?.size
  if (ridge) {
    // Tangential ridges just outside the playable square — visible wall of peaks.
    const ranges: Array<[number, number, number, number, number]> = [
      [-40, -148, 0.04, 1.35, 4.2],
      [40, -152, -0.05, 1.4, 4.6],
      [110, -140, 0.2, 1.1, 3.6],
      [-110, -138, -0.15, 1.15, 3.8],
      [148, -20, Math.PI / 2, 1.25, 4.0],
      [150, 40, Math.PI / 2 + 0.08, 1.15, 3.5],
      [145, 90, Math.PI / 2 - 0.1, 1.05, 3.2],
      [-148, 10, Math.PI / 2, 1.3, 4.1],
      [-152, -50, Math.PI / 2 - 0.12, 1.1, 3.4],
      [-145, 70, Math.PI / 2 + 0.1, 1.15, 3.6],
      [-30, 148, Math.PI, 1.25, 3.8],
      [50, 150, Math.PI + 0.08, 1.2, 3.5],
      [100, 142, Math.PI - 0.1, 1.05, 3.2],
    ]
    for (const [x, z, ry, wide, tall] of ranges) {
      const sy = ridge[1] * tall
      const foot = groundY(clamp(x * 0.75, -110, 110), clamp(z * 0.75, -110, 110))
      place('mountain', x, foot + sy * 0.1, z, ridge[0] * wide, sy, ridge[2] * (0.8 + wide * 0.3), { ry }, 'none')
    }
  }

  // Fixed pad height so the approach and lip stay within jump reach on irregular terrain.
  const mantleY = Math.max(2.4, groundY(MANTLE_LEDGE.x - 3.2, MANTLE_LEDGE.z))
  box('stone', MANTLE_LEDGE.x, mantleY + 0.08, MANTLE_LEDGE.z, 4.2, 0.16, 4.2)
  box('stone', MANTLE_LEDGE.x, mantleY + 1.1, MANTLE_LEDGE.z, 2.6, 2.2, 2.6)
  box('stone', MANTLE_LEDGE.x, mantleY + 2.28, MANTLE_LEDGE.z, 2.8, 0.16, 2.8)
  solid(MANTLE_LEDGE.x, MANTLE_LEDGE.z, 2.6, 2.6, mantleY, mantleY + 2.2, { climb: true })
  MANTLE_LEDGE.h = mantleY + 2.2

  const cartY = groundY(0, 64)
  const cart = KIT.cart?.size ?? [2, 1.5, 4]
  const cartScale = 1.15 / cart[1]
  // South of Tomes on the gate road, clear of the shop shell.
  place('cart', 0, cartY + (cart[1] * cartScale) / 2, 64, cart[0] * cartScale, cart[1] * cartScale, cart[2] * cartScale, { ry: Math.PI / 2 }, 'none')
  PROPS.push({ k: 'wood', x: 0, y: cartY + 0.62, z: 64, sx: 2.2, sy: 1.25, sz: 1.3, draw: false })
  solid(0, 64, 2.2, 1.3, cartY, cartY + 1.1, { climb: true })
  VAULT_CART.h = cartY + 1.1
  VAULT_CART.z = 64

  for (const site of BELLHOLLOW_LOADOUTS) {
    const y = groundY(site.x - 2.4, site.z - 2.2)
    box('wood', site.x - 2.4, y + 0.55, site.z - 2.2, 1.15, 1.1, 0.8)
    solid(site.x - 2.4, site.z - 2.2, 1.15, 0.8, y, y + 1.1, { climb: true })
    box('stone', site.x + 2.2, groundY(site.x + 2.2, site.z - 1.6) + 0.55, site.z - 1.6, 1.4, 1.1, 0.45)
    solid(site.x + 2.2, site.z - 1.6, 1.4, 0.45, groundY(site.x + 2.2, site.z - 1.6), groundY(site.x + 2.2, site.z - 1.6) + 1.1)
  }
}

export const BELLHOLLOW_SPAWNS: { x: number; z: number; yaw: number; district: string }[] = [
  { x: -30, z: -50, yaw: 0.8, district: 'whisperwood' },
  { x: -34, z: -42, yaw: 0.6, district: 'whisperwood' },
  { x: -24, z: -56, yaw: 1.0, district: 'whisperwood' },
  { x: -28, z: -46, yaw: 0.5, district: 'whisperwood' },
  { x: 78, z: -55, yaw: 2.5, district: 'quarry' },
  { x: 82, z: -48, yaw: 2.3, district: 'quarry' },
  { x: 74, z: -62, yaw: 2.7, district: 'quarry' },
  { x: 88, z: -40, yaw: 2.4, district: 'quarry' },
  { x: 40, z: 55, yaw: -2.4, district: 'millbank' },
  { x: 48, z: 48, yaw: -2.2, district: 'millbank' },
  { x: 32, z: 62, yaw: -2.6, district: 'millbank' },
  { x: 55, z: 58, yaw: -2.3, district: 'millbank' },
  { x: -55, z: 40, yaw: -0.4, district: 'farm' },
  { x: -48, z: 48, yaw: -0.6, district: 'farm' },
  { x: -62, z: 35, yaw: -0.2, district: 'farm' },
  { x: -42, z: 55, yaw: -0.8, district: 'farm' },
]

export const BELLHOLLOW_EXITS: Record<string, { x: number; z: number }[]> = {
  whisperwood: [
    // Straight-line exit walks cannot cut Magic Neep — stay east of that shell.
    { x: -36, z: -44 },
    { x: -24, z: -40 },
  ],
  quarry: [
    // South-west / south toward the village fringe — clear of the NE overlook thicket.
    { x: 68, z: -34 },
    { x: 86, z: -34 },
  ],
  millbank: [
    { x: 28, z: 48 },
    { x: 40, z: 40 },
  ],
  farm: [
    { x: -40, z: 30 },
    { x: -55, z: 25 },
  ],
}

export const BELLHOLLOW_LOADOUTS = [
  { id: 'forest-edge', x: -44, z: -40 },
  { id: 'quarry-terrace', x: 78, z: -64 },
  { id: 'garden-court', x: 12, z: -16 },
  { id: 'farm-edge', x: -50, z: 36 },
]

export const BELLHOLLOW_FINALS = [
  { id: 'market', x: 4, z: 13 },
  { id: 'forest-edge', x: -34, z: -40 },
  { id: 'gardens', x: 30, z: -14 },
  { id: 'farm', x: -50, z: 40 },
  { id: 'lower-quarry', x: 78, z: -55 },
]

export const BELLHOLLOW_LOOT: LootSpot[] = [
  loot('ww-1', -50, -50, 'chest', 'whisperwood'),
  loot('ww-2', -58, -42, 'chest', 'whisperwood'),
  loot('ww-3', -36, -62, 'chest', 'whisperwood'),
  loot('ww-4', -62, -55, 'chest', 'whisperwood'),
  loot('ww-5', -54, -36, 'crystal', 'whisperwood'),
  loot('ww-6', -40, -48, 'plant', 'whisperwood'),
  loot('ww-7', -66, -46, 'plant', 'whisperwood'),
  loot('qy-1', 76, -58, 'chest', 'quarry'),
  loot('qy-2', 84, -52, 'chest', 'quarry'),
  loot('qy-3', 78, -68, 'chest', 'quarry'),
  loot('qy-4', 90, -44, 'chest', 'quarry'),
  loot('qy-5', 80, -70, 'crystal', 'quarry'),
  loot('qy-6', 70, -48, 'plant', 'quarry'),
  loot('qy-7', 86, -60, 'plant', 'quarry'),
  loot('mb-1', 36, 52, 'chest', 'millbank'),
  loot('mb-2', 48, 58, 'chest', 'millbank'),
  loot('mb-3', 30, 60, 'chest', 'millbank'),
  loot('mb-4', 58, 52, 'chest', 'millbank'),
  loot('mb-5', 42, 66, 'crystal', 'millbank'),
  loot('mb-6', 24, 54, 'plant', 'millbank'),
  loot('mb-7', 50, 44, 'plant', 'millbank'),
  loot('fm-1', -52, 42, 'chest', 'farm'),
  loot('fm-2', -60, 36, 'chest', 'farm'),
  loot('fm-3', -46, 52, 'chest', 'farm'),
  loot('fm-4', -58, 48, 'chest', 'farm'),
  loot('fm-5', -58, 30, 'crystal', 'farm'),
  loot('fm-6', -40, 46, 'plant', 'farm'),
  loot('fm-7', -54, 28, 'plant', 'farm'),
  loot('mk-1', 4, 22, 'chest', 'market', 2),
  loot('mk-2', 4, 8, 'chest', 'market'),
  loot('mk-3', 8, 24, 'crystal', 'market'),
  loot('mk-4', 2, 10, 'plant', 'market'),
  loot('cl-1', -88, 24, 'chest', 'cloister', 2),
  loot('cl-2', -96, 8, 'chest', 'cloister'),
  loot('cl-3', -78, 24, 'crystal', 'cloister'),
  loot('cl-4', -92, 24, 'plant', 'cloister'),
  loot('ap-1', -14, 4, 'chest', 'apothecary', 2),
  loot('ap-2', -14, 20, 'chest', 'apothecary'),
  loot('ap-3', -32, 4, 'crystal', 'apothecary'),
  loot('ap-4', -32, 20, 'plant', 'apothecary'),
]

export const BELLHOLLOW_STATIONS = [
  { id: 'alchemy', name: 'Apothecary Bench', x: -23, z: 12, kind: 'alchemy' as const },
  { id: 'enchant', name: 'Square Font', x: 34, z: -12, kind: 'enchant' as const },
]

/** Climb ledge on the south-east fringe — flat pad so the grab test stays fair. */
/** Climb ledge on the south-east fringe — kept inside the rim so the grab pad stays fair. */
export const MANTLE_LEDGE = { x: 72, z: 42, w: 2.6, d: 2.6, h: 4.4 }
export const VAULT_CART = { x: 0, z: 64, w: 2.2, d: 1.3, h: 3.4 }

export const DISTRICTS = [
  { id: 'whisperwood', name: 'West Forest', x: -50, z: -50 },
  { id: 'crown', name: 'North Ridge', x: 15, z: -100 },
  { id: 'quarry', name: 'East Heights', x: 80, z: -50 },
  { id: 'cloister', name: "Hog's Head", x: -82, z: 15 },
  { id: 'market', name: 'Three Broomsticks', x: 15, z: 13 },
  { id: 'gardens', name: 'Village Square', x: 34, z: -11 },
  { id: 'farm', name: 'South Gate', x: 12, z: 55 },
  { id: 'mill', name: 'Honeydukes Road', x: 45, z: -10 },
]

export const ALIGN_POINTS = [
  { id: 'whisperwood', x: -48, z: -48 },
  { id: 'quarry', x: 78, z: -55 },
  { id: 'millbank', x: 40, z: 55 },
  { id: 'farm', x: -55, z: 40 },
  { id: 'north-bridge', x: 12, z: -38 },
  { id: 'west-bridge', x: -48, z: -18 },
  { id: 'ford', x: -70, z: 16 },
  { id: 'docks-bridge', x: -70, z: 16 },
  { id: 'square', x: 34, z: -11 },
  { id: 'inn-stair', x: 10.12, z: 8.8 },
  { id: 'inn-well', x: 3.5, z: 18 },
  { id: 'honeydukes', x: 40, z: -11.5 },
  { id: 'magic-neep', x: -45, z: -56 },
  { id: 'south-gate', x: 12, z: 54 },
]

function view(x: number, z: number, yaw: number, pitch = -0.06, y?: number) {
  return { x, y: y ?? groundY(x, z), z, yaw, pitch }
}

export const BELLHOLLOW_VIEWS: Record<string, { x: number; y?: number; z: number; yaw: number; pitch?: number }> = {}

export const PROBES = {
  // Inn west wall, north of the street door at z=13.
  stone: { x: 8.2, z: 10.2, y: 4 },
  // Freestanding glass panel east of the Magic Neep beds (bolt pass-through probe).
  glass: { x: -40, z: -56, y: 4 },
  gallery: { x: 11.05, z: 13.7, feet: 5.475 },
  // Mid-channel east of the north bridge deck.
  river: { x: 28, z: -44 },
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
  // Soft stone fade off the cobble ribbons — roads read as rocky pavement, not brown dirt.
  const nearBridgeApproach = BRIDGES.some(
    (b) => Math.hypot(x - b.x, z - b.z) < Math.max(b.w, b.d) / 2 + 5 && roadDist(x, z) < 3.8,
  )
  // Keep road splat onto bridge bank ends; only wipe the open wash mid-channel.
  const wet = riverDist(x, z) < RIVER_HALF + 0.35 && !onBridge(x, z) && !nearBridgeApproach
  // No road ribbon through the open wash — the bridge deck carries the crossing.
  const main = wet ? 0 : 1 - smooth(1.2, 5.6, roadDist(x, z))
  const lane = wet ? 0 : 1 - smooth(0.55, 2.9, alleyDist(x, z))
  const path = Math.max(main, lane * 0.95)
  const riverBank = 1 - smooth(RIVER_HALF + 0.35, 11, riverDist(x, z))
  const y = terrainSurfaceY(x, z)
  const farm = z > 72 && x < -28 ? 0.7 : 0
  let worn = 0
  for (const door of ENTRANCES) {
    const d = Math.hypot(x - door.x, z - door.z)
    if (d < 3.4) worn = Math.max(worn, 1 - smooth(0.6, 3.4, d))
  }
  const plaza = 1 - smooth(VILLAGE_SQUARE.r - 0.5, VILLAGE_SQUARE.r + 5, Math.hypot(x - VILLAGE_SQUARE.x, z - VILLAGE_SQUARE.z))
  const core = 1 - smooth(0.2, 6.5, villageCoreDist(x, z))
  // Dirt never wins on a road — village core + plaza stay rocky cobble.
  const onWay = Math.max(path, plaza, core)
  const dirt = wet
    ? 0
    : clamp(riverBank * 0.55 + farm * 0.5 + (y < 1.15 ? 0.35 : 0) + worn * 0.35, 0, 1) * (1 - onWay)
  const pave = wet ? 0 : Math.max(onWay, path, core)
  const grass = clamp((1 - Math.max(pave, onWay)) * (1 - dirt * 0.65), 0, 1)
  return [pave, grass, dirt]
}

export function propColor(kind: string): [number, number, number] {
  return KIND_RGB[kind] ?? [140, 140, 140]
}

export function sampleColor(x: number, z: number): [number, number, number] {
  if (onBridge(x, z)) return [168, 160, 148]
  for (const b of BUILDINGS) {
    if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) continue
    if (b.open) return [138, 132, 120]
    return b.roof === 'slate' ? [90, 98, 108] : [176, 78, 48]
  }
  if (lakeDist(x, z) < VILLAGE_LAKE.r - 0.2) return [46, 118, 168]
  if (riverDist(x, z) < RIVER_HALF) return [52, 124, 172]
  for (const mark of VILLAGE_LANDMARKS) {
    const r = mark.kind === 'fountain' ? 2.4 : mark.kind === 'hitch' ? 1.4 : 1.1
    if (Math.hypot(x - mark.x, z - mark.z) < r) {
      if (mark.kind === 'fountain') return [72, 140, 188]
      return [158, 152, 140]
    }
  }
  if (Math.hypot(x - VILLAGE_SQUARE.x, z - VILLAGE_SQUARE.z) < VILLAGE_SQUARE.r + 2) return [168, 158, 142]
  const y = groundY(x, z)
  // Roads + village core match rocky cobble (not brown dirt tracks).
  if (villageCoreDist(x, z) < 4 || roadDist(x, z) < 2.8 || alleyDist(x, z) < 1.5) return [168, 160, 148]
  if (y > 9) return [154, 152, 146]
  if (y < 1.1) return [122, 112, 78]
  // Forbidden Forest fringe north and northwest of the river.
  if (z < -70 || (x < -70 && z < -20)) return [52, 88, 48]
  // South-gate and west-lane orchards stay warmer grass.
  if (z > 70 && x < -20) return [186, 156, 62]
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
  const inn = BUILDINGS.find((b) => b.id === 'inn')!
  const gallery = inn.y + inn.storey
  // Freestanding glass next to the Magic Neep beds — the glass probe must not hit a solid.
  box('glass', PROBES.glass.x, groundY(PROBES.glass.x, PROBES.glass.z) + 1.5, PROBES.glass.z, 2.4, 1.8, 0.06)
  Object.assign(BELLHOLLOW_VIEWS, {
    forest: view(-50, -70, 2.4, -0.04),
    lodge: view(-45, -56, 0.4, -0.1),
    quarry: view(78, -55, 0.5, -0.08),
    ridge: view(-70, -55, 0.8, -0.12, terraced(-70, -55) + 3),
    market: view(5, 28, Math.PI, -0.03),
    inn: view(9.8, 12.6, 0.85, -0.08),
    'inn-owner': view(15.2, 13.15, -Math.PI / 2, -0.03),
    'inn-east': view(16.2, 13, Math.PI / 2, -0.02),
    'inn-room': view(11.5, 13.6, 1.2, -0.08, terraced(11.5, 13.6) + 3.125),
    gallery: view(10.4, 14.5, 0.4, -0.14, gallery),
    cloister: view(-78, 15, 0.2, -0.04),
    court: view(34, -8, Math.PI, -0.05),
    'cloister-south': view(-86, 26, Math.PI, -0.14),
    riverbank: view(20, -34, 0.55, -0.08),
    bridge: view(12, -38, Math.PI, -0.04),
    apothecary: view(-18, 12, Math.PI, -0.2),
    'apo-study': view(-23, 12, -2.7, -0.3, terraced(-23, 12) + 1.6),
    'apo-front': view(-14, 12, 0.9, -0.04),
    street: view(4, 18, -2.15, -0.02),
    // High Street pull-back — full east elevation (stone, door, bow, fascia). Concept 06.
    // Street 3/4 toward SE corner bow + mid fascia lettering.
    ollivanders: view(6.8, 15.8, -Math.PI / 2 + 0.55, 0.04),
    // Customer bay looking into counter + stuffed shelves (concept 07).
    'ollivanders-inside': view(-1.4, 13.35, -Math.PI / 2, -0.05),
    // Keeper strip looking east across counter to customer bay (concept 08).
    'ollivanders-counter': view(-4.35, 14.0, Math.PI / 2 - 0.15, -0.04),
    // Loft living floor — SW corner looking toward desk / mezzanine / east well.
    'ollivanders-loft': view(-5.9, 15.15, 0.55, -0.1, terraced(-5.9, 15.15) + 3.125),
    // High Street, facing west into Pippin's east green shopfront.
    pippin: view(3.2, 5.5, -Math.PI / 2, -0.06),
    greenhouse: view(-40, -56, 0.2, -0.08),
    farm: view(-55, 40, -2.4, -0.05),
    mill: view(40, 55, 0.65, -0.06),
    'farm-room': view(-55, 40, -0.45, -0.08),
    church: view(34, -12, Math.PI + 0.55, -0.02),
    barn: view(12, -46, Math.PI, -0.08),
    shop: view(-6, 14, 0.4, -0.08),
    threshold: view(5.5, 13, Math.PI / 2, -0.02),
    'shop-loft': view(-6, 14, 0.4, -0.02, terraced(-6, 14) + 1.6),
    'inn-loft': view(10.5, 12.0, 0.6, -0.04, terraced(10.5, 12) + 3.125),
    'inn-attic': view(10.6, 10.4, 0.4, -0.02, terraced(10.6, 10.4) + 6.25),
    nave: view(34, -12, 0.28, -0.05),
    bakery: view(15, -3, Math.PI, -0.1),
    workshop: view(15, -85, 2.75, -0.1),
    'north-door': view(15, 4, Math.PI, -0.04),
    'north-threshold': view(5, 2, Math.PI / 2, -0.06),
    'shop-balcony': view(6.2, 14, -Math.PI / 2, -0.04, terraced(5.5, 13) + 1.6),
    'shop-well': view(3.5, 18, -2.4, -0.35, terraced(3.5, 18) + 1.2),
    passage: view(12, -38, 0, 0.02),
    stair: view(10.1, 8.8, 0.7, 0.28, terraced(10.1, 8.8)),
    overview: view(15, 40, Math.PI, -0.35, 28),
    horizon: view(5, 40, Math.PI, -0.03),
    square: view(34, -8, Math.PI, -0.08),
    'magic-neep': view(-45, -56, 0.2, -0.06),
    honeydukes: view(40, -11.5, Math.PI / 2, -0.06),
    'ne-overlook': view(89.5, -49.5, -2.4, -0.12),
  })
  PROBES.stone.y = inn.y + 1.5
  PROBES.glass.y = groundY(PROBES.glass.x, PROBES.glass.z) + 1.5
  PROBES.gallery.feet = gallery
}

buildBridges()
buildVillage()
buildDressing()
finishViews()
// Terrain mesh keeps the river hole under bridges; decks are solids + groundY override.
bindTerrain(terrainSurfaceY)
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

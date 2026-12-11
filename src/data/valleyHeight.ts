/**
 * Procedural Bellhollow valley heightfield.
 *
 * Pipeline (analytic samples — no discrete erosion grid):
 *  1. Domain-warped FBM foothills, redistributed (pow) so mid-elevations fall into valleys
 *     (Red Blob Games: terrain-from-noise).
 *  2. Ridged FBM massifs on the flanks, masked away from the wash.
 *  3. Carve a valley trough along the authored river polyline (wash floor is sacred).
 *  4. Directed shelf lift: NE Honeydukes / north Dogweed climb; south gate is the mouth.
 *  5. Soft terraces on the lifted walls.
 *  6. Flank grit only.
 *
 * Gameplay street shelves and lot pads are layered on top in valley.ts.
 */
import { VILLAGE_LAKE, VILLAGE_RIVER } from './villageLayout'

const SEED = 9173
const FLOOR_Y = 2.25
const WASH_HALF = 14
const BANK_WIDTH = 20
const TERRACE_RISE = 1.25
const TERRACE_SOFT = 0.42
const ROLLING_RELIEF = 2.4
const RIDGE_RELIEF = 8.5
const DETAIL_RELIEF = 0.7

function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v))
}

function smooth(edge0: number, edge1: number, v: number) {
  const t = clamp((v - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

function hash2(ix: number, iz: number) {
  let n = (ix * 374761393 + iz * 668265263 + SEED * 1274126177) | 0
  n = (n ^ (n >>> 13)) * 1274126177
  n = n ^ (n >>> 16)
  return (n >>> 0) / 4294967295
}

function fade(t: number) {
  return t * t * t * (t * (t * 6 - 15) + 10)
}

function valueNoise(x: number, z: number) {
  const x0 = Math.floor(x)
  const z0 = Math.floor(z)
  const fx = fade(x - x0)
  const fz = fade(z - z0)
  const a = hash2(x0, z0)
  const b = hash2(x0 + 1, z0)
  const c = hash2(x0, z0 + 1)
  const d = hash2(x0 + 1, z0 + 1)
  const ab = a + (b - a) * fx
  const cd = c + (d - c) * fx
  return ab + (cd - ab) * fz
}

function fbm(x: number, z: number, octaves = 5) {
  let amp = 1
  let freq = 1
  let sum = 0
  let norm = 0
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(x * freq, z * freq)
    norm += amp
    amp *= 0.5
    freq *= 2
  }
  return sum / norm
}

function ridgedFbm(x: number, z: number, octaves = 4) {
  let amp = 1
  let freq = 1
  let sum = 0
  let norm = 0
  let weight = 1
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(valueNoise(x * freq, z * freq) * 2 - 1)
    const ridge = n * n * weight
    sum += amp * ridge
    norm += amp
    weight = clamp(ridge * 2, 0, 1)
    amp *= 0.5
    freq *= 2
  }
  return sum / norm
}

function domainWarp(x: number, z: number): [number, number] {
  const s = 0.011
  const wx = (fbm(x * s + 17.1, z * s - 9.4, 3) - 0.5) * 34
  const wz = (fbm(x * s - 41.2, z * s + 23.7, 3) - 0.5) * 34
  return [x + wx, z + wz]
}

function riverDistance(x: number, z: number) {
  let best = 999
  for (let i = 1; i < VILLAGE_RIVER.length; i++) {
    const ax = VILLAGE_RIVER[i - 1][0]
    const az = VILLAGE_RIVER[i - 1][1]
    const bx = VILLAGE_RIVER[i][0]
    const bz = VILLAGE_RIVER[i][1]
    const dx = bx - ax
    const dz = bz - az
    const len2 = dx * dx + dz * dz || 1
    const t = clamp(((x - ax) * dx + (z - az) * dz) / len2, 0, 1)
    best = Math.min(best, Math.hypot(x - (ax + dx * t), z - (az + dz * t)))
  }
  return best
}

function terrace(heightAboveFloor: number, amount = 0.78) {
  if (heightAboveFloor <= 0) return 0
  const band = heightAboveFloor / TERRACE_RISE
  const stepped = Math.floor(band) + smooth(0.5 - TERRACE_SOFT, 0.5 + TERRACE_SOFT, band - Math.floor(band))
  return heightAboveFloor * (1 - amount) + stepped * TERRACE_RISE * amount
}

/** Soft radial weight — wide amphitheatre shelves, not tiny bumps. */
function shelfDisc(x: number, z: number, cx: number, cz: number, r: number) {
  const d = Math.hypot(x - cx, z - cz)
  if (d >= r) return 0
  const t = 1 - d / r
  return t * t * (3 - 2 * t)
}

/**
 * Directed climb for the Hogsmeade amphitheatre:
 * one broad NE village terrace (square + Honeydukes + east shops), not a peaked hill;
 * north Dogweed higher; south mouth low.
 */
function shelfLift(x: number, z: number) {
  const northForest = smooth(8, 115, -z)
  // Wide, gentle NE shelf — square and its ring share one terrace ~2m above High Street.
  const plazaTerrace =
    shelfDisc(x, z, 34, -10, 40) * 0.55 +
    shelfDisc(x, z, 34, -20, 28) * 0.4 +
    shelfDisc(x, z, 46, -6, 22) * 0.25
  const eastHeights = shelfDisc(x, z, 92, -48, 42) + smooth(55, 120, x) * 0.35
  const westRim = shelfDisc(x, z, -88, -36, 40) + smooth(30, 120, -x) * 0.3
  const midStreet = shelfDisc(x, z, 12, 14, 18) * 0.25
  return (
    northForest * 8.5 +
    plazaTerrace * 4.0 +
    eastHeights * 5.0 +
    westRim * 3.8 +
    midStreet * 0.7
  )
}

/** South gate is the valley mouth — pull hard toward the wash, but spare the rim corners. */
function southPull(x: number, z: number) {
  return smooth(4, 62, z) * (1 - smooth(48, 105, Math.abs(x)) * 0.7)
}

export function valleyHeightAt(x: number, z: number) {
  const [wx, wz] = domainWarp(x, z)
  const nx = wx * 0.01
  const nz = wz * 0.01

  let rolling = fbm(nx, nz, 5)
  rolling = Math.pow(clamp(rolling * 1.1, 0, 1), 2.1)

  const ridge = ridgedFbm(nx * 0.9 + 3.1, nz * 0.9 - 1.7, 5)
  const dRiver = riverDistance(x, z)
  const flank = smooth(WASH_HALF + 2, WASH_HALF + BANK_WIDTH + 45, dRiver)
  const massifMask = clamp(
    flank * 0.5 + smooth(-10, -110, -z) * 0.6 + smooth(50, 120, x) * 0.55 + smooth(-30, -120, -x) * 0.45,
    0,
    1,
  )

  const washFloor = FLOOR_Y + (fbm(x * 0.018 + 8, z * 0.018 - 3, 2) - 0.5) * 0.35
  let h = washFloor + rolling * ROLLING_RELIEF + ridge * RIDGE_RELIEF * massifMask

  // Carve wash continuously: floor in the channel, full relief past the bank.
  const bankBlend = smooth(WASH_HALF, WASH_HALF + BANK_WIDTH, dRiver)
  h = washFloor + (h - washFloor) * bankBlend

  // Directed shelves + terraces outside the wet channel (fade in across the bank).
  const shelfFade = smooth(WASH_HALF * 0.7, WASH_HALF + 10, dRiver)
  if (shelfFade > 0.001) {
    const lift = shelfLift(x, z)
    const above = Math.max(0, h - washFloor) + lift
    h = washFloor + terrace(above, 0.68) * shelfFade + (h - washFloor) * (1 - shelfFade)
  }

  // South mouth compression — fade out toward the map rim so the fringe can climb.
  const rimDist = Math.max(Math.abs(x), Math.abs(z))
  const rimWeight = smooth(68, 114, rimDist)
  const pull = southPull(x, z) * (1 - rimWeight * 0.9)
  h = h * (1 - pull * 0.95) + washFloor * pull * 0.95

  // Flank grit.
  const grit = (fbm(wx * 0.085 + 5, wz * 0.085 - 2, 3) - 0.5) * 2
  h += grit * DETAIL_RELIEF * massifMask * (1 - pull)

  // Rim massifs — hills and broken ground on all four edges for cover and POIs.
  const rimNoise = ridgedFbm(nx * 1.15 + 9.2, nz * 1.15 - 4.4, 4)
  const rimRoll = fbm(nx * 1.5 - 2.1, nz * 1.5 + 5.3, 3)
  h += rimWeight * (7.5 + rimNoise * 12.0 + rimRoll * 4.2)
  const lip = Math.max(0, rimDist - 98)
  h += lip * 0.85
  // Extra rise at the NE spring peak — the river ends in a south lake, not a SW climb.
  const nePeak = 1 - clamp(Math.hypot(x - 108, z + 112) / 28, 0, 1)
  h += nePeak * nePeak * 7.5

  // Terminal lake basin: flatten rim massifs and sink a bowl the wash can empty into.
  const dLake = Math.hypot(x - VILLAGE_LAKE.x, z - VILLAGE_LAKE.z)
  const lakeFloor = FLOOR_Y - 0.85
  const lakeT = 1 - smooth(VILLAGE_LAKE.r * 0.55, VILLAGE_LAKE.r + 7, dLake)
  if (lakeT > 0.001) {
    h = h * (1 - lakeT) + lakeFloor * lakeT
  }

  return h
}

export const VALLEY_FLOOR_Y = FLOOR_Y
export const VALLEY_WASH_HALF = WASH_HALF

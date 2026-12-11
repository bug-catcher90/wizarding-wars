import { BUILDINGS, type Building, terrainSurfaceY, terrainWeights } from './valley'

type Vert = { x: number; y: number; z: number; w: [number, number, number] }

export type TerrainChunk = { positions: number[]; weights: number[]; indices: number[] }

function sample(x: number, z: number): Vert {
  return { x, y: terrainSurfaceY(x, z), z, w: terrainWeights(x, z) }
}

/** Enclosed footprints only. Open shells (every lot except the furnished inn) stay open. */
function hostOf(x: number, z: number): Building | undefined {
  return BUILDINGS.find((b) => !b.open && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1)
}

function projectOut(v: Vert): Vert {
  const host = hostOf(v.x, v.z)
  if (!host) return v
  const dl = v.x - host.x0
  const dr = host.x1 - v.x
  const dn = v.z - host.z0
  const ds = host.z1 - v.z
  const m = Math.min(dl, dr, dn, ds)
  if (m === dl) return sample(host.x0, v.z)
  if (m === dr) return sample(host.x1, v.z)
  if (m === dn) return sample(v.x, host.z0)
  return sample(v.x, host.z1)
}

function overlaps(x0: number, z0: number, x1: number, z1: number) {
  return BUILDINGS.some((b) => !b.open && x1 > b.x0 && x0 < b.x1 && z1 > b.z0 && z0 < b.z1)
}

/**
 * Drop quads that sit inside an enclosed footprint. Quads that straddle a wall
 * are split, and any vertex that still lands inside is moved to the wall line
 * so a triangle cannot cover the floor.
 */
function emitQuad(corners: [Vert, Vert, Vert, Vert], depth: number, out: Vert[][]) {
  const xs = corners.map((c) => c.x)
  const zs = corners.map((c) => c.z)
  const x0 = Math.min(...xs)
  const x1 = Math.max(...xs)
  const z0 = Math.min(...zs)
  const z1 = Math.max(...zs)
  const inside = corners.map((c) => hostOf(c.x, c.z))
  if (inside.every(Boolean)) return
  const straddles = inside.some(Boolean) || (depth < 3 && overlaps(x0, z0, x1, z1) && x1 - x0 > 0.2)
  if (straddles && depth < 3) {
    const mx = (corners[0].x + corners[1].x) / 2
    const mz = (corners[0].z + corners[2].z) / 2
    const mid = (a: Vert, b: Vert) => sample((a.x + b.x) / 2, (a.z + b.z) / 2)
    const c = (x: number, z: number) => sample(x, z)
    const [a, b, d, e] = corners
    const ab = mid(a, b)
    const de = mid(d, e)
    const ad = mid(a, d)
    const be = mid(b, e)
    const mm = c(mx, mz)
    emitQuad([a, ab, ad, mm], depth + 1, out)
    emitQuad([ab, b, mm, be], depth + 1, out)
    emitQuad([ad, mm, d, de], depth + 1, out)
    emitQuad([mm, be, de, e], depth + 1, out)
    return
  }
  if (inside.some(Boolean)) {
    out.push(corners.map((c, i) => (inside[i] ? projectOut(c) : c)) as Vert[])
    return
  }
  out.push(corners)
}

/** The terrain the renderer draws, with enclosed floors cut out. */
export function buildTerrainChunks(n = 108, div = 4): TerrainChunk[] {
  const chunks: TerrainChunk[] = []
  for (let cz = 0; cz < div; cz++) {
    for (let cx = 0; cx < div; cx++) {
      const x0 = Math.floor((cx * n) / div)
      const x1 = Math.floor(((cx + 1) * n) / div)
      const z0 = Math.floor((cz * n) / div)
      const z1 = Math.floor(((cz + 1) * n) / div)
      const quads: Vert[][] = []
      for (let iz = 0; iz < z1 - z0; iz++) {
        for (let ix = 0; ix < x1 - x0; ix++) {
          const at = (i: number, j: number) => {
            const x = -120 + ((x0 + ix + i) / n) * 240
            const z = -120 + ((z0 + iz + j) / n) * 240
            return sample(x, z)
          }
          emitQuad([at(0, 0), at(1, 0), at(0, 1), at(1, 1)], 0, quads)
        }
      }
      const positions: number[] = []
      const weights: number[] = []
      const indices: number[] = []
      const weld = new Map<string, number>()
      const add = (v: Vert) => {
        const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`
        const found = weld.get(key)
        if (found != null) return found
        const id = positions.length / 3
        weld.set(key, id)
        positions.push(v.x, v.y, v.z)
        weights.push(v.w[0], v.w[1], v.w[2])
        return id
      }
      for (const quad of quads) {
        const a = add(quad[0])
        const b = add(quad[1])
        const d = add(quad[2])
        const e = add(quad[3])
        if (a === b || d === e || a === d) continue
        indices.push(a, d, b, b, d, e)
      }
      chunks.push({ positions, weights, indices })
    }
  }
  return chunks
}

function bary(px: number, pz: number, ax: number, az: number, bx: number, bz: number, cx: number, cz: number) {
  const d = (bx - ax) * (cz - az) - (cx - ax) * (bz - az)
  if (Math.abs(d) < 1e-8) return null
  const u = ((px - ax) * (cz - az) - (cx - ax) * (pz - az)) / d
  const v = ((bx - ax) * (pz - az) - (px - ax) * (bz - az)) / d
  const w = 1 - u - v
  if (u < -0.002 || v < -0.002 || w < -0.002) return null
  return { u, v, w }
}

/** Highest rendered terrain at (x, z), or null when the mesh does not cover it. */
export function renderedTerrainY(x: number, z: number, chunks = buildTerrainChunks()): number | null {
  let best: number | null = null
  for (const chunk of chunks) {
    const p = chunk.positions
    for (let i = 0; i < chunk.indices.length; i += 3) {
      const ia = chunk.indices[i] * 3
      const ib = chunk.indices[i + 1] * 3
      const ic = chunk.indices[i + 2] * 3
      const hit = bary(x, z, p[ia], p[ia + 2], p[ib], p[ib + 2], p[ic], p[ic + 2])
      if (!hit) continue
      const y = p[ia + 1] * hit.w + p[ib + 1] * hit.u + p[ic + 1] * hit.v
      best = best == null ? y : Math.max(best, y)
    }
  }
  return best
}

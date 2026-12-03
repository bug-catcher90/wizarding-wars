import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  FrontSide,
  Matrix4,
  MeshPhysicalMaterial,
  Object3D,
  SkinnedMesh,
  Uint16BufferAttribute,
  Vector3,
  type Bone,
  type Texture,
} from 'three'
import type { WardrobeLoadout } from '../../data/wardrobe'
import { combatLoadout } from '../../data/wardrobe'
import { makeProfileCloth } from './gown'

/**
 * Layered outfit slots, inside → out.
 *
 * A body GLB must ship a naked `body` SkinnedMesh and a Mixamo-style skeleton.
 * Shirt / trousers / shoes may ride along as extra SkinnedMeshes on that same
 * skeleton (identity bindMatrix). Missing slots are filled by inflating the
 * body mesh and copying its skin weights, so later body shapes and garments
 * stay compatible as long as they share the bone names.
 *
 * Never call `mesh.bind(skeleton)` without the source bindMatrix — that
 * rebuilds inverse binds from the current pose and explodes every mesh on
 * the shared skeleton.
 */
export const OUTFIT_SLOTS = ['body', 'shoes', 'trousers', 'shirt', 'robe', 'headgear'] as const
export type OutfitSlot = (typeof OUTFIT_SLOTS)[number]

export type OutfitPart = OutfitSlot | 'hair' | 'eyes' | 'other'

export type OutfitColors = {
  hair: string
  skin?: string
  shirt: string
  trousers: string
  shoes: string
  robe: string
}

export type OutfitMaps = {
  cottonDiff?: Texture
  woolDiff?: Texture
  leatherDiff?: Texture
  fabricNor?: Texture
  fabricRough?: Texture
  leatherNor?: Texture
}

type BoneKind =
  | 'head'
  | 'neck'
  | 'spine'
  | 'shoulder'
  | 'arm'
  | 'forearm'
  | 'hand'
  | 'hip'
  | 'leg'
  | 'foot'
  | 'other'

const KIND_HAND: BoneKind[] = ['hand']
const KIND_FOOT: BoneKind[] = ['foot']

function classifyBone(name: string): BoneKind {
  const n = name.replace(/^mixamorig:?/i, '').toLowerCase()
  if (/eye|head|jaw/.test(n)) return 'head'
  if (/neck/.test(n)) return 'neck'
  if (/hand|finger|thumb/.test(n)) return 'hand'
  if (/foot|toe/.test(n)) return 'foot'
  if (/upleg|leg/.test(n)) return 'leg'
  if (/shoulder/.test(n)) return 'shoulder'
  if (/forearm/.test(n)) return 'forearm'
  if (/arm/.test(n)) return 'arm'
  if (/hip/.test(n)) return 'hip'
  if (/spine/.test(n)) return 'spine'
  return 'other'
}

export function classifyMesh(meshName: string): OutfitPart {
  const n = meshName.toLowerCase()
  if (/(eye|lash)/.test(n)) return 'eyes'
  if (/hair/.test(n)) return 'hair'
  if (/(shoes?|sneakers?)/.test(n)) return 'shoes'
  if (/(bottom|pants|trouser)/.test(n)) return 'trousers'
  if (/hoodie|^tops$/.test(n.trim())) return 'shirt'
  if (/shirt/.test(n)) return 'shirt'
  if (/^tops$/.test(n.trim()) || /(jacket|coat)/.test(n)) return 'shirt'
  if (/body|skin/.test(n)) return 'body'
  return 'other'
}

function isStreetHoodie(meshName: string) {
  return /^(tops|hoodie)$/i.test(meshName.trim())
}

function clothMaterial(
  color: string,
  maps: { diff?: Texture; nor?: Texture; rough?: Texture },
  sheen: number,
  open = false,
  zOffset = 0,
) {
  const sheenColor = new Color(color).lerp(new Color('#fff4d8'), 0.18)
  return new MeshPhysicalMaterial({
    color,
    map: maps.diff ?? null,
    normalMap: maps.nor ?? null,
    roughnessMap: maps.rough ?? null,
    roughness: 0.74,
    metalness: 0.02,
    sheen,
    sheenColor,
    sheenRoughness: 0.62,
    side: open ? DoubleSide : FrontSide,
    transparent: false,
    opacity: 1,
    depthWrite: true,
    envMapIntensity: 0.38,
    polygonOffset: zOffset !== 0,
    polygonOffsetFactor: zOffset,
    polygonOffsetUnits: zOffset,
  })
}

function skinMaterial(color: string) {
  return new MeshPhysicalMaterial({
    color,
    roughness: 0.56,
    metalness: 0.02,
    sheen: 0.12,
    sheenColor: new Color(color).lerp(new Color('#fff0e0'), 0.35),
    sheenRoughness: 0.7,
    side: DoubleSide,
    transparent: false,
    opacity: 1,
    envMapIntensity: 0.28,
  })
}

function replaceMaterial(mesh: SkinnedMesh, mat: MeshPhysicalMaterial) {
  mesh.material = mat
}

function tintMesh(mesh: SkinnedMesh, color: string, maps: OutfitMaps, part: OutfitPart) {
  if (part === 'shirt') {
    replaceMaterial(mesh, clothMaterial(color, { diff: maps.cottonDiff, nor: maps.fabricNor, rough: maps.fabricRough }, 0.22))
    return
  }
  if (part === 'trousers') {
    replaceMaterial(mesh, clothMaterial(color, { diff: maps.woolDiff, nor: maps.fabricNor, rough: maps.fabricRough }, 0.28))
    return
  }
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
  mats.forEach((raw, i) => {
    const mat = (raw as MeshPhysicalMaterial).clone()
    if (Array.isArray(mesh.material)) mesh.material[i] = mat
    else mesh.material = mat
    if (part === 'hair') {
      mat.color.set(color)
      return
    }
    if (part === 'body' && color) {
      replaceMaterial(mesh, skinMaterial(color))
      return
    }
    if (part === 'shoes') {
      mat.color.set(color)
      mat.map = maps.leatherDiff ?? mat.map
      mat.normalMap = maps.leatherNor ?? mat.normalMap
      mat.roughness = 0.48
      mat.metalness = 0.08
    }
  })
}

function skinnedMeshes(root: Object3D): SkinnedMesh[] {
  const list: SkinnedMesh[] = []
  root.traverse((o) => {
    const mesh = o as SkinnedMesh
    if (mesh.isSkinnedMesh) list.push(mesh)
  })
  return list
}

function findBody(root: Object3D): SkinnedMesh | null {
  let body: SkinnedMesh | null = null
  let verts = 0
  for (const mesh of skinnedMeshes(root)) {
    if (classifyMesh(mesh.name) !== 'body') continue
    const n = mesh.geometry.attributes.position?.count ?? 0
    if (n > verts) {
      verts = n
      body = mesh
    }
  }
  return body
}

function boneIndex(mesh: SkinnedMesh, kind: BoneKind): number {
  return mesh.skeleton.bones.findIndex((b) => classifyBone(b.name) === kind)
}

function boneIndexNamed(mesh: SkinnedMesh, re: RegExp): number {
  return mesh.skeleton.bones.findIndex((b) => re.test(b.name.replace(/^mixamorig:?/i, '')))
}

/**
 * Mixamo Body is a tank + head + arms. The tank's cap-sleeves are Head-weighted
 * at shoulder height, so Y-threshold keeps them. Keep only the skull and hands;
 * generated tubes replace the arms.
 */
function keepHeadAndArms(body: SkinnedMesh, dim: Dim) {
  body.geometry = body.geometry.clone()
  const geo = body.geometry
  const kinds = kindsFromGeo(geo, body.skeleton.bones)
  const pos = geo.attributes.position
  const skull = dim.minY + dim.h * 0.845
  filterTriangles(geo, (a, b, c) => {
    const keep = (i: number) => {
      const k = kinds[i]
      if (k === 'hand') return true
      if (k === 'head' && pos.getY(i) >= skull) return true
      return false
    }
    return (keep(a) ? 1 : 0) + (keep(b) ? 1 : 0) + (keep(c) ? 1 : 0) >= 2
  })
}

function primaryFromGeo(geo: BufferGeometry, i: number): number {
  const idx = geo.attributes.skinIndex
  const w = geo.attributes.skinWeight
  let best = 0
  let bestW = -1
  for (let k = 0; k < 4; k++) {
    const ww = w.getComponent(i, k)
    if (ww > bestW) {
      bestW = ww
      best = idx.getComponent(i, k)
    }
  }
  return best
}

function kindsFromGeo(geo: BufferGeometry, bones: Bone[]): BoneKind[] {
  const n = geo.attributes.position.count
  const kinds: BoneKind[] = new Array(n)
  for (let i = 0; i < n; i++) {
    kinds[i] = classifyBone(bones[primaryFromGeo(geo, i)]?.name ?? '')
  }
  return kinds
}

function mixSkin(geo: BufferGeometry, a: number, b: number) {
  const idx = geo.attributes.skinIndex
  const wt = geo.attributes.skinWeight
  const map = new Map<number, number>()
  for (const i of [a, b]) {
    for (let k = 0; k < 4; k++) {
      const bone = idx.getComponent(i, k)
      const w = wt.getComponent(i, k)
      map.set(bone, (map.get(bone) ?? 0) + w * 0.5)
    }
  }
  const top = [...map.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4)
  while (top.length < 4) top.push([0, 0])
  const sum = top.reduce((s, e) => s + e[1], 0) || 1
  return { ids: top.map((e) => e[0]), ws: top.map((e) => e[1] / sum) }
}

/** Mixamo body meshes spend most verts on the head. Subdivide garments so coats aren't faceted. */
function subdivideSkinned(geo: BufferGeometry, times: number) {
  for (let pass = 0; pass < times; pass++) {
    const pos = geo.attributes.position
    const nrm = geo.attributes.normal
    const uv = geo.attributes.uv
    const skinIndex = geo.attributes.skinIndex
    const skinWeight = geo.attributes.skinWeight
    const srcIdx = geo.index
    if (!srcIdx) return

    const positions: number[] = []
    const normals: number[] = []
    const uvs: number[] = []
    const sidx: number[] = []
    const swt: number[] = []
    const indices: number[] = []

    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i))
      if (nrm) normals.push(nrm.getX(i), nrm.getY(i), nrm.getZ(i))
      if (uv) uvs.push(uv.getX(i), uv.getY(i))
      sidx.push(skinIndex.getX(i), skinIndex.getY(i), skinIndex.getZ(i), skinIndex.getW(i))
      swt.push(skinWeight.getX(i), skinWeight.getY(i), skinWeight.getZ(i), skinWeight.getW(i))
    }

    const midCache = new Map<string, number>()
    const midpoint = (a: number, b: number) => {
      const key = a < b ? `${a}_${b}` : `${b}_${a}`
      const hit = midCache.get(key)
      if (hit !== undefined) return hit
      const i = positions.length / 3
      positions.push((pos.getX(a) + pos.getX(b)) * 0.5, (pos.getY(a) + pos.getY(b)) * 0.5, (pos.getZ(a) + pos.getZ(b)) * 0.5)
      if (nrm) {
        normals.push(nrm.getX(a) + nrm.getX(b), nrm.getY(a) + nrm.getY(b), nrm.getZ(a) + nrm.getZ(b))
      }
      if (uv) uvs.push((uv.getX(a) + uv.getX(b)) * 0.5, (uv.getY(a) + uv.getY(b)) * 0.5)
      const mixed = mixSkin(geo, a, b)
      sidx.push(...mixed.ids)
      swt.push(...mixed.ws)
      midCache.set(key, i)
      return i
    }

    for (let t = 0; t < srcIdx.count; t += 3) {
      const a = srcIdx.getX(t)
      const b = srcIdx.getX(t + 1)
      const c = srcIdx.getX(t + 2)
      const ab = midpoint(a, b)
      const bc = midpoint(b, c)
      const ca = midpoint(c, a)
      indices.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca)
    }

    geo.setAttribute('position', new Float32BufferAttribute(positions, 3))
    if (nrm) geo.setAttribute('normal', new Float32BufferAttribute(normals, 3))
    if (uv) geo.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
    geo.setAttribute('skinIndex', new Uint16BufferAttribute(sidx, 4))
    geo.setAttribute('skinWeight', new Float32BufferAttribute(swt, 4))
    geo.setIndex(indices)
    geo.computeVertexNormals()
  }
}

function heightOf(mesh: SkinnedMesh) {
  const pos = mesh.geometry.attributes.position
  let minY = Infinity
  let maxY = -Infinity
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    if (y < minY) minY = y
    if (y > maxY) maxY = y
  }
  return { minY, maxY, h: Math.max(0.01, maxY - minY) }
}

function filterTriangles(geo: BufferGeometry, keep: (a: number, b: number, c: number) => boolean) {
  const idx = geo.index
  const next: number[] = []
  if (idx) {
    for (let i = 0; i < idx.count; i += 3) {
      const a = idx.getX(i)
      const b = idx.getX(i + 1)
      const c = idx.getX(i + 2)
      if (keep(a, b, c)) next.push(a, b, c)
    }
  } else {
    const n = geo.attributes.position.count
    for (let i = 0; i < n; i += 3) {
      if (keep(i, i + 1, i + 2)) next.push(i, i + 1, i + 2)
    }
  }
  if (next.length < 9) return false
  geo.setIndex(next)
  return true
}

function votes(kinds: BoneKind[], a: number, b: number, c: number, set: BoneKind[]) {
  let n = 0
  if (set.includes(kinds[a])) n++
  if (set.includes(kinds[b])) n++
  if (set.includes(kinds[c])) n++
  return n
}

function lerpWeightsToBone(
  geo: BufferGeometry,
  i: number,
  boneIndex: number,
  t: number,
) {
  if (boneIndex < 0 || t <= 0) return
  const idx = geo.attributes.skinIndex
  const wt = geo.attributes.skinWeight
  const ids = [idx.getX(i), idx.getY(i), idx.getZ(i), idx.getW(i)]
  const ws = [wt.getX(i), wt.getY(i), wt.getZ(i), wt.getW(i)]
  for (let k = 0; k < 4; k++) ws[k] *= 1 - t
  let slot = ids.indexOf(boneIndex)
  if (slot < 0) {
    slot = 0
    for (let k = 1; k < 4; k++) if (ws[k] < ws[slot]) slot = k
    ids[slot] = boneIndex
    ws[slot] = 0
  }
  ws[slot] += t
  const sum = ws[0] + ws[1] + ws[2] + ws[3] || 1
  idx.setXYZW(i, ids[0], ids[1], ids[2], ids[3])
  wt.setXYZW(i, ws[0] / sum, ws[1] / sum, ws[2] / sum, ws[3] / sum)
}

type Dim = { minY: number; maxY: number; h: number }

type GarmentOpts = {
  name: string
  slot: string
  keep: (kind: BoneKind, y: number, h: Dim, x: number, z: number) => boolean
  inflate: (kind: BoneKind, y: number, h: Dim) => number
  openFront?: boolean
  /** Half-width of the front slit, as a fraction of sampled chest radius. */
  openScale?: number
  hangLegs?: number
  subdiv?: number
  keepHands?: boolean
  /** Scale torso XZ toward the spine so a street hoodie reads as a coat. */
  slimTorso?: number
}

function bindLike(source: SkinnedMesh, dest: SkinnedMesh) {
  dest.bindMode = source.bindMode
  dest.bind(source.skeleton, source.bindMatrix)
}

/** Bind an authored garment mesh to a body by copying the nearest body vertex's weights. */
export function copyNearestSkin(src: SkinnedMesh, dstGeo: BufferGeometry) {
  const sp = src.geometry.attributes.position
  const sidx = src.geometry.attributes.skinIndex
  const swt = src.geometry.attributes.skinWeight
  const kinds = kindsFromGeo(src.geometry, src.skeleton.bones)
  const dp = dstGeo.attributes.position
  const step = Math.max(0.08, heightOf(src).h * 0.04)
  const buckets = new Map<number, number[]>()
  for (let j = 0; j < sp.count; j++) {
    if (kinds[j] === 'head' || kinds[j] === 'hand') continue
    const key = Math.floor(sp.getY(j) / step)
    const arr = buckets.get(key)
    if (arr) arr.push(j)
    else buckets.set(key, [j])
  }
  const ids: number[] = []
  const ws: number[] = []
  for (let i = 0; i < dp.count; i++) {
    const x = dp.getX(i)
    const y = dp.getY(i)
    const z = dp.getZ(i)
    const key = Math.floor(y / step)
    let best = 0
    let bestD = Infinity
    for (let k = key - 2; k <= key + 2; k++) {
      const arr = buckets.get(k)
      if (!arr) continue
      for (const j of arr) {
        const dx = x - sp.getX(j)
        const dy = y - sp.getY(j)
        const dz = z - sp.getZ(j)
        const d = dx * dx + dy * dy + dz * dz
        if (d < bestD) {
          bestD = d
          best = j
        }
      }
    }
    ids.push(sidx.getX(best), sidx.getY(best), sidx.getZ(best), sidx.getW(best))
    ws.push(swt.getX(best), swt.getY(best), swt.getZ(best), swt.getW(best))
  }
  dstGeo.setAttribute('skinIndex', new Uint16BufferAttribute(ids, 4))
  dstGeo.setAttribute('skinWeight', new Float32BufferAttribute(ws, 4))
}

function percentileRadius(
  mesh: SkinnedMesh,
  kinds: BoneKind[],
  y0: number,
  y1: number,
  allow: BoneKind[],
  p = 0.8,
) {
  const pos = mesh.geometry.attributes.position
  const rs: number[] = []
  for (let i = 0; i < pos.count; i++) {
    if (!allow.includes(kinds[i])) continue
    const y = pos.getY(i)
    if (y < y0 || y > y1) continue
    const r = Math.hypot(pos.getX(i), pos.getZ(i))
    if (r > 1e-4) rs.push(r)
  }
  if (!rs.length) return 0
  rs.sort((a, b) => a - b)
  return rs[Math.min(rs.length - 1, Math.floor(rs.length * p))]
}

/** Chest/hip radius that ignores T-pose arm outliers. Mixamo Body has no thorax — use Tops/Shirt. */
function torsoBandRadius(mesh: SkinnedMesh, y0: number, y1: number, p = 0.82) {
  const pos = mesh.geometry.attributes.position
  const raw: number[] = []
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    if (y < y0 || y > y1) continue
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const r = Math.hypot(x, z)
    if (r < 1e-4) continue
    // T-pose arms stick out on X; keep the trunk.
    if (Math.abs(x) > Math.abs(z) * 2.4 + r * 0.15) continue
    raw.push(r)
  }
  if (raw.length < 8) {
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i)
      if (y < y0 || y > y1) continue
      const r = Math.hypot(pos.getX(i), pos.getZ(i))
      if (r > 1e-4) raw.push(r)
    }
  }
  if (!raw.length) return 0
  raw.sort((a, b) => a - b)
  const med = raw[Math.floor(raw.length * 0.5)]
  const tight = raw.filter((r) => r < med * 1.65)
  const use = tight.length >= 8 ? tight : raw
  return use[Math.min(use.length - 1, Math.floor(use.length * p))]
}

function bindGenerated(
  body: SkinnedMesh,
  geo: BufferGeometry,
  mat: MeshPhysicalMaterial,
  name: string,
  slot = 'robe',
) {
  const mesh = new SkinnedMesh(geo, mat)
  mesh.name = name
  mesh.userData.outfitSlot = slot
  mesh.userData.generatedOutfit = true
  mesh.frustumCulled = false
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.position.copy(body.position)
  mesh.quaternion.copy(body.quaternion)
  mesh.scale.copy(body.scale)
  body.parent?.add(mesh)
  bindLike(body, mesh)
  return mesh
}

function makeYTube(opts: {
  x: number
  yTop: number
  yBot: number
  rTop: number
  rBot: number
  capTop?: boolean
  capBot?: boolean
  segY?: number
  segPhi?: number
}) {
  const segY = opts.segY ?? 12
  const segPhi = opts.segPhi ?? 18
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY
    const y = opts.yTop + (opts.yBot - opts.yTop) * v
    const r = opts.rTop + (opts.rBot - opts.rTop) * v
    for (let ip = 0; ip <= segPhi; ip++) {
      const u = ip / segPhi
      const phi = u * Math.PI * 2
      positions.push(opts.x + Math.cos(phi) * r, y, Math.sin(phi) * r)
      uvs.push(u, 1 - v)
    }
  }
  const cols = segPhi + 1
  for (let iy = 0; iy < segY; iy++) {
    for (let ip = 0; ip < segPhi; ip++) {
      const a = iy * cols + ip
      const b = a + cols
      indices.push(a, b, a + 1, b, b + 1, a + 1)
    }
  }
  const ring = (iy: number) => iy * cols
  if (opts.capTop) {
    const c = positions.length / 3
    positions.push(opts.x, opts.yTop, 0)
    uvs.push(0.5, 1)
    for (let ip = 0; ip < segPhi; ip++) indices.push(c, ring(0) + ip + 1, ring(0) + ip)
  }
  if (opts.capBot) {
    const c = positions.length / 3
    positions.push(opts.x, opts.yBot, 0)
    uvs.push(0.5, 0)
    for (let ip = 0; ip < segPhi; ip++) indices.push(c, ring(segY) + ip, ring(segY) + ip + 1)
  }
  const geo = new BufferGeometry()
  geo.setIndex(indices)
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  geo.computeVertexNormals()
  return geo
}

function paintLegWeights(body: SkinnedMesh, geo: BufferGeometry, dim: Dim, sign: 1 | -1) {
  const hips = Math.max(0, boneIndex(body, 'hip'))
  const up = Math.max(0, boneIndexNamed(body, sign > 0 ? /LeftUpLeg/i : /RightUpLeg/i))
  const lo = Math.max(0, boneIndexNamed(body, sign > 0 ? /LeftLeg$/i : /RightLeg$/i))
  const foot = Math.max(0, boneIndexNamed(body, sign > 0 ? /LeftFoot/i : /RightFoot/i))
  const pos = geo.attributes.position
  const ids: number[] = []
  const ws: number[] = []
  for (let i = 0; i < pos.count; i++) {
    const t = (pos.getY(i) - dim.minY) / dim.h
    if (t > 0.42) {
      ids.push(up, hips, lo, foot)
      ws.push(0.62, 0.28, 0.1, 0)
    } else if (t > 0.28) {
      ids.push(up, lo, hips, foot)
      ws.push(0.7, 0.22, 0.08, 0)
    } else if (t > 0.12) {
      ids.push(lo, up, foot, hips)
      ws.push(0.68, 0.18, 0.1, 0.04)
    } else {
      ids.push(foot, lo, up, hips)
      ws.push(0.62, 0.28, 0.08, 0.02)
    }
  }
  geo.setAttribute('skinIndex', new Uint16BufferAttribute(ids, 4))
  geo.setAttribute('skinWeight', new Float32BufferAttribute(ws, 4))
  geo.computeVertexNormals()
}

function paintSolidBone(body: SkinnedMesh, geo: BufferGeometry, kind: BoneKind) {
  const b = Math.max(0, boneIndex(body, kind))
  const n = geo.attributes.position.count
  const ids: number[] = []
  const ws: number[] = []
  for (let i = 0; i < n; i++) {
    ids.push(b, 0, 0, 0)
    ws.push(1, 0, 0, 0)
  }
  geo.setAttribute('skinIndex', new Uint16BufferAttribute(ids, 4))
  geo.setAttribute('skinWeight', new Float32BufferAttribute(ws, 4))
}

function attachLathe(
  body: SkinnedMesh,
  mat: MeshPhysicalMaterial,
  name: string,
  slot: string,
  dim: Dim,
  profile: { y: number; r: number }[],
  chestT: number,
  hemT: number,
  phiStart = 0,
  phiLength = Math.PI * 2,
  folds = 0,
  foldAmt = 0,
  solid?: BoneKind,
) {
  const geo = makeProfileCloth({
    profile,
    phiStart,
    phiLength,
    folds,
    foldAmt,
    segY: 22,
    segPhi: 40,
  })
  if (solid) paintSolidBone(body, geo, solid)
  else paintSpineHipWeights(body, geo, dim, chestT, hemT)
  return bindGenerated(body, geo, mat, name, slot)
}

function paintSpineHipWeights(
  body: SkinnedMesh,
  geo: BufferGeometry,
  dim: { minY: number; h: number },
  chestT: number,
  hemT: number,
) {
  const y = (t: number) => dim.minY + dim.h * t
  const hips = Math.max(0, boneIndex(body, 'hip'))
  const spine2 = Math.max(0, boneIndexNamed(body, /^Spine2$/))
  const spine1 = Math.max(0, boneIndexNamed(body, /^Spine1$/))
  const spine = Math.max(0, boneIndexNamed(body, /^Spine$/))
  const pos = geo.attributes.position
  const ids: number[] = []
  const ws: number[] = []
  const chest = y(chestT)
  const hem = y(hemT)
  for (let i = 0; i < pos.count; i++) {
    const yy = pos.getY(i)
    if (yy >= chest) {
      ids.push(spine2, spine1, spine, hips)
      ws.push(0.5, 0.28, 0.16, 0.06)
    } else {
      const t = Math.min(1, (chest - yy) / Math.max(0.01, chest - hem))
      ids.push(hips, spine, spine1, spine2)
      ws.push(0.58 + 0.34 * t, 0.22 - 0.12 * t, 0.12 - 0.1 * t, 0.08 - 0.08 * t)
    }
  }
  geo.setAttribute('skinIndex', new Uint16BufferAttribute(ids, 4))
  geo.setAttribute('skinWeight', new Float32BufferAttribute(ws, 4))
  geo.computeVertexNormals()
}

function yAt(dim: Dim, t: number) {
  return dim.minY + dim.h * t
}

const _bindBone = new Matrix4()

function bindBonePos(body: SkinnedMesh, re: RegExp): { i: number; p: Vector3 } | null {
  const i = boneIndexNamed(body, re)
  if (i < 0) return null
  const p = new Vector3().setFromMatrixPosition(_bindBone.copy(body.skeleton.boneInverses[i]).invert())
  return { i, p }
}

function tubeAlong(points: Vector3[], boneIds: number[], r0: number, r1: number, segPhi = 16) {
  const n = points.length
  const positions: number[] = []
  const uvs: number[] = []
  const ids: number[] = []
  const ws: number[] = []
  const indices: number[] = []
  const tangents: Vector3[] = []
  for (let i = 0; i < n; i++) {
    const a = points[Math.max(0, i - 1)]
    const b = points[Math.min(n - 1, i + 1)]
    const t = b.clone().sub(a)
    if (t.lengthSq() < 1e-8) t.set(1, 0, 0)
    tangents.push(t.normalize())
  }
  let N = new Vector3(0, 1, 0)
  for (let i = 0; i < n; i++) {
    const T = tangents[i]
    if (Math.abs(T.dot(N)) > 0.92) N = Math.abs(T.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0)
    const B = new Vector3().crossVectors(T, N).normalize()
    N = new Vector3().crossVectors(B, T).normalize()
    const r = r0 + (r1 - r0) * (n === 1 ? 0 : i / (n - 1))
    for (let ip = 0; ip <= segPhi; ip++) {
      const u = ip / segPhi
      const ang = u * Math.PI * 2
      const c = Math.cos(ang)
      const s = Math.sin(ang)
      positions.push(
        points[i].x + (N.x * c + B.x * s) * r,
        points[i].y + (N.y * c + B.y * s) * r,
        points[i].z + (N.z * c + B.z * s) * r,
      )
      uvs.push(u, 1 - i / Math.max(1, n - 1))
      const next = boneIds[Math.min(n - 1, i + 1)]
      const prev = boneIds[Math.max(0, i - 1)]
      ids.push(boneIds[i], next, prev, boneIds[0])
      ws.push(0.7, 0.2, 0.1, 0)
    }
  }
  const cols = segPhi + 1
  for (let iy = 0; iy < n - 1; iy++) {
    for (let ip = 0; ip < segPhi; ip++) {
      const a = iy * cols + ip
      const b = a + cols
      indices.push(a, b, a + 1, b, b + 1, a + 1)
    }
  }
  const geo = new BufferGeometry()
  geo.setIndex(indices)
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  geo.setAttribute('skinIndex', new Uint16BufferAttribute(ids, 4))
  geo.setAttribute('skinWeight', new Float32BufferAttribute(ws, 4))
  geo.computeVertexNormals()
  return geo
}

function attachLimbTubes(
  body: SkinnedMesh,
  mat: MeshPhysicalMaterial,
  name: string,
  slot: string,
  rSh: number,
  rWr: number,
  fromJoint: 0 | 1,
  distal: 'arm' | 'fore' | 'hand',
) {
  const end = distal === 'arm' ? 1 : distal === 'fore' ? 2 : 3
  for (const sign of [1, -1] as const) {
    const side = sign > 0 ? 'Left' : 'Right'
    const regs = [
      new RegExp(`^${side}Shoulder$`, 'i'),
      new RegExp(`^${side}Arm$`, 'i'),
      new RegExp(`^${side}ForeArm$`, 'i'),
      new RegExp(`^${side}Hand$`, 'i'),
    ]
    const pts: Vector3[] = []
    const bids: number[] = []
    for (let j = fromJoint; j <= end; j++) {
      const hit = bindBonePos(body, regs[j])
      if (!hit) continue
      pts.push(hit.p)
      bids.push(hit.i)
    }
    if (pts.length < 2) continue
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i]
      const b = pts[i + 1]
      const dir = b.clone().sub(a)
      const len = dir.length() || 0.01
      dir.multiplyScalar(1 / len)
      const overlap = len * 0.28
      const back = i === 0 ? len * 0.28 : overlap
      const p0 = a.clone().addScaledVector(dir, -back)
      const p1 = b.clone().addScaledVector(dir, overlap)
      const mid = p0.clone().lerp(p1, 0.5)
      const t0 = i / Math.max(1, pts.length - 1)
      const t1 = (i + 1) / Math.max(1, pts.length - 1)
      const r0 = rSh + (rWr - rSh) * t0
      const r1 = rSh + (rWr - rSh) * t1
      const geo = tubeAlong([p0, mid, p1], [bids[i], bids[i], bids[i]], r0, r1, 14)
      bindGenerated(body, geo, mat.clone(), `${name}${side}${i}`, slot)
    }
  }
}

/**
 * Open coat: back yoke (armholes), hanging skirt, sleeves along the arm bones.
 */
function attachFittedCoat(body: SkinnedMesh, mat: MeshPhysicalMaterial, dim: Dim) {
  const y = (t: number) => yAt(dim, t)
  const chestR = dim.h * 0.1
  const waistR = dim.h * 0.09
  const hipR = dim.h * 0.105
  attachLathe(
    body,
    mat,
    'OutfitRobeYoke',
    'robe',
    dim,
    [
      { y: y(0.8), r: chestR * 0.7 },
      { y: y(0.74), r: chestR * 0.95 },
      { y: y(0.64), r: chestR },
    ],
    0.74,
    0.64,
    Math.PI + 0.2,
    Math.PI - 0.4,
    0,
    0,
  )
  attachLathe(
    body,
    mat,
    'OutfitRobeCoat',
    'robe',
    dim,
    [
      { y: y(0.64), r: chestR },
      { y: y(0.54), r: waistR },
      { y: y(0.42), r: hipR },
      { y: y(0.22), r: hipR * 1.08 },
      { y: y(0.06), r: hipR * 1.14 },
      { y: y(0.012), r: hipR * 1.18 },
    ],
    0.58,
    0.018,
    Math.PI / 2 + 0.34,
    Math.PI * 2 - 0.68,
    5,
    dim.h * 0.005,
  )
  attachLimbTubes(body, mat, 'OutfitRobeSleeve', 'robe', dim.h * 0.032, dim.h * 0.019, 1, 'hand')
}

function skullY(dim: { minY: number; h: number }) {
  return dim.minY + dim.h * 0.80
}

function isSkullVert(kind: BoneKind, y: number, dim: { minY: number; h: number }) {
  return kind === 'head' && y > skullY(dim)
}

function makeGarment(source: SkinnedMesh, mat: MeshPhysicalMaterial, opts: GarmentOpts): SkinnedMesh | null {
  const geo = source.geometry.clone()
  if (!geo.index) geo.setIndex([...Array(geo.attributes.position.count).keys()])
  geo.computeVertexNormals()
  const bones = source.skeleton.bones
  const dim = heightOf(source)
  let kinds = kindsFromGeo(geo, bones)

  const firstKeep = filterTriangles(geo, (a, b, c) => {
    const pos = geo.attributes.position
    const skull = (i: number) => isSkullVert(kinds[i], pos.getY(i), dim)
    if ((skull(a) ? 1 : 0) + (skull(b) ? 1 : 0) + (skull(c) ? 1 : 0) >= 2) return false
    if (!opts.keepHands && votes(kinds, a, b, c, KIND_HAND) >= 2) return false
    if (votes(kinds, a, b, c, KIND_FOOT) >= 2) return false
    const kept = (i: number) => opts.keep(kinds[i], pos.getY(i), dim, pos.getX(i), pos.getZ(i))
    return (kept(a) ? 1 : 0) + (kept(b) ? 1 : 0) + (kept(c) ? 1 : 0) >= 2
  })
  if (!firstKeep) {
    geo.dispose()
    return null
  }

  if (opts.subdiv) subdivideSkinned(geo, opts.subdiv)
  kinds = kindsFromGeo(geo, bones)

  const pos = geo.attributes.position
  const nrm = geo.attributes.normal
  const hips = boneIndex(source, 'hip')
  const slim = opts.slimTorso && opts.slimTorso !== 1 ? opts.slimTorso : 0
  for (let i = 0; i < pos.count; i++) {
    const kind = kinds[i]
    if (!opts.keep(kind, pos.getY(i), dim, pos.getX(i), pos.getZ(i))) continue
    if (slim && kind !== 'arm' && kind !== 'hand' && kind !== 'shoulder') {
      pos.setX(i, pos.getX(i) * slim)
      pos.setZ(i, pos.getZ(i) * slim)
    }
    const amt = opts.inflate(kind, pos.getY(i), dim)
    if (amt === 0) continue
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    if (kind === 'leg' || kind === 'hip' || kind === 'foot') {
      const r = Math.hypot(x, z) || 0.0001
      const flare = kind === 'leg' ? amt : amt * 0.65
      pos.setXYZ(i, x + (x / r) * flare, y, z + (z / r) * flare)
    } else {
      pos.setXYZ(i, x + nrm.getX(i) * amt, y + nrm.getY(i) * amt * 0.22, z + nrm.getZ(i) * amt)
    }
    if (opts.hangLegs && (kind === 'leg' || kind === 'foot')) {
      lerpWeightsToBone(geo, i, hips, opts.hangLegs)
    }
  }

  if (opts.openFront) {
    const chestR =
      torsoBandRadius(source, dim.minY + dim.h * 0.28, dim.minY + dim.h * 0.72, 0.8) ||
      percentileRadius(
        source,
        kinds,
        dim.minY + dim.h * 0.28,
        dim.minY + dim.h * 0.72,
        ['spine', 'neck', 'hip', 'shoulder'],
        0.78,
      )
    const scale = opts.openScale ?? 0.36
    const openX = Math.max((chestR || dim.h * 0.08) * scale, dim.h * 0.02)
    const inWedge = (i: number) => {
      const kind = kinds[i]
      if (kind === 'arm' || kind === 'hand' || kind === 'shoulder' || kind === 'leg' || kind === 'foot') return false
      return pos.getZ(i) > 0 && Math.abs(pos.getX(i)) < openX
    }
    // Drop only triangles fully inside the slit, then peel leftover verts to the edge
    // so the opening is a clean vertical rather than a sawtooth.
    filterTriangles(geo, (a, b, c) => !(inWedge(a) && inWedge(b) && inWedge(c)))
    for (let i = 0; i < pos.count; i++) {
      if (!inWedge(i)) continue
      const x = pos.getX(i)
      const side = x >= 0 ? 1 : -1
      pos.setX(i, side * openX)
      pos.setZ(i, pos.getZ(i) * 0.22)
    }
  }

  geo.computeVertexNormals()
  const mesh = new SkinnedMesh(geo, mat)
  mesh.name = opts.name
  mesh.userData.outfitSlot = opts.slot
  mesh.userData.generatedOutfit = true
  mesh.frustumCulled = false
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.position.copy(source.position)
  mesh.quaternion.copy(source.quaternion)
  mesh.scale.copy(source.scale)
  source.parent?.add(mesh)
  bindLike(source, mesh)
  return mesh
}

function removeGenerated(root: Object3D) {
  const drop: Object3D[] = []
  root.traverse((o) => {
    if (o.userData.generatedOutfit) drop.push(o)
  })
  for (const o of drop) {
    o.parent?.remove(o)
    const mesh = o as SkinnedMesh
    if (mesh.isSkinnedMesh) {
      mesh.geometry.dispose()
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      mats.forEach((m) => m.dispose())
    }
  }
}

/** Dress a cloned Mixamo (or compatible) figure into the layered outfit slots. */
export function dressOutfit(
  root: Object3D,
  colors: OutfitColors,
  maps: OutfitMaps,
  loadout: WardrobeLoadout = combatLoadout(false),
) {
  removeGenerated(root)
  const body = findBody(root)
  const bySlot: Partial<Record<OutfitPart, SkinnedMesh>> = {}

  for (const mesh of skinnedMeshes(root)) {
    mesh.frustumCulled = false
    mesh.castShadow = true
    mesh.receiveShadow = true
    const part = classifyMesh(mesh.name)
    mesh.userData.outfitSlot = part
    bySlot[part] = mesh
    if (part === 'hair') tintMesh(mesh, colors.hair, maps, part)
    else if (part === 'body') {
      mesh.visible = true
      tintMesh(mesh, colors.skin ?? '#c4a07a', maps, part)
    } else if (part === 'shirt') tintMesh(mesh, colors.shirt, maps, part)
    else if (part === 'trousers') tintMesh(mesh, colors.trousers, maps, part)
    else if (part === 'shoes') tintMesh(mesh, colors.shoes, maps, part)
  }

  if (!body) return

  const dim = heightOf(body)
  const y = (t: number) => yAt(dim, t)
  const wantOutfit = Boolean(loadout.outfit)
  const wantRobes = Boolean(loadout.robes)
  const wantShoes = Boolean(loadout.shoes)
  const wantGloves = Boolean(loadout.handwear)
  const skin = colors.skin ?? '#c4a07a'
  keepHeadAndArms(body, dim)
  const shirtMesh = bySlot.shirt
  const trousersMesh = bySlot.trousers
  const shoesMesh = bySlot.shoes

  // Anatomical radii in Mixamo bind units. Hoodie/shorts samples balloon into barrels.
  const neckR = dim.h * 0.046
  const chestR = dim.h * 0.09
  const waistR = dim.h * 0.076
  const hipR = dim.h * 0.09
  const hipOff = dim.h * 0.052
  const thighR = dim.h * 0.034
  const ankleR = dim.h * 0.018

  attachLathe(
    body,
    skinMaterial(skin),
    'OutfitSkinTorso',
    'body',
    dim,
    [
      { y: y(0.855), r: neckR * 0.88 },
      { y: y(0.82), r: neckR * 1.15 },
      { y: y(0.78), r: chestR * 1.18 },
      { y: y(0.72), r: chestR * 1.02 },
      { y: y(0.64), r: chestR },
      { y: y(0.54), r: waistR },
      { y: y(0.49), r: hipR * 0.96 },
    ],
    0.64,
    0.49,
  )
  attachLimbTubes(body, skinMaterial(skin), 'OutfitSkinArm', 'body', dim.h * 0.03, dim.h * 0.02, 1, 'hand')
  if (!wantOutfit) {
    attachLathe(
      body,
      skinMaterial(skin),
      'OutfitSkinPelvis',
      'body',
      dim,
      [
        { y: y(0.5), r: hipR * 0.96 },
        { y: y(0.46), r: hipR * 0.88 },
        { y: y(0.43), r: hipR * 0.5 },
        { y: y(0.41), r: hipR * 0.22 },
      ],
      0.5,
      0.42,
    )
  }
  for (const sign of [1, -1] as const) {
    const geo = makeYTube({
      x: sign * hipOff,
      yTop: y(0.5),
      yBot: y(0.05),
      rTop: thighR,
      rBot: ankleR,
      capTop: true,
      segY: 16,
      segPhi: 18,
    })
    paintLegWeights(body, geo, dim, sign)
    bindGenerated(body, geo, skinMaterial(skin), sign > 0 ? 'OutfitSkinLegL' : 'OutfitSkinLegR', 'body')
  }

  if (!wantOutfit) {
    attachLathe(
      body,
      clothMaterial('#2a1814', {}, 0.08, true, -1),
      'OutfitUnderwear',
      'body',
      dim,
      [
        { y: y(0.5), r: hipR * 1.04 },
        { y: y(0.46), r: hipR * 1.0 },
        { y: y(0.43), r: hipR * 0.55 },
        { y: y(0.41), r: hipR * 0.22 },
      ],
      0.5,
      0.42,
      0,
      Math.PI * 2,
      0,
      0,
      'hip',
    )
  }

  if (shirtMesh) shirtMesh.visible = false
  if (wantOutfit) {
    const nativeShirt = shirtMesh && !isStreetHoodie(shirtMesh.name)
    if (nativeShirt && shirtMesh) {
      shirtMesh.visible = true
    } else {
      attachLathe(
        body,
        clothMaterial(colors.shirt, {}, 0.2, true, -1),
        'OutfitShirt',
        'shirt',
        dim,
        [
          { y: y(0.82), r: neckR * 1.22 },
          { y: y(0.78), r: chestR * 1.22 },
          { y: y(0.7), r: chestR * 1.08 },
          { y: y(0.62), r: chestR * 1.06 },
          { y: y(0.54), r: waistR * 1.12 },
          { y: y(0.5), r: waistR * 1.14 },
        ],
        0.64,
        0.5,
      )
      attachLimbTubes(
        body,
        clothMaterial(colors.shirt, {}, 0.2, true, -1),
        'OutfitShirtSleeve',
        'shirt',
        dim.h * 0.031,
        dim.h * 0.026,
        1,
        'fore',
      )
    }
  }

  if (trousersMesh) trousersMesh.visible = false
  if (wantOutfit) {
    const longPants = trousersMesh && heightOf(trousersMesh).minY < y(0.12)
    if (longPants && trousersMesh) {
      trousersMesh.visible = true
    } else {
      const tMat = clothMaterial(colors.trousers, {}, 0.18, true, -2)
      attachLathe(
        body,
        tMat,
        'OutfitTrouserHip',
        'trousers',
        dim,
        [
          { y: y(0.55), r: hipR * 1.14 },
          { y: y(0.5), r: hipR * 1.12 },
          { y: y(0.45), r: hipR * 0.7 },
          { y: y(0.4), r: hipR * 0.28 },
        ],
        0.52,
        0.4,
        0,
        Math.PI * 2,
        0,
        0,
        'hip',
      )
      for (const sign of [1, -1] as const) {
        const geo = makeYTube({
          x: sign * hipOff,
          yTop: y(0.52),
          yBot: y(0.04),
          rTop: thighR * 1.32,
          rBot: ankleR * 1.35,
          capTop: true,
          segY: 16,
          segPhi: 18,
        })
        paintLegWeights(body, geo, dim, sign)
        bindGenerated(body, geo, tMat.clone(), sign > 0 ? 'OutfitTrouserLegL' : 'OutfitTrouserLegR', 'trousers')
      }
    }
  }

  if (shoesMesh) {
    shoesMesh.visible = true
    if (wantShoes) tintMesh(shoesMesh, colors.shoes, maps, 'shoes')
    else replaceMaterial(shoesMesh, skinMaterial(skin))
  }

  if (wantGloves) {
    makeGarment(body, clothMaterial('#2a1810', { diff: maps.leatherDiff, nor: maps.leatherNor }, 0.08), {
      name: 'OutfitGloves',
      slot: 'handwear',
      keep: (kind) => kind === 'hand',
      inflate: () => 0.007 * dim.h,
      keepHands: true,
    })
  }

  if (wantRobes) {
    const robeMat = clothMaterial(colors.robe, {}, 0.22, true, -3)
    attachFittedCoat(body, robeMat, dim)
  }
}

export function slotMesh(root: Object3D, slot: OutfitSlot): Object3D | null {
  let found: Object3D | null = null
  root.traverse((o) => {
    if (o.userData.outfitSlot === slot && o.visible) found = o
  })
  return found
}

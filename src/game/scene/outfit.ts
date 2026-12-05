import {
  Box3,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  FrontSide,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  Object3D,
  Quaternion,
  SkinnedMesh,
  SphereGeometry,
  Uint16BufferAttribute,
  Vector3,
  type Bone,
  type Texture,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { WardrobeLoadout } from '../../data/wardrobe'
import { combatLoadout } from '../../data/wardrobe'
import { normalizeBoneName } from './mixamoRig'
import type { ClothesKit } from './clothesKit'
import { makeProfileCloth } from './gown'

/**
 * Layered outfit on a complete human body (MakeHuman hm08, Mixamo-rigged).
 *
 * Layer 1: the nude body, hair and eyebrows (always on).
 * Layer 2: authored clothes except robes (shirt, trousers, shoes, gloves).
 * Layer 3: robes / open coat.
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

export function isStreetHoodie(meshName: string) {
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
    roughness: 0.78,
    metalness: 0,
    sheen,
    sheenColor,
    sheenRoughness: 0.7,
    side: open ? DoubleSide : FrontSide,
    transparent: false,
    opacity: 1,
    depthWrite: true,
    envMapIntensity: 0.22,
    specularIntensity: 0.2,
    polygonOffset: zOffset !== 0,
    polygonOffsetFactor: zOffset,
    polygonOffsetUnits: zOffset,
  })
}

export function robeMaterial(color: string, maps: OutfitMaps, zOffset = -3) {
  return new MeshPhysicalMaterial({
    color,
    map: maps.woolDiff ?? null,
    normalMap: maps.fabricNor ?? null,
    roughnessMap: maps.fabricRough ?? null,
    roughness: 0.94,
    metalness: 0,
    sheen: 0.38,
    sheenColor: new Color(color).lerp(new Color('#b08968'), 0.22),
    sheenRoughness: 0.96,
    side: DoubleSide,
    transparent: false,
    opacity: 1,
    depthWrite: true,
    envMapIntensity: 0.04,
    specularIntensity: 0.05,
    clearcoat: 0,
    polygonOffset: true,
    polygonOffsetFactor: zOffset,
    polygonOffsetUnits: zOffset,
  })
}

function skinMaterial(color: string) {
  return new MeshPhysicalMaterial({
    color,
    roughness: 0.62,
    metalness: 0.02,
    sheen: 0.08,
    sheenColor: new Color(color).lerp(new Color('#fff0e0'), 0.35),
    sheenRoughness: 0.78,
    side: FrontSide,
    transparent: false,
    opacity: 1,
    envMapIntensity: 0.22,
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
      mat.color.lerp(new Color(color), 0.35)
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
 * Mixamo Body is a textured tank + a real head, arms and calves.
 * Drop the tank (Head-weighted cloth on the chest). Keep the human bits.
 */
export function keepOrganicLimbs(body: SkinnedMesh, dim: Dim, dropLegs: boolean) {
  body.geometry = body.geometry.clone()
  const geo = body.geometry
  const kinds = kindsFromGeo(geo, body.skeleton.bones)
  const pos = geo.attributes.position
  filterTriangles(geo, (a, b, c) => {
    const keep = (i: number) => {
      const k = kinds[i]
      if (k === 'hand' || k === 'forearm' || k === 'neck' || k === 'arm' || k === 'shoulder') return true
      if (k === 'spine' || k === 'hip') return true
      if (k === 'head' && pos.getY(i) >= dim.minY + dim.h * 0.845) return true
      if (!dropLegs && k === 'leg') return true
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

/** Soften the Spine2/Shoulder weight cliff that folds into a shelf when Mixamo idle contracts the traps. */
export function blendThoracicSkin(root: Object3D) {
  const body = findBody(root)
  if (!body) return
  const bones = body.skeleton.bones
  const spine1 = bones.findIndex((b) => /Spine1$/.test(b.name))
  const spine2 = bones.findIndex((b) => /Spine2$/.test(b.name))
  const lSh = bones.findIndex((b) => /LeftShoulder$/.test(b.name))
  const rSh = bones.findIndex((b) => /RightShoulder$/.test(b.name))
  if (spine2 < 0) return
  const geo = body.geometry
  const pos = geo.attributes.position
  const idx = geo.attributes.skinIndex
  const wt = geo.attributes.skinWeight
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    if (y < 1.16 || y > 1.5 || z > 0.04) continue
    const map = new Map<number, number>()
    for (let k = 0; k < 4; k++) {
      const id = idx.getComponent(i, k)
      const w = wt.getComponent(i, k)
      if (w > 0) map.set(id, (map.get(id) ?? 0) + w)
    }
    const s2 = map.get(spine2) ?? 0
    const sid = x < 0 ? lSh : rSh
    const sh = sid >= 0 ? (map.get(sid) ?? 0) : 0
    if (sid >= 0 && s2 > 0.08 && z < 0.02) {
      const band = Math.sin(Math.min(1, Math.max(0, (y - 1.18) / 0.3)) * Math.PI)
      const side = smoothstep(0.08, 0.16, Math.abs(x))
      const leak = s2 * 0.28 * band * side
      map.set(spine2, s2 - leak)
      map.set(sid, sh + leak)
    }
    if (spine1 >= 0 && y < 1.38) {
      const s1 = map.get(spine1) ?? 0
      const pool = s1 + (map.get(spine2) ?? 0)
      if (pool > 0.12) {
        const t = smoothstep(1.16, 1.38, y)
        map.set(spine1, pool * (1 - t))
        map.set(spine2, pool * t)
      }
    }
    writeSkin(idx, wt, i, map)
  }
  idx.needsUpdate = true
  wt.needsUpdate = true
}

/**
 * MakeHuman paints the deltoid almost entirely on the humerus, so a raised
 * arm rips the cap off the torso and leaves a wedge. Share the cap with the
 * clavicle (and a little Spine2 on the trap) the way Mixamo bodies are painted.
 * Must run in the current bind pose — uses distance to the Arm joint.
 */
export function blendDeltoidSkin(root: Object3D) {
  const body = findBody(root)
  if (!body) return
  body.updateMatrixWorld(true)
  const bones = body.skeleton.bones
  const spine2 = bones.findIndex((b) => /Spine2$/.test(b.name))
  const pairs: [number, number][] = [
    [bones.findIndex((b) => /LeftArm$/.test(b.name)), bones.findIndex((b) => /LeftShoulder$/.test(b.name))],
    [bones.findIndex((b) => /RightArm$/.test(b.name)), bones.findIndex((b) => /RightShoulder$/.test(b.name))],
  ]
  const geo = body.geometry
  const pos = geo.attributes.position
  const idx = geo.attributes.skinIndex
  const wt = geo.attributes.skinWeight
  const v = new Vector3()
  const armP = new Vector3()
  const mw = body.matrixWorld

  for (const [armId, shId] of pairs) {
    if (armId < 0 || shId < 0) continue
    bones[armId].getWorldPosition(armP)
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mw)
      const dArm = v.distanceTo(armP)
      if (dArm > 0.18) continue
      const map = new Map<number, number>()
      for (let k = 0; k < 4; k++) {
        const id = idx.getComponent(i, k)
        const w = wt.getComponent(i, k)
        if (w > 0) map.set(id, (map.get(id) ?? 0) + w)
      }
      const armW = map.get(armId) ?? 0
      if (armW < 0.16) continue
      const fall = 1 - smoothstep(0.03, 0.175, dArm)
      const up = v.y - armP.y
      // Top of the deltoid follows the clavicle so a raise keeps a round cap.
      // Armpit stays mostly on the humerus so idle does not cave.
      // Wide falloff so the cap/shaft boundary does not tear on the back.
      if (up > 0.006) {
        const toSh = armW * 0.64 * fall
        if (toSh >= 0.015) {
          map.set(armId, armW - toSh)
          map.set(shId, (map.get(shId) ?? 0) + toSh)
        }
      } else if (up > -0.008) {
        const toSh = armW * 0.42 * fall
        if (toSh >= 0.015) {
          map.set(armId, armW - toSh)
          map.set(shId, (map.get(shId) ?? 0) + toSh)
        }
      } else if (spine2 >= 0) {
        const toChest = armW * 0.12 * fall
        if (toChest >= 0.012) {
          map.set(armId, armW - toChest)
          map.set(spine2, (map.get(spine2) ?? 0) + toChest)
        }
      }
      if (spine2 >= 0 && v.z < armP.z && up > 0.002) {
        const remain = map.get(armId) ?? 0
        const trap = remain * 0.12 * fall
        if (trap > 0.01) {
          map.set(armId, remain - trap)
          map.set(spine2, (map.get(spine2) ?? 0) + trap)
        }
      }
      writeSkin(idx, wt, i, map)
    }
  }
  idx.needsUpdate = true
  wt.needsUpdate = true
}

/**
 * The masculine MH back has two horizontal shelves under the traps.
 * Smooth Z along Y in X-columns across the full back width. Mesh laplacian
 * previously inverted the traps into holes — this never averages with the chest.
 */
export function flattenThoracicShelf(root: Object3D) {
  const body = findBody(root)
  if (!body) return
  const pos = body.geometry.attributes.position
  const bins = 22
  const xMin = -0.26
  const xMax = 0.26
  const groups: { i: number; y: number; z: number }[][] = Array.from({ length: bins }, () => [])
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    if (z > -0.008 || y < 1.12 || y > 1.52 || x < xMin || x > xMax) continue
    const b = Math.min(bins - 1, Math.floor(((x - xMin) / (xMax - xMin)) * bins))
    groups[b].push({ i, y, z })
  }
  for (const g of groups) {
    if (g.length < 6) continue
    g.sort((a, b) => a.y - b.y)
    const sm = g.map((p) => p.z)
    for (let pass = 0; pass < 6; pass++) {
      const next = sm.slice()
      for (let k = 1; k < g.length - 1; k++) {
        next[k] = sm[k] * 0.34 + sm[k - 1] * 0.33 + sm[k + 1] * 0.33
      }
      for (let k = 0; k < sm.length; k++) sm[k] = next[k]
    }
    for (let k = 0; k < g.length; k++) {
      const y = g[k].y
      if (y < 1.26 || y > 1.48) continue
      const t = Math.sin(Math.min(1, Math.max(0, (y - 1.26) / 0.22)) * Math.PI)
      const x = pos.getX(g[k].i)
      const mid = 1 - smoothstep(0.03, 0.1, Math.abs(x))
      const mix = (0.55 + 0.28 * t) * (1 - mid * 0.8)
      pos.setZ(g[k].i, g[k].z * (1 - mix) + sm[k] * mix)
    }
  }
  pos.needsUpdate = true
  body.geometry.computeVertexNormals()
  const nrm = body.geometry.attributes.normal
  if (nrm) {
    for (const g of groups) {
      if (g.length < 6) continue
      const nx = g.map((p) => nrm.getX(p.i))
      const ny = g.map((p) => nrm.getY(p.i))
      const nz = g.map((p) => nrm.getZ(p.i))
      for (let pass = 0; pass < 5; pass++) {
        const ax = nx.slice()
        const ay = ny.slice()
        const az = nz.slice()
        for (let k = 1; k < g.length - 1; k++) {
          ax[k] = nx[k] * 0.4 + nx[k - 1] * 0.3 + nx[k + 1] * 0.3
          ay[k] = ny[k] * 0.4 + ny[k - 1] * 0.3 + ny[k + 1] * 0.3
          az[k] = nz[k] * 0.4 + nz[k - 1] * 0.3 + nz[k + 1] * 0.3
        }
        for (let k = 0; k < nx.length; k++) {
          nx[k] = ax[k]
          ny[k] = ay[k]
          nz[k] = az[k]
        }
      }
      for (let k = 0; k < g.length; k++) {
        const y = g[k].y
        if (y < 1.26 || y > 1.48) continue
        const len = Math.hypot(nx[k], ny[k], nz[k]) || 1
        nrm.setXYZ(g[k].i, nx[k] / len, ny[k] / len, nz[k] / len)
      }
    }
    nrm.needsUpdate = true
  }
}

/** Average the trap/shoulder band so Mixamo idle cannot fold a hard shelf. */
export function smoothUpperBack(root: Object3D) {
  const body = findBody(root)
  if (!body) return
  const geo = body.geometry
  const pos = geo.attributes.position
  const index = geo.index
  if (!index) return
  const n = pos.count
  const adj: number[][] = Array.from({ length: n }, () => [])
  for (let t = 0; t < index.count; t += 3) {
    const a = index.getX(t)
    const b = index.getX(t + 1)
    const c = index.getX(t + 2)
    adj[a].push(b, c)
    adj[b].push(a, c)
    adj[c].push(a, b)
  }
  const back = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    const y = pos.getY(i)
    const z = pos.getZ(i)
    if (y > 1.22 && y < 1.44 && z < 0.02) back[i] = 1
  }
  for (let pass = 0; pass < 3; pass++) {
    const nx = new Float32Array(n)
    const ny = new Float32Array(n)
    const nz = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      if (!back[i] || adj[i].length === 0) {
        nx[i] = pos.getX(i)
        ny[i] = pos.getY(i)
        nz[i] = pos.getZ(i)
        continue
      }
      let ax = 0
      let ay = 0
      let az = 0
      const neigh = adj[i]
      for (const j of neigh) {
        ax += pos.getX(j)
        ay += pos.getY(j)
        az += pos.getZ(j)
      }
      const m = neigh.length
      const k = 0.28
      nx[i] = pos.getX(i) * (1 - k) + (ax / m) * k
      ny[i] = pos.getY(i) * (1 - k) + (ay / m) * k
      nz[i] = pos.getZ(i) * (1 - k) + (az / m) * k
    }
    for (let i = 0; i < n; i++) {
      if (back[i]) pos.setXYZ(i, nx[i], ny[i], nz[i])
    }
  }
  pos.needsUpdate = true
  geo.computeVertexNormals()
}

/** Push the deltoid/arm seam out so the T-pose rebind does not pinch a hollow. */
export function fillShoulderSeam(root: Object3D) {
  const body = findBody(root)
  if (!body) return
  const geo = body.geometry
  const pos = geo.attributes.position
  const bones = body.skeleton.bones
  const idx = geo.attributes.skinIndex
  const wt = geo.attributes.skinWeight
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    if (y < 1.26 || y > 1.48) continue
    let shoulder = 0
    let arm = 0
    for (let k = 0; k < 4; k++) {
      const kind = classifyBone(bones[idx.getComponent(i, k)]?.name ?? '')
      const w = wt.getComponent(i, k)
      if (kind === 'shoulder') shoulder += w
      if (kind === 'arm' || kind === 'forearm') arm += w
    }
    if (shoulder < 0.14 || arm < 0.12) continue
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const blend = Math.min(shoulder, arm) * 0.028
    pos.setX(i, x + Math.sign(x || 1) * blend)
    pos.setZ(i, z * (1 - blend * 2) + blend * 0.02)
  }
  pos.needsUpdate = true
  geo.computeVertexNormals()
}

function smoothstep(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

function writeSkin(
  idx: { setComponent: (i: number, k: number, v: number) => void },
  wt: { setComponent: (i: number, k: number, v: number) => void },
  i: number,
  map: Map<number, number>,
) {
  const top = [...map.entries()].filter((e) => e[1] > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4)
  while (top.length < 4) top.push([0, 0])
  const sum = top.reduce((s, e) => s + e[1], 0) || 1
  for (let k = 0; k < 4; k++) {
    idx.setComponent(i, k, top[k][0])
    wt.setComponent(i, k, top[k][1] / sum)
  }
}

/** Fill the waist pinch and tuck the leftover iliac bumps at the sides of the back. */
export function flattenLumbarShelf(root: Object3D) {
  const body = findBody(root)
  if (!body) return
  const geo = body.geometry
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    if (y < 0.88 || y > 1.14 || z > 0.06) continue
    const absX = Math.abs(x)
    const t = smoothstep(0.9, 1.12, y)
    const curveZ = -0.09 * (1 - t) + -0.055 * t
    const pinch = Math.sin(Math.min(1, Math.max(0, (y - 0.9) / 0.2)) * Math.PI)
    if (pinch > 0 && absX < 0.08 && z < 0.02) {
      const k = 0.58 * pinch
      pos.setZ(i, z * (1 - k) + curveZ * k)
    }
    if (y >= 0.9 && y <= 1.08 && absX > 0.11 && z < 0.05) {
      const wt = smoothstep(0.9, 1.08, y)
      const targetW = 0.142 * (1 - wt) + 0.122 * wt
      if (absX > targetW) {
        const k = 0.78 * smoothstep(0.11, 0.165, absX)
        pos.setX(i, Math.sign(x) * (absX * (1 - k) + targetW * k))
      }
      if (z < -0.055) {
        pos.setZ(i, z * (1 - 0.45 * pinch) + -0.055 * 0.45 * pinch)
      }
    }
  }
  pos.needsUpdate = true
  geo.computeVertexNormals()
}

/** Soften the hip/spine weight cliff that folds into a waist crease when walking. */
export function blendLumbarSkin(root: Object3D) {
  const body = findBody(root)
  if (!body) return
  const bones = body.skeleton.bones
  const hip = bones.findIndex((b) => /Hips$/.test(b.name))
  const spine = bones.findIndex((b) => /^mixamorig:?Spine$/.test(b.name))
  if (hip < 0 || spine < 0) return
  const geo = body.geometry
  const pos = geo.attributes.position
  const idx = geo.attributes.skinIndex
  const wt = geo.attributes.skinWeight
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    const z = pos.getZ(i)
    if (y < 0.92 || y > 1.16 || z > 0.08) continue
    const t = smoothstep(0.97, 1.13, y)
    const map = new Map<number, number>()
    for (let k = 0; k < 4; k++) {
      const id = idx.getComponent(i, k)
      const w = wt.getComponent(i, k)
      if (w > 0) map.set(id, (map.get(id) ?? 0) + w)
    }
    const hipW = map.get(hip) ?? 0
    const spineW = map.get(spine) ?? 0
    const pool = hipW + spineW
    if (pool < 0.12) continue
    map.set(hip, pool * (1 - t))
    map.set(spine, pool * t)
    writeSkin(idx, wt, i, map)
  }
  idx.needsUpdate = true
  wt.needsUpdate = true
}

/** Unhunch the neck slightly. The trap shelf is handled by blendThoracicSkin + smoothUpperBack. */
export function straightenUpperBack(root: Object3D) {
  const body = findBody(root)
  if (!body) return
  const geo = body.geometry
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    if (y <= 1.48) continue
    if (pos.getZ(i) < 0.01) continue
    const k = smoothstep(1.48, 1.64, y)
    pos.setZ(i, pos.getZ(i) - 0.008 * k)
  }
  pos.needsUpdate = true
  geo.computeVertexNormals()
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
  /** Triangle keep threshold. 3 = every vertex must match (tight cuts). */
  keepVotes?: number
}

function bindLike(source: SkinnedMesh, dest: SkinnedMesh) {
  dest.bindMode = source.bindMode
  dest.bind(source.skeleton, source.bindMatrix)
}

function pinToBone(body: SkinnedMesh, geo: BufferGeometry, boneName: string) {
  const bone = body.skeleton.bones.findIndex((b) => b.name === boneName)
  if (bone < 0) {
    console.warn('[outfit] missing bone', boneName, body.skeleton.bones.map((b) => b.name).slice(0, 12))
  }
  const index = Math.max(0, bone)
  const n = geo.attributes.position.count
  const ids: number[] = []
  const ws: number[] = []
  for (let i = 0; i < n; i++) {
    ids.push(index, 0, 0, 0)
    ws.push(1, 0, 0, 0)
  }
  geo.setAttribute('skinIndex', new Uint16BufferAttribute(ids, 4))
  geo.setAttribute('skinWeight', new Float32BufferAttribute(ws, 4))
}

type HeadCloud = { x: number; y: number; z: number }

function headCloud(body: SkinnedMesh): HeadCloud[] {
  const kinds = kindsFromGeo(body.geometry, body.skeleton.bones)
  const pos = body.geometry.attributes.position
  const pts: HeadCloud[] = []
  for (let i = 0; i < pos.count; i++) {
    if (kinds[i] !== 'head') continue
    pts.push({ x: pos.getX(i), y: pos.getY(i), z: pos.getZ(i) })
  }
  return pts
}

/** Wrap the hair shell onto the cranium so the crown is covered, not the face. */
function fitHairToHead(body: SkinnedMesh, geo: BufferGeometry) {
  const skull = headCloud(body).filter((p) => p.y > 1.58 || (p.y > 1.5 && p.z < 0.05))
  if (skull.length < 20) return
  let cx = 0
  let cy = 0
  let cz = 0
  let top = -Infinity
  for (const p of skull) {
    cx += p.x
    cy += p.y
    cz += p.z
    if (p.y > top) top = p.y
  }
  cx /= skull.length
  cy /= skull.length
  cz /= skull.length
  const pos = geo.attributes.position
  let hTop = -Infinity
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) > hTop) hTop = pos.getY(i)
  const dy = top + 0.006 - hTop
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i)
    let y = pos.getY(i) + dy
    let z = pos.getZ(i)
    let nearest = skull[0]
    let best = Infinity
    for (const p of skull) {
      const d = (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2
      if (d < best) {
        best = d
        nearest = p
      }
    }
    const vx = x - cx
    const vy = y - cy
    const vz = z - cz
    const r = Math.hypot(vx, vy, vz) || 1e-4
    const sr = Math.hypot(nearest.x - cx, nearest.y - cy, nearest.z - cz)
    const target = sr * 1.09
    if (r < target) {
      const k = target / r
      x = cx + vx * k
      y = cy + vy * k
      z = cz + vz * k
    }
    if (z > 0.1 && y < 1.62) {
      y = Math.max(y, 1.628)
      z = 0.072 + (z - 0.1) * 0.2
    }
    pos.setXYZ(i, x, y, z)
  }
  pos.needsUpdate = true
}

/** Sit the brow mesh on the ridge above the eyes, not on the eyelids. */
function fitBrowsToHead(body: SkinnedMesh, geo: BufferGeometry) {
  const ridge = headCloud(body).filter(
    (p) => p.y > 1.638 && p.y < 1.668 && p.z > 0.07 && Math.abs(p.x) > 0.02 && Math.abs(p.x) < 0.085,
  )
  if (ridge.length < 6) return
  let cy = 0
  let cz = 0
  for (const p of ridge) {
    cy += p.y
    cz += p.z
  }
  cy /= ridge.length
  cz = cz / ridge.length + 0.004
  const pos = geo.attributes.position
  let by = 0
  let bz = 0
  for (let i = 0; i < pos.count; i++) {
    by += pos.getY(i)
    bz += pos.getZ(i)
  }
  by /= pos.count
  bz /= pos.count
  const dy = cy - by
  const dz = cz - bz
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(i, pos.getX(i), pos.getY(i) + dy, pos.getZ(i) + dz)
  }
  pos.needsUpdate = true
}

function compactIndexedGeometry(geo: BufferGeometry) {
  const index = geo.index
  if (!index) return
  const pos = geo.attributes.position
  const used = new Uint8Array(pos.count)
  for (let i = 0; i < index.count; i++) used[index.getX(i)] = 1
  const remap = new Int32Array(pos.count)
  remap.fill(-1)
  let n = 0
  for (let i = 0; i < pos.count; i++) if (used[i]) remap[i] = n++
  if (n === 0 || n === pos.count) return
  const names = Object.keys(geo.attributes)
  for (const name of names) {
    const attr = geo.attributes[name]
    const packed = new Float32Array(n * attr.itemSize)
    let w = 0
    for (let i = 0; i < attr.count; i++) {
      if (!used[i]) continue
      for (let k = 0; k < attr.itemSize; k++) packed[w++] = attr.getComponent(i, k)
    }
    if (name === 'skinIndex') {
      const ids = new Uint16Array(packed.length)
      ids.set(packed)
      geo.setAttribute(name, new Uint16BufferAttribute(ids, attr.itemSize))
    } else {
      geo.setAttribute(name, new Float32BufferAttribute(packed, attr.itemSize))
    }
  }
  const next: number[] = []
  for (let i = 0; i < index.count; i++) next.push(remap[index.getX(i)])
  geo.setIndex(next)
}

function extractKindGeo(
  mesh: SkinnedMesh,
  want: BoneKind | BoneKind[],
  extra?: BoneKind | BoneKind[],
): BufferGeometry | null {
  const geo = mesh.geometry.clone()
  const kinds = kindsFromGeo(geo, mesh.skeleton.bones)
  const set = Array.isArray(want) ? want : [want]
  const more = extra ? (Array.isArray(extra) ? extra : [extra]) : []
  if (
    !filterTriangles(geo, (a, b, c) => {
      if (votes(kinds, a, b, c, set) >= 2) return true
      if (!more.length) return false
      return votes(kinds, a, b, c, set) >= 1 && votes(kinds, a, b, c, more) >= 1
    })
  ) {
    return null
  }
  compactIndexedGeometry(geo)
  return geo
}

function boneIndexMap(src: SkinnedMesh, dst: SkinnedMesh): number[] {
  const dstBy = new Map(dst.skeleton.bones.map((b, i) => [normalizeBoneName(b.name), i]))
  const head = dstBy.get('mixamorigHead') ?? 0
  return src.skeleton.bones.map((b) => {
    let cur: Object3D | null = b
    while (cur) {
      const hit = dstBy.get(normalizeBoneName(cur.name))
      if (hit != null) return hit
      cur = cur.parent
    }
    return head
  })
}

function namedMixamo(root: Object3D, name: string) {
  let found: Object3D | null = null
  const want = new Set([`mixamorig${name}`, name, `mixamorig:${name}`])
  root.traverse((o) => {
    if (want.has(o.name) || want.has(normalizeBoneName(o.name))) found = o
  })
  return found
}

function kindCentroid(mesh: SkinnedMesh, kind: BoneKind, side: -1 | 0 | 1 = 0) {
  const kinds = kindsFromGeo(mesh.geometry, mesh.skeleton.bones)
  const pos = mesh.geometry.attributes.position
  const c = new Vector3()
  let n = 0
  for (let i = 0; i < pos.count; i++) {
    if (kinds[i] !== kind) continue
    const x = pos.getX(i)
    if (side < 0 && x >= 0) continue
    if (side > 0 && x < 0) continue
    c.x += x
    c.y += pos.getY(i)
    c.z += pos.getZ(i)
    n++
  }
  if (n) c.multiplyScalar(1 / n)
  return { c, n }
}

function geoCentroid(geo: BufferGeometry, side: -1 | 0 | 1 = 0) {
  const pos = geo.attributes.position
  const index = geo.index
  const c = new Vector3()
  let n = 0
  const visit = (i: number) => {
    const x = pos.getX(i)
    if (side < 0 && x >= 0) return
    if (side > 0 && x < 0) return
    c.x += x
    c.y += pos.getY(i)
    c.z += pos.getZ(i)
    n++
  }
  if (index) {
    const seen = new Uint8Array(pos.count)
    for (let i = 0; i < index.count; i++) {
      const vi = index.getX(i)
      if (seen[vi]) continue
      seen[vi] = 1
      visit(vi)
    }
  } else {
    for (let i = 0; i < pos.count; i++) visit(i)
  }
  if (n) c.multiplyScalar(1 / n)
  return { c, n }
}

function translateGeo(geo: BufferGeometry, delta: Vector3, side: -1 | 0 | 1 = 0) {
  if (delta.lengthSq() < 1e-10) return
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    if (side < 0 && x >= 0) continue
    if (side > 0 && x < 0) continue
    pos.setXYZ(i, x + delta.x, pos.getY(i) + delta.y, pos.getZ(i) + delta.z)
  }
  pos.needsUpdate = true
}

function ringCentroid(
  pos: { count: number; getX: (i: number) => number; getY: (i: number) => number; getZ: (i: number) => number },
  keep: (i: number) => boolean,
  inner: boolean,
  frac = 0.2,
) {
  const hits: { i: number; ax: number }[] = []
  for (let i = 0; i < pos.count; i++) {
    if (!keep(i)) continue
    hits.push({ i, ax: Math.abs(pos.getX(i)) })
  }
  hits.sort((a, b) => (inner ? a.ax - b.ax : b.ax - a.ax))
  const n = Math.max(6, Math.min(hits.length, Math.floor(hits.length * frac) || 6))
  const c = new Vector3()
  let r = 0
  for (let k = 0; k < n; k++) {
    const i = hits[k].i
    c.x += pos.getX(i)
    c.y += pos.getY(i)
    c.z += pos.getZ(i)
  }
  if (n) c.multiplyScalar(1 / n)
  for (let k = 0; k < n; k++) {
    const i = hits[k].i
    const dy = pos.getY(i) - c.y
    const dz = pos.getZ(i) - c.z
    r += Math.hypot(dy, dz)
  }
  if (n) r /= n
  return { c, r, n }
}

function meshKindRing(mesh: SkinnedMesh, kindsWant: BoneKind[], side: 1 | -1, inner: boolean) {
  const kinds = kindsFromGeo(mesh.geometry, mesh.skeleton.bones)
  const pos = mesh.geometry.attributes.position
  return ringCentroid(
    pos,
    (i) => kindsWant.includes(kinds[i]) && (side > 0 ? pos.getX(i) >= 0 : pos.getX(i) < 0),
    inner,
    0.22,
  )
}

function geoSideRing(geo: BufferGeometry, side: 1 | -1, inner: boolean) {
  const pos = geo.attributes.position
  return ringCentroid(pos, (i) => (side > 0 ? pos.getX(i) >= 0 : pos.getX(i) < 0), inner, 0.2)
}

type OpeningSample = { a: number; x: number; y: number; z: number }

/** MH neck span and collar ring. The neck itself stays; Remy sits on the top. */
function mhTorsoOpening(mesh: SkinnedMesh) {
  const kinds = kindsFromGeo(mesh.geometry, mesh.skeleton.bones)
  const pos = mesh.geometry.attributes.position
  let minNeckY = Infinity
  let maxNeckY = -Infinity
  for (let i = 0; i < pos.count; i++) {
    if (kinds[i] !== 'neck') continue
    const y = pos.getY(i)
    minNeckY = Math.min(minNeckY, y)
    maxNeckY = Math.max(maxNeckY, y)
  }
  const cut = Number.isFinite(minNeckY) ? minNeckY + Math.max(0.012, (maxNeckY - minNeckY) * 0.22) : 1.42
  const pts: { x: number; y: number; z: number }[] = []
  const push = (x: number, y: number, z: number) => {
    const rr = Math.hypot(x, z)
    if (rr < 0.03 || rr > 0.1 || Math.abs(x) > 0.11) return
    pts.push({ x, y, z })
  }
  for (let i = 0; i < pos.count; i++) {
    const k = kinds[i]
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    if (k === 'neck' && y <= cut) push(x, y, z)
  }
  if (pts.length < 12) {
    for (let i = 0; i < pos.count; i++) {
      const k = kinds[i]
      if (k !== 'spine' && k !== 'shoulder') continue
      const x = pos.getX(i)
      const y = pos.getY(i)
      const z = pos.getZ(i)
      if (y < cut - 0.02 || y > cut + 0.04) continue
      push(x, y, z)
    }
  }
  const c = new Vector3()
  let meanR = 0
  for (const p of pts) {
    c.x += p.x
    c.y += p.y
    c.z += p.z
  }
  if (pts.length) c.multiplyScalar(1 / pts.length)
  for (const p of pts) meanR += Math.hypot(p.x - c.x, p.z - c.z)
  if (pts.length) meanR /= pts.length
  const samples: OpeningSample[] = pts.map((p) => ({
    a: Math.atan2(p.x - c.x, p.z - c.z),
    x: p.x,
    y: p.y,
    z: p.z,
  }))
  samples.sort((a, b) => a.a - b.a)
  console.log(
    '[graft-opening]',
    JSON.stringify({
      n: samples.length,
      minNeckY: +minNeckY.toFixed(3),
      maxNeckY: +maxNeckY.toFixed(3),
      cut: +cut.toFixed(3),
      c: [+c.x.toFixed(3), +c.y.toFixed(3), +c.z.toFixed(3)],
      r: +meanR.toFixed(3),
    }),
  )
  return { c, samples, r: meanR, cut, minY: minNeckY, maxY: maxNeckY }
}

/**
 * Remy’s tank top has no front throat. Keep MakeHuman’s neck as the only
 * neck, and drop Remy’s neck-bone triangles so the join sits under the jaw.
 * Keep the mandible / mastoid (head-kind, not the far nape) so the jaw
 * still has an underside.
 */
function dropDonorNeckColumn(geo: BufferGeometry, kinds: BoneKind[], neckTopY: number) {
  const pos = geo.attributes.position
  const kept = filterTriangles(geo, (a, b, c) => {
    const drop = (i: number) => {
      const y = pos.getY(i)
      const z = pos.getZ(i)
      if (y > neckTopY + 0.03) return false
      if (kinds[i] === 'neck' && y < neckTopY + 0.008) return true
      if (z < -0.04 && y < neckTopY + 0.008) return true
      return false
    }
    return (drop(a) ? 1 : 0) + (drop(b) ? 1 : 0) + (drop(c) ? 1 : 0) < 2
  })
  if (kept) compactIndexedGeometry(geo)
  geo.computeVertexNormals()
  console.log('[graft-drop-neck]', JSON.stringify({ neckTopY: +neckTopY.toFixed(3), kept, head: geoSpan(geo) }))
}

/**
 * Positioning under Remy’s jaw stays. Slim the neck in X so it reads as a
 * cylinder that only flares at the clavicle — do not pull the nape or the
 * front throat in (that reopened the hole).
 */
function fitMhThroatToJaw(mesh: SkinnedMesh, donorHead: BufferGeometry) {
  const kinds = kindsFromGeo(mesh.geometry, mesh.skeleton.bones)
  const pos = mesh.geometry.attributes.position
  const dp = donorHead.attributes.position
  let chinX = 0
  let chinY = 0
  let chinZ = 0
  let chinN = 0
  for (let i = 0; i < dp.count; i++) {
    const y = dp.getY(i)
    const z = dp.getZ(i)
    if (y < 1.545 || y > 1.61 || z < 0.065) continue
    chinX += dp.getX(i)
    chinY += y
    chinZ += z
    chinN++
  }
  if (chinN < 6) {
    chinX = 0.006
    chinY = 1.558
    chinZ = 0.086
  } else {
    chinX /= chinN
    chinY /= chinN
    chinZ /= chinN
  }
  let cx = 0
  let cz = 0
  let cn = 0
  for (let i = 0; i < pos.count; i++) {
    if (kinds[i] !== 'neck') continue
    cx += pos.getX(i)
    cz += pos.getZ(i)
    cn++
  }
  if (!cn) return
  cx /= cn
  cz /= cn
  const throatZ = chinZ - 0.022
  let neckN = 0
  for (let i = 0; i < pos.count; i++) {
    const k = kinds[i]
    if (k !== 'neck' && k !== 'head') continue
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    if (y < 1.455 || y > 1.575 || Math.abs(x) > 0.1) continue
    if (z < -0.02) continue
    if (k === 'head' && z > 0.045) continue
    let t = (y - 1.462) / 0.093
    t = Math.min(1, Math.max(0, t))
    t = t * t * (3 - 2 * t)
    if (t < 0.04) continue
    const ocx = cx + (chinX - cx) * t * 0.15
    const slim = 1 - t * 0.52
    const nx = ocx + (x - ocx) * slim
    // Mid-neck only: pull the front in so the side view is a throat, not a
    // column that fills the chin. Leave the nape and the jaw weld alone.
    const mid = t * (1 - t) * 4
    const front = z > 0.012 ? 0.18 + 0.16 * mid : 0.06
    const nz = z + (throatZ - 0.012 - z) * t * front
    // Do not raise the throat into the chin — that filled the jaw from the side.
    const ny = y - (z > 0.02 && t > 0.45 ? 0.018 * (t - 0.45) : 0)
    pos.setXYZ(i, nx, ny, nz)
    neckN++
  }
  pos.needsUpdate = true
  mesh.geometry.computeVertexNormals()
  pinUpperNeckToHead(mesh)
  console.log(
    '[graft-throat]',
    JSON.stringify({
      neckN,
      chin: [+chinX.toFixed(3), +chinY.toFixed(3), +chinZ.toFixed(3)],
    }),
  )
}

/**
 * MH masculine paints a wide trap/collar. Slim the neck cylinder and the
 * medial clavicle so standing/walk do not read as a bull neck. Skip the nape
 * (z < -0.04) — pulling that tore a hole before.
 */
function slimNeckShoulderJunction(mesh: SkinnedMesh) {
  const kinds = kindsFromGeo(mesh.geometry, mesh.skeleton.bones)
  const pos = mesh.geometry.attributes.position
  let cx = 0
  let n = 0
  for (let i = 0; i < pos.count; i++) {
    if (kinds[i] !== 'neck') continue
    cx += pos.getX(i)
    n++
  }
  if (!n) return
  cx /= n
  let changed = 0
  for (let i = 0; i < pos.count; i++) {
    const k = kinds[i]
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    if (z < -0.05) continue
    if (k === 'neck' && y >= 1.4 && y <= 1.56 && Math.abs(x) < 0.13) {
      const mid = 1 - Math.min(1, Math.abs(y - 1.45) / 0.1)
      const slim = 1 - 0.5 * mid
      pos.setX(i, cx + (x - cx) * slim)
      if (z > 0.012) pos.setZ(i, z - (z - 0.01) * 0.18 * mid)
      changed++
    } else if ((k === 'shoulder' || k === 'spine') && y >= 1.38 && y <= 1.52 && Math.abs(x) < 0.2) {
      const lat = Math.abs(x)
      const band = smoothstep(1.38, 1.42, y) * (1 - smoothstep(1.48, 1.52, y))
      const inward = 0.2 * band * (1 - lat / 0.2)
      if (inward > 0.008) {
        pos.setX(i, x * (1 - inward))
        // Crest of the upper trap (neck/shoulder meet). X-only; Y-down opened a hole.
        if (lat > 0.05 && y > 1.43 && z > -0.02) {
          pos.setZ(i, z - Math.max(0, z) * 0.12 * band)
        }
        changed++
      }
    }
  }
  pos.needsUpdate = true
  mesh.geometry.computeVertexNormals()
  console.log('[slim-collar]', changed)
}

/** Upper throat follows Remy’s jaw (Head). Collar stays on Neck so walk cannot split them. */
function pinUpperNeckToHead(mesh: SkinnedMesh) {
  const head = boneIndexNamed(mesh, /Head$/)
  if (head < 0) return
  const kinds = kindsFromGeo(mesh.geometry, mesh.skeleton.bones)
  const pos = mesh.geometry.attributes.position
  const idx = mesh.geometry.attributes.skinIndex
  const wt = mesh.geometry.attributes.skinWeight
  let n = 0
  for (let i = 0; i < pos.count; i++) {
    const k = kinds[i]
    if (k !== 'neck' && k !== 'head') continue
    const y = pos.getY(i)
    const z = pos.getZ(i)
    if (y < 1.48 || y > 1.58 || Math.abs(pos.getX(i)) > 0.1) continue
    let t = (y - 1.48) / 0.07
    t = Math.min(1, Math.max(0, t))
    t = t * t * (3 - 2 * t)
    const front = Math.min(1, Math.max(0, (z + 0.02) / 0.08))
    // Walk extends Head more than Neck; nape must follow the skull too.
    const w = t * (0.58 + 0.3 * front)
    if (w < 0.05) continue
    lerpWeightsToBone(mesh.geometry, i, head, w)
    n++
  }
  idx.needsUpdate = true
  wt.needsUpdate = true
  console.log('[graft-neck-skin]', n)
}

function matchWristRadius(geo: BufferGeometry, side: 1 | -1, target: Vector3, targetR: number) {
  const pos = geo.attributes.position
  let minAx = Infinity
  let maxAx = -Infinity
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    if (side > 0 && x < 0) continue
    if (side < 0 && x >= 0) continue
    const ax = Math.abs(x)
    minAx = Math.min(minAx, ax)
    maxAx = Math.max(maxAx, ax)
  }
  const span = Math.max(1e-4, maxAx - minAx)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    if (side > 0 && x < 0) continue
    if (side < 0 && x >= 0) continue
    const t = 1 - (Math.abs(x) - minAx) / span
    if (t < 0.08) continue
    const k = Math.min(1, (t - 0.08) / 0.92)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const dy = y - target.y
    const dz = z - target.z
    const r = Math.hypot(dy, dz) || 1e-4
    const want = r * (1 - k) + targetR * k
    pos.setXYZ(i, x, target.y + (dy / r) * want, target.z + (dz / r) * want)
  }
  pos.needsUpdate = true
}

/** Same GPU material on MH body, Remy head and Remy hands so lighting matches. */
function unifyBodySkin(body: SkinnedMesh, skin: string) {
  const src = (Array.isArray(body.material) ? body.material[0] : body.material) as MeshPhysicalMaterial
  src.map = null
  src.normalMap = null
  src.roughnessMap = null
  src.metalnessMap = null
  src.aoMap = null
  src.emissiveMap = null
  src.color = new Color(skin)
  src.emissive = new Color(0x000000)
  src.roughness = 0.62
  src.metalness = 0.02
  src.sheen = 0.08
  src.sheenColor = new Color(skin).lerp(new Color('#fff0e0'), 0.35)
  src.sheenRoughness = 0.78
  src.envMapIntensity = 0.22
  src.specularIntensity = 0.2
  src.clearcoat = 0
  src.side = FrontSide
  src.vertexColors = false
  src.flatShading = false
  src.needsUpdate = true
  return src
}

function copyNearestOnMask(
  src: SkinnedMesh,
  dstGeo: BufferGeometry,
  mask: (i: number) => boolean,
  copy: { skin?: boolean; normal?: boolean },
) {
  const sp = src.geometry.attributes.position
  const sn = src.geometry.attributes.normal
  const sidx = src.geometry.attributes.skinIndex
  const swt = src.geometry.attributes.skinWeight
  const dp = dstGeo.attributes.position
  const dn = dstGeo.attributes.normal
  const didx = dstGeo.attributes.skinIndex
  const dwt = dstGeo.attributes.skinWeight
  const step = Math.max(0.05, heightOf(src).h * 0.025)
  const buckets = new Map<number, number[]>()
  for (let j = 0; j < sp.count; j++) {
    const key = Math.floor(sp.getY(j) / step)
    const arr = buckets.get(key)
    if (arr) arr.push(j)
    else buckets.set(key, [j])
  }
  for (let i = 0; i < dp.count; i++) {
    if (!mask(i)) continue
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
    if (copy.skin && didx && dwt && sidx && swt) {
      didx.setXYZW(i, sidx.getX(best), sidx.getY(best), sidx.getZ(best), sidx.getW(best))
      dwt.setXYZW(i, swt.getX(best), swt.getY(best), swt.getZ(best), swt.getW(best))
    }
    if (copy.normal && dn && sn) {
      dn.setXYZ(i, sn.getX(best), sn.getY(best), sn.getZ(best))
    }
  }
  if (copy.skin && didx) didx.needsUpdate = true
  if (copy.skin && dwt) dwt.needsUpdate = true
  if (copy.normal && dn) dn.needsUpdate = true
}

function transferByBodyScale(geo: BufferGeometry, src: SkinnedMesh, dst: SkinnedMesh, scaleFrom: SkinnedMesh = src) {
  const srcBox = new Box3().setFromBufferAttribute(scaleFrom.geometry.attributes.position as never)
  const dstBox = new Box3().setFromBufferAttribute(dst.geometry.attributes.position as never)
  const srcH = Math.max(1e-4, srcBox.max.y - srcBox.min.y)
  const dstH = dstBox.max.y - dstBox.min.y
  const scale = dstH / srcH
  const pos = geo.attributes.position
  const v = new Vector3()
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    v.x *= scale
    v.z *= scale
    v.y = (v.y - srcBox.min.y) * scale + dstBox.min.y
    pos.setXYZ(i, v.x, v.y, v.z)
  }
  pos.needsUpdate = true
  return scale
}

function geoSpan(geo: BufferGeometry) {
  const pos = geo.attributes.position
  let minY = Infinity
  let maxY = -Infinity
  let minX = Infinity
  let maxX = -Infinity
  for (let i = 0; i < pos.count; i++) {
    minX = Math.min(minX, pos.getX(i))
    maxX = Math.max(maxX, pos.getX(i))
    minY = Math.min(minY, pos.getY(i))
    maxY = Math.max(maxY, pos.getY(i))
  }
  return {
    v: pos.count,
    minX: +minX.toFixed(3),
    maxX: +maxX.toFixed(3),
    minY: +minY.toFixed(3),
    maxY: +maxY.toFixed(3),
  }
}

function attachGraft(dst: SkinnedMesh, geo: BufferGeometry, mat: MeshPhysicalMaterial, name: string, slot: string) {
  if (!geo.attributes.normal) geo.computeVertexNormals()
  geo.computeBoundingBox()
  geo.computeBoundingSphere()
  const mesh = new SkinnedMesh(geo, mat)
  mesh.name = name
  mesh.userData.generatedOutfit = true
  mesh.userData.outfitSlot = slot
  mesh.frustumCulled = false
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.renderOrder = slot === 'eyes' ? 4 : slot === 'hair' ? 3 : slot === 'body' ? 0 : 2
  ;(dst.parent ?? dst).add(mesh)
  bindLike(dst, mesh)
  const box = geo.boundingBox
  console.log('[graft-box]', name, JSON.stringify({
    v: geo.attributes.position.count,
    idx: geo.index?.count ?? 0,
    min: box ? [+box.min.x.toFixed(3), +box.min.y.toFixed(3), +box.min.z.toFixed(3)] : null,
    max: box ? [+box.max.x.toFixed(3), +box.max.y.toFixed(3), +box.max.z.toFixed(3)] : null,
  }))
  return mesh
}

const FINGER_NAMES = ['Index', 'Middle', 'Ring', 'Pinky'] as const

function boneIndexByName(bones: { name: string }[], re: RegExp) {
  return bones.findIndex((b) => re.test(b.name.replace(/^mixamorig:?/, '')))
}

function pushSkin4(ids: number[], ws: number[], pairs: [number, number][]) {
  const clean: [number, number][] = []
  for (const p of pairs) {
    if (p[0] < 0 || p[1] <= 0) continue
    clean.push(p)
    if (clean.length === 4) break
  }
  if (!clean.length) {
    ids.push(0, 0, 0, 0)
    ws.push(1, 0, 0, 0)
    return
  }
  const sum = clean.reduce((s, p) => s + p[1], 0)
  while (clean.length < 4) clean.push([clean[0][0], 0])
  for (const [i, w] of clean) {
    ids.push(i)
    ws.push(w / sum)
  }
}

/**
 * Bind grafted Remy hands onto this skeleton in bind space.
 *
 * 3D heat-weights miss: Mixamo finger joints sit ~1–2 cm off Remy's mesh, so
 * every vert collapsed onto Hand/ForeArm and curl did nothing. Auto-riggers
 * (Mixamo, AccuRIG) parameterize the palm instead: along the fingers (u) and
 * across the knuckles (z). Thumb joints still do not line up, so the thumb
 * stays on Hand until we have a wand mesh to align against.
 */
function paintHandSkinFromBones(body: SkinnedMesh, geo: BufferGeometry) {
  const bones = body.skeleton.bones
  const pos = geo.attributes.position
  const ids: number[] = []
  const ws: number[] = []

  type Side = {
    left: boolean
    hand: number
    fore: number
    fingers: number[][]
    minAx: number
    maxAx: number
    distalZ: number[]
    p18: number
    p40: number
    p62: number
    p82: number
  }

  const sides: Side[] = [
    { left: true, hand: boneIndexByName(bones, /^LeftHand$/), fore: boneIndexByName(bones, /^LeftForeArm/), fingers: [], minAx: Infinity, maxAx: -Infinity, distalZ: [], p18: 0, p40: 0, p62: 0, p82: 0 },
    { left: false, hand: boneIndexByName(bones, /^RightHand$/), fore: boneIndexByName(bones, /^RightForeArm/), fingers: [], minAx: Infinity, maxAx: -Infinity, distalZ: [], p18: 0, p40: 0, p62: 0, p82: 0 },
  ]
  for (const side of sides) {
    const prefix = side.left ? 'Left' : 'Right'
    for (const name of FINGER_NAMES) {
      side.fingers.push([1, 2, 3].map((j) => boneIndexByName(bones, new RegExp(`^${prefix}Hand${name}${j}$`))))
    }
  }

  for (let vi = 0; vi < pos.count; vi++) {
    const side = pos.getX(vi) >= 0 ? sides[0] : sides[1]
    const ax = Math.abs(pos.getX(vi))
    side.minAx = Math.min(side.minAx, ax)
    side.maxAx = Math.max(side.maxAx, ax)
  }
  for (let vi = 0; vi < pos.count; vi++) {
    const side = pos.getX(vi) >= 0 ? sides[0] : sides[1]
    const ax = Math.abs(pos.getX(vi))
    const u = (ax - side.minAx) / Math.max(1e-4, side.maxAx - side.minAx)
    if (u > 0.36) side.distalZ.push(pos.getZ(vi))
  }
  const at = (sorted: number[], p: number) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? 0
  for (const side of sides) {
    side.distalZ.sort((a, b) => a - b)
    side.p18 = at(side.distalZ, 0.18)
    side.p40 = at(side.distalZ, 0.4)
    side.p62 = at(side.distalZ, 0.62)
    side.p82 = at(side.distalZ, 0.82)
  }

  const hist: Record<string, number> = {}
  for (let vi = 0; vi < pos.count; vi++) {
    const side = pos.getX(vi) >= 0 ? sides[0] : sides[1]
    const ax = Math.abs(pos.getX(vi))
    const z = pos.getZ(vi)
    const span = Math.max(1e-4, side.maxAx - side.minAx)
    const u = (ax - side.minAx) / span
    const hand = side.hand
    const fore = side.fore

    if (u < 0.16) {
      const t = u / 0.16
      pushSkin4(ids, ws, [[fore, 1 - t], [hand, 0.35 + 0.65 * t]])
    } else if (side.left) {
      pushSkin4(ids, ws, [[hand, 1]])
    } else {
      const best = z < side.p18 ? 3 : z < side.p40 ? 2 : z < side.p62 ? 1 : 0
      const chain = side.fingers[best]
      const f = (u - 0.48) / 0.52
      if (f < 0.34) {
        const t = f / 0.34
        pushSkin4(ids, ws, [[hand, 1 - 0.7 * t], [chain[0], 0.7 * t]])
      } else if (f < 0.64) {
        const t = (f - 0.34) / 0.3
        pushSkin4(ids, ws, [[chain[0], 1 - t], [chain[1], t], [hand, 0.12]])
      } else {
        const t = (f - 0.64) / 0.36
        pushSkin4(ids, ws, [[chain[1], 1 - 0.55 * t], [chain[2], 0.55 * t], [chain[0], 0.15]])
      }
    }
    const primary = bones[ids[ids.length - 4]]
    const name = primary?.name.replace(/^mixamorig:?/, '') ?? '?'
    hist[name] = (hist[name] || 0) + 1
  }
  geo.setAttribute('skinIndex', new Uint16BufferAttribute(ids, 4))
  geo.setAttribute('skinWeight', new Float32BufferAttribute(ws, 4))
  console.log('[hand-skin]', JSON.stringify(hist))
}

/**
 * Remy's fingers are longer than this Mixamo hand chain. Pull the tips in
 * along the palm axis (T-pose ±X) so a Mixamo curl does not look like claws.
 */
function shortenGraftedFingers(geo: BufferGeometry, keep = 0.8) {
  const pos = geo.attributes.position
  for (const left of [true, false]) {
    let minAx = Infinity
    let maxAx = -Infinity
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      if (left ? x < 0 : x >= 0) continue
      const ax = Math.abs(x)
      minAx = Math.min(minAx, ax)
      maxAx = Math.max(maxAx, ax)
    }
    const span = maxAx - minAx
    if (span < 0.02) continue
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      if (left ? x < 0 : x >= 0) continue
      const ax = Math.abs(x)
      const u = (ax - minAx) / span
      if (u < 0.28) continue
      const t = (u - 0.28) / 0.72
      const scale = 1 - t * (1 - keep)
      pos.setX(i, Math.sign(x) * (minAx + (ax - minAx) * scale))
    }
  }
  pos.needsUpdate = true
}

function cropReplacedParts(root: Object3D) {
  const body = findBody(root)
  if (body) {
    const kinds = kindsFromGeo(body.geometry, body.skeleton.bones)
    const pos = body.geometry.attributes.position
    filterTriangles(body.geometry, (a, b, c) => {
      const skull = (i: number) => {
        if (kinds[i] !== 'head') return false
        const y = pos.getY(i)
        const z = pos.getZ(i)
        if (y > 1.56) return true
        if (y > 1.522 && z > 0.028) return true
        if (y > 1.545 && z < -0.035) return true
        return false
      }
      const palm = (i: number) => kinds[i] === 'hand'
      const dropSkull = (skull(a) ? 1 : 0) + (skull(b) ? 1 : 0) + (skull(c) ? 1 : 0) >= 2
      const dropPalm = palm(a) && palm(b) && palm(c)
      return !dropSkull && !dropPalm
    })
  }
  for (const mesh of skinnedMeshes(root)) {
    if (/^(eyes|teeth|tongue)$/i.test(mesh.name)) mesh.visible = false
  }
}

/**
 * Mixamo Remy/Megan already have a real head, eyes and hands on the same
 * Mixamo skeleton. After both figures share that rest, copy those parts onto
 * the MakeHuman body and drop the broken MH head/hands.
 */
export function graftDonorHeadAndHands(
  mhRoot: Object3D,
  donorRoot: Object3D,
  skin: string,
  opts: { hair?: boolean } = {},
) {
  const mh = findBody(mhRoot)
  const donor = findBody(donorRoot)
  if (!mh || !donor) {
    console.warn('[graft] missing body', !!mh, !!donor)
    return
  }
  mh.updateMatrixWorld(true)
  donor.updateMatrixWorld(true)
  const mhHead = kindCentroid(mh, 'head')
  const torsoOpen = mhTorsoOpening(mh)
  const mhWristL = meshKindRing(mh, ['forearm'], 1, false)
  const mhWristR = meshKindRing(mh, ['forearm'], -1, false)
  const skinMat = unifyBodySkin(mh, skin)
  const inset = 0.024

  const headDelta = new Vector3()
  const headGeo = extractKindGeo(donor, ['head', 'neck'])
  if (headGeo) {
    const scale = transferByBodyScale(headGeo, donor, mh)
    const donHead = geoCentroid(headGeo)
    if (mhHead.n && donHead.n) headDelta.copy(mhHead.c).sub(donHead.c)
    headDelta.z -= 0.004
    headDelta.y -= 0.034
    const kinds0 = kindsFromGeo(headGeo, donor.skeleton.bones)
    console.log(
      '[graft-seat]',
      JSON.stringify({
        mh: mhHead.c.toArray().map((n) => +n.toFixed(3)),
        don: donHead.c.toArray().map((n) => +n.toFixed(3)),
        d: headDelta.toArray().map((n) => +n.toFixed(3)),
        neckTop: Number.isFinite(torsoOpen.maxY) ? +torsoOpen.maxY.toFixed(3) : null,
      }),
    )
    translateGeo(headGeo, headDelta)
    if (Number.isFinite(torsoOpen.maxY)) dropDonorNeckColumn(headGeo, kinds0, torsoOpen.maxY)
    pinToBone(mh, headGeo, 'mixamorigHead')
    const hp = headGeo.attributes.position
    let seatY = Infinity
    for (let i = 0; i < hp.count; i++) seatY = Math.min(seatY, hp.getY(i))
    copyNearestOnMask(mh, headGeo, (i) => hp.getY(i) < seatY + 0.03, { skin: true })
    console.log('[graft-scale]', +scale.toFixed(3), 'mhHead', mhHead.n, 'wrists', mhWristL.n, mhWristR.n)
    const headMat = skinMat.clone()
    headMat.polygonOffset = true
    headMat.polygonOffsetFactor = -1
    headMat.polygonOffsetUnits = -1
    attachGraft(mh, headGeo, headMat, 'DonorHead', 'body')
  }

  const handGeo = extractKindGeo(donor, 'hand', 'forearm')
  if (handGeo) {
    transferByBodyScale(handGeo, donor, mh)
    const donL = geoSideRing(handGeo, 1, true)
    const donR = geoSideRing(handGeo, -1, true)
    const axisL = mhWristL.c.clone()
    axisL.x -= inset
    const axisR = mhWristR.c.clone()
    axisR.x += inset
    if (mhWristL.n && donL.n) translateGeo(handGeo, axisL.clone().sub(donL.c), 1)
    if (mhWristR.n && donR.n) translateGeo(handGeo, axisR.clone().sub(donR.c), -1)
    if (mhWristL.n && mhWristL.r > 0) matchWristRadius(handGeo, 1, axisL, mhWristL.r * 1.06)
    if (mhWristR.n && mhWristR.r > 0) matchWristRadius(handGeo, -1, axisR, mhWristR.r * 1.06)
    paintHandSkinFromBones(mh, handGeo)
    shortenGraftedFingers(handGeo, 0.8)
    const pos = handGeo.attributes.position
    let minL = Infinity
    let maxL = -Infinity
    let minR = Infinity
    let maxR = -Infinity
    for (let i = 0; i < pos.count; i++) {
      const ax = Math.abs(pos.getX(i))
      if (pos.getX(i) >= 0) {
        minL = Math.min(minL, ax)
        maxL = Math.max(maxL, ax)
      } else {
        minR = Math.min(minR, ax)
        maxR = Math.max(maxR, ax)
      }
    }
    copyNearestOnMask(
      mh,
      handGeo,
      (i) => {
        const left = pos.getX(i) >= 0
        const ax = Math.abs(pos.getX(i))
        const minAx = left ? minL : minR
        const span = Math.max(1e-4, (left ? maxL : maxR) - minAx)
        return (ax - minAx) / span < 0.32
      },
      { skin: true, normal: true },
    )
    attachGraft(mh, handGeo, skinMat, 'DonorHands', 'body')
  }

  cropReplacedParts(mhRoot)
  if (headGeo) {
    fitMhThroatToJaw(mh, headGeo)
    slimNeckShoulderJunction(mh)
  }

  for (const mesh of skinnedMeshes(donorRoot)) {
    if (!/^(eyes|eyelashes)$/i.test(mesh.name)) continue
    const geo = mesh.geometry.clone()
    transferByBodyScale(geo, mesh, mh, donor)
    translateGeo(geo, headDelta)
    pinToBone(mh, geo, 'mixamorigHead')
    const srcMat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as MeshPhysicalMaterial
    const mapped = srcMat.map ?? null
    const isLash = /lash/i.test(mesh.name)
    const mat = new MeshPhysicalMaterial({
      map: mapped,
      color: isLash ? '#1a1210' : mapped ? '#ffffff' : '#f2ebe3',
      roughness: isLash ? 0.7 : 0.18,
      metalness: 0,
      clearcoat: isLash ? 0 : 0.55,
      clearcoatRoughness: 0.16,
      envMapIntensity: 0.45,
      side: FrontSide,
    })
    attachGraft(mh, geo, mat, isLash ? 'DonorLashes' : 'DonorEyes', isLash ? 'facewear' : 'eyes')
  }

  if (opts.hair !== false) {
    const hairSrc = skinnedMeshes(donorRoot).find((m) => /^hair$/i.test(m.name))
    if (hairSrc) {
      const geo = hairSrc.geometry.clone()
      transferByBodyScale(geo, hairSrc, mh, donor)
      translateGeo(geo, headDelta)
      const hp = geo.attributes.position
      filterTriangles(geo, (a, b, c) => {
        const throughBack = (i: number) => hp.getY(i) < 1.5 && hp.getZ(i) < -0.04
        return !(throughBack(a) && throughBack(b) && throughBack(c))
      })
      pinToBone(mh, geo, 'mixamorigHead')
      const srcMat = (Array.isArray(hairSrc.material) ? hairSrc.material[0] : hairSrc.material) as MeshPhysicalMaterial
      const mapped = srcMat.map ?? null
      const mat = new MeshPhysicalMaterial({
        map: mapped,
        color: mapped ? '#ffffff' : '#1a1410',
        roughness: 0.68,
        metalness: 0,
        sheen: 0.16,
        sheenColor: new Color('#2a1810'),
        envMapIntensity: 0.35,
        side: FrontSide,
      })
      attachGraft(mh, geo, mat, 'DonorHair', 'hair')
      mhRoot.traverse((o) => {
        if (o.name === 'OutfitHair' || o.name === 'OutfitBrows') o.visible = false
      })
    }
  }

  mhRoot.traverse((o) => {
    if (o.name === 'OutfitBrows') o.visible = false
  })

  console.log('[graft]', JSON.stringify({
    head: headGeo ? geoSpan(headGeo) : null,
    hands: handGeo ? geoSpan(handGeo) : null,
    eyes: skinnedMeshes(donorRoot).some((m) => /^eyes$/i.test(m.name)),
  }))
}

function attachHeadAsset(
  body: SkinnedMesh,
  sourceRoot: Object3D | undefined,
  mat: MeshPhysicalMaterial,
  name: string,
  fit: 'hair' | 'brows',
) {
  if (!sourceRoot) return null
  const src = firstMesh(sourceRoot)
  if (!src) return null
  src.updateWorldMatrix(true, false)
  const geo = src.geometry.clone()
  if (fit === 'hair') fitHairToHead(body, geo)
  else fitBrowsToHead(body, geo)
  geo.computeVertexNormals()
  geo.computeBoundingBox()
  geo.computeBoundingSphere()
  pinToBone(body, geo, 'mixamorigHead')
  const mesh = new SkinnedMesh(geo, mat)
  mesh.name = name
  mesh.userData.outfitSlot = fit === 'hair' ? 'hair' : 'facewear'
  mesh.userData.generatedOutfit = true
  mesh.renderOrder = fit === 'hair' ? 3 : 2
  mesh.frustumCulled = false
  mesh.castShadow = true
  mesh.receiveShadow = true
  ;(body.parent ?? body).add(mesh)
  bindLike(body, mesh)
  const box = geo.boundingBox
  console.log('[head-asset]', name, {
    parent: (body.parent ?? body).name,
    bone: body.skeleton.bones.find((b) => b.name === 'mixamorigHead')?.name,
    min: box ? [+box.min.x.toFixed(3), +box.min.y.toFixed(3), +box.min.z.toFixed(3)] : null,
    max: box ? [+box.max.x.toFixed(3), +box.max.y.toFixed(3), +box.max.z.toFixed(3)] : null,
  })
  return mesh
}

/** Bind an authored garment mesh to a body by copying the nearest body vertex's weights. */
export function copyNearestSkin(src: SkinnedMesh, dstGeo: BufferGeometry) {
  const sp = src.geometry.attributes.position
  const sidx = src.geometry.attributes.skinIndex
  const swt = src.geometry.attributes.skinWeight
  const dp = dstGeo.attributes.position
  const step = Math.max(0.06, heightOf(src).h * 0.03)
  const buckets = new Map<number, number[]>()
  for (let j = 0; j < sp.count; j++) {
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

export function tubeAlong(points: Vector3[], boneIds: number[], r0: number, r1: number, segPhi = 12) {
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
    if (t.lengthSq() < 1e-8) t.set(0, 0, 1)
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
      // Flatten the sole (negative N is downward-ish after pose; squash the bottom of the tube).
      const squash = s < 0 ? 0.42 : 1
      positions.push(
        points[i].x + (N.x * c + B.x * s * squash) * r,
        points[i].y + (N.y * c + B.y * s * squash) * r,
        points[i].z + (N.z * c + B.z * s * squash) * r,
      )
      uvs.push(u, 1 - i / Math.max(1, n - 1))
      ids.push(boneIds[i], boneIds[Math.min(n - 1, i + 1)], boneIds[Math.max(0, i - 1)], 0)
      ws.push(0.78, 0.16, 0.06, 0)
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

export function attachBareFeet(body: SkinnedMesh, mat: MeshPhysicalMaterial, dim: Dim) {
  const h = dim.h
  for (const side of ['Left', 'Right'] as const) {
    const ankle = bindBonePos(body, new RegExp(`^${side}Foot$`, 'i'))
    const toe = bindBonePos(body, new RegExp(`^${side}ToeBase$`, 'i'))
    const tipBone = bindBonePos(body, new RegExp(`^${side}Toe_End$`, 'i'))
    if (!ankle || !toe) continue
    const forward = (tipBone?.p ?? toe.p).clone().sub(ankle.p)
    forward.y = 0
    if (forward.lengthSq() < 1e-8) forward.set(0, 0, 1)
    forward.normalize()
    const out = new Vector3().crossVectors(forward, new Vector3(0, 1, 0)).normalize()
    const stations = [
      { d: -h * 0.03, w: h * 0.017, top: 0.07, bone: ankle.i },
      { d: h * 0.002, w: h * 0.02, top: Math.max(0.12, ankle.p.y * 0.7), bone: ankle.i },
      { d: h * 0.05, w: h * 0.021, top: 0.05, bone: toe.i },
      { d: h * 0.1, w: h * 0.023, top: 0.032, bone: toe.i },
      { d: h * 0.135, w: h * 0.015, top: 0.02, bone: tipBone?.i ?? toe.i },
    ]
    const positions: number[] = []
    const uvs: number[] = []
    const ids: number[] = []
    const ws: number[] = []
    const indices: number[] = []
    const segPhi = 14
    const ground = 0.006
    for (let s = 0; s < stations.length; s++) {
      const st = stations[s]
      const cx = ankle.p.x + forward.x * st.d
      const cz = ankle.p.z + forward.z * st.d
      for (let ip = 0; ip <= segPhi; ip++) {
        const u = ip / segPhi
        const ang = u * Math.PI * 2
        const cl = Math.cos(ang)
        const sl = Math.sin(ang)
        const y = sl >= 0 ? ground + st.top * (0.35 + 0.65 * sl) : ground + st.top * 0.12 * (1 + sl)
        const lateral = cl * st.w
        positions.push(cx + out.x * lateral, y, cz + out.z * lateral)
        uvs.push(u, 1 - s / (stations.length - 1))
        const next = stations[Math.min(stations.length - 1, s + 1)]
        ids.push(st.bone, next.bone, 0, 0)
        ws.push(0.82, 0.18, 0, 0)
      }
    }
    const cols = segPhi + 1
    for (let s = 0; s < stations.length - 1; s++) {
      for (let ip = 0; ip < segPhi; ip++) {
        const a = s * cols + ip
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
    bindGenerated(body, geo, mat.clone(), `OutfitFoot${side}`, 'body')
  }
}

export function attachShirtCollar(body: SkinnedMesh, shirt: SkinnedMesh | undefined, mat: MeshPhysicalMaterial, dim: Dim) {
  const y = (t: number) => yAt(dim, t)
  const neckY = y(0.848)
  const sampled =
    (shirt ? torsoBandRadius(shirt, neckY - dim.h * 0.02, neckY + dim.h * 0.01, 0.7) : 0) || dim.h * 0.048
  attachLathe(
    body,
    mat,
    'OutfitShirtCollar',
    'shirt',
    dim,
    [
      { y: y(0.862), r: sampled * 1.02 },
      { y: y(0.852), r: sampled * 1.22 },
      { y: y(0.84), r: sampled * 1.08 },
    ],
    0.86,
    0.84,
    Math.PI / 2 + 0.55,
    Math.PI * 2 - 1.1,
    0,
    0,
    'neck',
  )
  attachLathe(
    body,
    mat.clone(),
    'OutfitShirtPlacket',
    'shirt',
    dim,
    [
      { y: y(0.82), r: sampled * 1.35 },
      { y: y(0.7), r: sampled * 1.55 },
      { y: y(0.56), r: sampled * 1.62 },
    ],
    0.74,
    0.56,
    Math.PI / 2 - 0.09,
    0.18,
    0,
    0,
  )
}

function addClothFolds(geo: BufferGeometry, amt: number, dim: Dim) {
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const r = Math.hypot(x, z) || 1e-4
    const phi = Math.atan2(z, x)
    const hem = Math.max(0, 1 - (y - dim.minY) / dim.h)
    const fold = Math.sin(phi * 8 + y * 1.4) * amt * hem
    pos.setX(i, x + (x / r) * fold)
    pos.setZ(i, z + (z / r) * fold)
  }
  geo.computeVertexNormals()
}

function attachHood(body: SkinnedMesh, mat: MeshPhysicalMaterial, dim: Dim) {
  const y = (t: number) => yAt(dim, t)
  const neckR = dim.h * 0.072
  const mesh = attachLathe(
    body,
    mat,
    'OutfitRobeHood',
    'robe',
    dim,
    [
      { y: y(0.88), r: neckR * 0.5 },
      { y: y(0.84), r: neckR * 0.95 },
      { y: y(0.78), r: neckR * 1.18 },
      { y: y(0.7), r: neckR * 0.9 },
      { y: y(0.64), r: neckR * 0.32 },
    ],
    0.88,
    0.68,
    Math.PI + 0.45,
    Math.PI - 0.9,
    6,
    dim.h * 0.01,
  )
  const pos = mesh.geometry.attributes.position
  const back = dim.h * 0.07
  for (let i = 0; i < pos.count; i++) {
    const yy = pos.getY(i)
    const drop = Math.max(0, (y(0.86) - yy) / dim.h)
    pos.setZ(i, pos.getZ(i) - back - drop * dim.h * 0.08)
  }
  const neck = Math.max(0, boneIndex(body, 'neck'))
  const spine2 = Math.max(0, boneIndexNamed(body, /^Spine2$/))
  const spine1 = Math.max(0, boneIndexNamed(body, /^Spine1$/))
  const ids: number[] = []
  const ws: number[] = []
  const top = y(0.88)
  const bot = y(0.64)
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, Math.max(0, (top - pos.getY(i)) / Math.max(0.01, top - bot)))
    ids.push(neck, spine2, spine1, 0)
    ws.push(0.7 - 0.48 * t, 0.22 + 0.26 * t, 0.08 + 0.22 * t, 0)
  }
  mesh.geometry.setAttribute('skinIndex', new Uint16BufferAttribute(ids, 4))
  mesh.geometry.setAttribute('skinWeight', new Float32BufferAttribute(ws, 4))
  mesh.geometry.computeVertexNormals()
}

/**
 * Open Hogwarts / travelling robe: fitted Mixamo bodice, hanging cloth skirt
 * to the floor, Mixamo arm sleeves, hood at rest. Open down the front.
 */
export function attachFittedCoat(
  body: SkinnedMesh,
  thorax: SkinnedMesh | undefined,
  mat: MeshPhysicalMaterial,
  dim: Dim,
) {
  const y = (t: number) => yAt(dim, t)
  const chestR =
    (thorax ? torsoBandRadius(thorax, y(0.66), y(0.76), 0.55) : 0) || dim.h * 0.11
  const waistR =
    (thorax ? torsoBandRadius(thorax, y(0.52), y(0.62), 0.6) : 0) || chestR * 0.96
  const hipR = Math.max(chestR * 1.1, dim.h * 0.135)
  if (thorax) {
    makeGarment(thorax, mat.clone(), {
      name: 'OutfitRobeBodice',
      slot: 'robe',
      keep: (kind, yy, d) => {
        const t = (yy - d.minY) / d.h
        if (t > 0.92) return false
        return kind === 'spine' || kind === 'hip' || kind === 'neck' || kind === 'shoulder'
      },
      inflate: () => 0.012 * dim.h,
      openFront: true,
      openScale: 0.3,
      subdiv: 1,
    })
    makeGarment(thorax, mat.clone(), {
      name: 'OutfitRobeShoulders',
      slot: 'robe',
      keep: (kind) => kind === 'arm' || kind === 'shoulder' || kind === 'forearm',
      inflate: () => 0.016 * dim.h,
      subdiv: 1,
    })
  }
  makeGarment(body, mat.clone(), {
    name: 'OutfitRobeSleeves',
    slot: 'robe',
    keep: (kind) => kind === 'arm' || kind === 'forearm' || kind === 'shoulder',
    inflate: () => 0.018 * dim.h,
    subdiv: 1,
  })
  const robe = attachLathe(
    body,
    mat.clone(),
    'OutfitRobe',
    'robe',
    dim,
    [
      { y: y(0.8), r: chestR * 1.14 },
      { y: y(0.72), r: chestR * 1.08 },
      { y: y(0.58), r: waistR * 1.06 },
      { y: y(0.46), r: hipR * 1.1 },
      { y: y(0.32), r: hipR * 1.24 },
      { y: y(0.18), r: hipR * 1.4 },
      { y: y(0.06), r: hipR * 1.5 },
      { y: y(0.002), r: hipR * 1.56 },
    ],
    0.7,
    0.01,
    Math.PI / 2 + 0.16,
    Math.PI * 2 - 0.32,
    14,
    dim.h * 0.018,
  )
  addClothFolds(robe.geometry, dim.h * 0.014, dim)
  attachHood(body, mat.clone(), dim)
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
    return (kept(a) ? 1 : 0) + (kept(b) ? 1 : 0) + (kept(c) ? 1 : 0) >= (opts.keepVotes ?? 2)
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
    filterTriangles(geo, (a, b, c) => !(inWedge(a) && inWedge(b) && inWedge(c)))
    for (let i = 0; i < pos.count; i++) {
      if (!inWedge(i)) continue
      const x = pos.getX(i)
      const side = x >= 0 ? 1 : -1
      pos.setX(i, side * openX)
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

export function pullHemDown(mesh: SkinnedMesh, drop: number, bandFrac = 0.28) {
  const pos = mesh.geometry.attributes.position
  const dim = heightOf(mesh)
  const band = dim.h * bandFrac
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    const d = y - dim.minY
    if (d < band) pos.setY(i, y - drop * (1 - d / band))
  }
  mesh.geometry.computeVertexNormals()
}

const UE_SIMPLE: Record<string, string> = {
  root: 'mixamorigHips',
  pelvis: 'mixamorigHips',
  spine_01: 'mixamorigSpine',
  spine_02: 'mixamorigSpine1',
  spine_03: 'mixamorigSpine2',
  neck_01: 'mixamorigNeck',
  head: 'mixamorigHead',
}

const UE_SIDED: Record<string, string> = {
  clavicle: 'Shoulder',
  upperarm: 'Arm',
  lowerarm: 'ForeArm',
  hand: 'Hand',
  thigh: 'UpLeg',
  calf: 'Leg',
  foot: 'Foot',
  ball: 'ToeBase',
}

const UE_FINGER: Record<string, string> = {
  index: 'HandIndex',
  middle: 'HandMiddle',
  pinky: 'HandPinky',
  ring: 'HandRing',
  thumb: 'HandThumb',
}

function ueBoneToMixamo(name: string): string | null {
  const n = name.toLowerCase()
  if (UE_SIMPLE[n]) return UE_SIMPLE[n]
  const finger = n.match(/^(index|middle|pinky|ring|thumb)_0?(\d+)_([lr])$/)
  if (finger) {
    const side = finger[3] === 'l' ? 'Left' : 'Right'
    return `mixamorig${side}${UE_FINGER[finger[1]]}${finger[2]}`
  }
  const sided = n.match(/^(clavicle|upperarm|lowerarm|hand|thigh|calf|foot|ball)_([lr])$/)
  if (sided) {
    const side = sided[2] === 'l' ? 'Left' : 'Right'
    return `mixamorig${side}${UE_SIDED[sided[1]]}`
  }
  return null
}

function firstMesh(root: Object3D): Mesh | null {
  let found: Mesh | null = null
  root.traverse((o) => {
    const mesh = o as Mesh
    if (!found && mesh.isMesh && mesh.geometry?.attributes.position) found = mesh
  })
  return found
}

function isUeSkinned(mesh: Mesh): mesh is SkinnedMesh {
  const sk = mesh as SkinnedMesh
  return Boolean(sk.isSkinnedMesh && sk.skeleton?.bones.some((b) => /pelvis|spine_01|upperarm_l/i.test(b.name)))
}

function detachSkinAttrs(geo: BufferGeometry) {
  const idx = geo.attributes.skinIndex
  const wgt = geo.attributes.skinWeight
  if (!idx || !wgt) return
  const ids: number[] = []
  const ws: number[] = []
  for (let i = 0; i < idx.count; i++) {
    ids.push(idx.getX(i), idx.getY(i), idx.getZ(i), idx.getW(i))
    ws.push(wgt.getX(i), wgt.getY(i), wgt.getZ(i), wgt.getW(i))
  }
  geo.setAttribute('skinIndex', new Uint16BufferAttribute(ids, 4))
  geo.setAttribute('skinWeight', new Float32BufferAttribute(ws, 4))
}

function remapUeSkin(src: SkinnedMesh, body: SkinnedMesh, geo: BufferGeometry) {
  detachSkinAttrs(geo)
  const destIndex = new Map(body.skeleton.bones.map((b, i) => [b.name, i]))
  const hips = destIndex.get('mixamorigHips') ?? 0
  const map = src.skeleton.bones.map((b) => destIndex.get(ueBoneToMixamo(b.name) ?? '') ?? hips)
  const idx = geo.attributes.skinIndex
  if (!idx) return false
  for (let i = 0; i < idx.count; i++) {
    idx.setXYZW(i, map[idx.getX(i)] ?? hips, map[idx.getY(i)] ?? hips, map[idx.getZ(i)] ?? hips, map[idx.getW(i)] ?? hips)
  }
  return true
}

function scaleAboutCentroid(geo: BufferGeometry, scale: number, axes: 'xyz' | 'xz' = 'xyz') {
  const pos = geo.attributes.position
  let cx = 0
  let cy = 0
  let cz = 0
  for (let i = 0; i < pos.count; i++) {
    cx += pos.getX(i)
    cy += pos.getY(i)
    cz += pos.getZ(i)
  }
  cx /= pos.count
  cy /= pos.count
  cz /= pos.count
  const sy = axes === 'xz' ? 1 : scale
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(i, cx + (pos.getX(i) - cx) * scale, cy + (pos.getY(i) - cy) * sy, cz + (pos.getZ(i) - cz) * scale)
  }
}

export function attachAuthored(
  body: SkinnedMesh,
  sourceRoot: Object3D | undefined,
  mat: MeshPhysicalMaterial,
  name: string,
  slot: string,
  layer: 2 | 3,
  opts?: {
    scale?: number
    scaleAxes?: 'xyz' | 'xz'
    lift?: number
    nudgeZ?: number
    inflate?: number
    clipFace?: boolean
  },
) {
  if (!sourceRoot) return null
  const src = firstMesh(sourceRoot)
  if (!src) return null
  src.updateWorldMatrix(true, false)
  const geo = src.geometry.clone()
  if (isUeSkinned(src) && geo.attributes.skinIndex) remapUeSkin(src, body, geo)
  else copyNearestSkin(body, geo)
  if (opts?.scale && opts.scale !== 1) scaleAboutCentroid(geo, opts.scale, opts.scaleAxes ?? 'xyz')
  if (opts?.inflate) {
    geo.computeVertexNormals()
    const p = geo.attributes.position
    const n = geo.attributes.normal
    for (let i = 0; i < p.count; i++) {
      p.setXYZ(i, p.getX(i) + n.getX(i) * opts.inflate, p.getY(i) + n.getY(i) * opts.inflate, p.getZ(i) + n.getZ(i) * opts.inflate)
    }
  }
  if (opts?.lift || opts?.nudgeZ) {
    const p = geo.attributes.position
    const lift = opts.lift ?? 0
    const nudgeZ = opts.nudgeZ ?? 0
    for (let i = 0; i < p.count; i++) {
      p.setXYZ(i, p.getX(i), p.getY(i) + lift, p.getZ(i) + nudgeZ)
    }
  }
  if (opts?.clipFace) {
    const p = geo.attributes.position
    const front = (i: number) => p.getZ(i) > 0.01 && p.getY(i) < 1.61
    if (!geo.index) geo.setIndex([...Array(p.count).keys()])
    filterTriangles(geo, (a, b, c) => !(front(a) && front(b) && front(c)))
  }
  const mesh = new SkinnedMesh(geo, mat)
  mesh.name = name
  mesh.userData.outfitSlot = slot
  mesh.userData.generatedOutfit = true
  mesh.userData.clothLayer = layer
  mesh.renderOrder = layer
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

const _gloveUp = new Vector3(0, 1, 0)
const _gloveDir = new Vector3()
const _gloveQuat = new Quaternion()
const _gloveMat = new Matrix4()

function tubeBetween(a: Vector3, b: Vector3, r0: number, r1: number, radial = 12) {
  _gloveDir.copy(b).sub(a)
  const len = _gloveDir.length()
  if (len < 0.004) return null
  const geo = new CylinderGeometry(r1, r0, len, radial, 1, false)
  geo.translate(0, len / 2, 0)
  _gloveQuat.setFromUnitVectors(_gloveUp, _gloveDir.normalize())
  geo.applyMatrix4(_gloveMat.makeRotationFromQuaternion(_gloveQuat))
  geo.translate(a.x, a.y, a.z)
  return geo
}

/** Smooth leather gloves on the T-pose mesh hands — not a body-vert copy. */
export function makeLeatherGloves(body: SkinnedMesh, _searchRoot: Object3D, mat: MeshPhysicalMaterial) {
  const kinds = kindsFromGeo(body.geometry, body.skeleton.bones)
  const pos = body.geometry.attributes.position
  const parts: BufferGeometry[] = []
  const push = (geo: BufferGeometry | null) => {
    if (geo) parts.push(geo)
  }
  for (const side of [1, -1]) {
    let minX = Infinity
    let maxX = -Infinity
    let minY = Infinity
    let maxY = -Infinity
    let minZ = Infinity
    let maxZ = -Infinity
    let n = 0
    let cx = 0
    let cy = 0
    let cz = 0
    for (let i = 0; i < pos.count; i++) {
      if (kinds[i] !== 'hand') continue
      const x = pos.getX(i)
      if (side > 0 ? x < 0.05 : x > -0.05) continue
      const y = pos.getY(i)
      const z = pos.getZ(i)
      minX = Math.min(minX, x)
      maxX = Math.max(maxX, x)
      minY = Math.min(minY, y)
      maxY = Math.max(maxY, y)
      minZ = Math.min(minZ, z)
      maxZ = Math.max(maxZ, z)
      cx += x
      cy += y
      cz += z
      n++
    }
    if (n < 8) continue
    cx /= n
    cy /= n
    cz /= n
    const wristX = side > 0 ? minX : maxX
    const tipX = side > 0 ? maxX : minX
    const wrist = new Vector3(wristX, cy, cz)
    const palm = new Vector3(cx, cy, cz)
    const tip = new Vector3(tipX + side * 0.012, cy - 0.004, cz)
    push(tubeBetween(wrist, palm, 0.03, 0.034, 14))
    const palmBall = new SphereGeometry(1, 14, 10)
    palmBall.scale(0.038, 0.028, 0.032)
    palmBall.translate(palm.x, palm.y, palm.z)
    parts.push(palmBall)
    const zSpread = [0.018, 0.006, -0.006, -0.016]
    const ySpread = [0.006, 0.01, 0.008, 0.002]
    const radii = [0.011, 0.012, 0.011, 0.009]
    for (let f = 0; f < 4; f++) {
      const base = new Vector3(cx + side * 0.01, cy + ySpread[f], cz + zSpread[f])
      const end = new Vector3(tip.x, cy + ySpread[f] - 0.004, cz + zSpread[f])
      push(tubeBetween(base, end, radii[f], radii[f] * 0.72))
    }
    const thumbBase = new Vector3(cx - side * 0.004, cy - 0.004, cz + 0.02)
    const thumbTip = new Vector3(cx + side * 0.02, cy - 0.018, cz + 0.038)
    push(tubeBetween(thumbBase, thumbTip, 0.013, 0.01))
  }
  if (!parts.length) return null
  const merged = mergeGeometries(parts, false)
  parts.forEach((g) => g.dispose())
  if (!merged) return null
  merged.computeVertexNormals()
  copyNearestSkin(body, merged)
  const mesh = new SkinnedMesh(merged, mat)
  mesh.name = 'OutfitGloves'
  mesh.userData.outfitSlot = 'handwear'
  mesh.userData.generatedOutfit = true
  mesh.userData.clothLayer = 2
  mesh.renderOrder = 2
  mesh.frustumCulled = false
  mesh.castShadow = true
  mesh.receiveShadow = true
  body.parent?.add(mesh)
  bindLike(body, mesh)
  return mesh
}

export function applyBodyShape(
  root: Object3D,
  shape: { masculine?: number; feminine?: number; muscular?: number },
) {
  root.traverse((o) => {
    const mesh = o as SkinnedMesh
    if (!mesh.isMesh || !mesh.morphTargetDictionary || !mesh.morphTargetInfluences) return
    const set = (name: string, v: number) => {
      const i = mesh.morphTargetDictionary![name]
      if (i != null) mesh.morphTargetInfluences![i] = v
    }
    if (shape.masculine != null) set('bodyMasculine', shape.masculine)
    if (shape.feminine != null) set('bodyFeminine', shape.feminine)
    if (shape.muscular != null) set('bodyMuscular', shape.muscular)
  })
}

/** Collapse morph targets into bind-pose positions so clothes sample the shaped body. */
export function bakeBodyMorphs(root: Object3D) {
  root.traverse((o) => {
    const mesh = o as SkinnedMesh
    if (!mesh.isMesh || !mesh.morphTargetInfluences || !mesh.geometry.morphAttributes.position) return
    const geo = mesh.geometry
    const pos = geo.attributes.position
    const morphs = geo.morphAttributes.position
    if (!morphs) return
    const inf = mesh.morphTargetInfluences
    const next = pos.clone()
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i)
      let y = pos.getY(i)
      let z = pos.getZ(i)
      for (let m = 0; m < inf.length; m++) {
        const w = inf[m]
        const attr = morphs[m]
        if (!w || !attr) continue
        x += attr.getX(i) * w
        y += attr.getY(i) * w
        z += attr.getZ(i) * w
      }
      next.setXYZ(i, x, y, z)
    }
    geo.setAttribute('position', next)
    geo.morphAttributes = {}
    mesh.morphTargetInfluences = []
    mesh.morphTargetDictionary = {}
    geo.computeVertexNormals()
  })
}

/**
 * Dress the nude base. Eyebrows are part of the face. Hair is a slotted asset
 * pinned to the head bone so later cuts can swap and still fit. Clothing is
 * paused until this base stands and walks correctly.
 */
export function dressOutfit(
  root: Object3D,
  colors: OutfitColors,
  maps: OutfitMaps,
  loadout: WardrobeLoadout = combatLoadout(false),
  kit?: ClothesKit,
) {
  removeGenerated(root)
  const body = findBody(root)

  for (const mesh of skinnedMeshes(root)) {
    mesh.frustumCulled = false
    mesh.castShadow = true
    mesh.receiveShadow = true
    const part = classifyMesh(mesh.name)
    mesh.userData.outfitSlot = part
    if (part === 'hair') tintMesh(mesh, colors.hair, maps, part)
    else if (part === 'shirt' || part === 'trousers' || part === 'shoes') {
      mesh.visible = false
    } else if (part === 'eyes') {
      mesh.visible = true
    } else if (part === 'body') {
      mesh.visible = true
      replaceMaterial(mesh, skinMaterial(colors.skin ?? '#c4a07a'))
    }
  }

  if (!body) return
  flattenLumbarShelf(root)
  blendLumbarSkin(root)
  blendThoracicSkin(root)
  flattenThoracicShelf(root)
  straightenUpperBack(root)

  const hairMat = new MeshPhysicalMaterial({
    color: colors.hair,
    roughness: 0.68,
    metalness: 0,
    sheen: 0.18,
    sheenColor: new Color(colors.hair).lerp(new Color('#2a1810'), 0.25),
    sheenRoughness: 0.78,
    side: FrontSide,
  })
  const browMat = new MeshPhysicalMaterial({
    color: new Color(colors.hair).lerp(new Color('#1a100c'), 0.55),
    roughness: 0.72,
    metalness: 0,
    side: FrontSide,
  })
  attachHeadAsset(body, kit?.eyebrows, browMat, 'OutfitBrows', 'brows')
  if (loadout.hair) attachHeadAsset(body, kit?.hair, hairMat, 'OutfitHair', 'hair')
}

export function slotMesh(root: Object3D, slot: OutfitSlot): Object3D | null {
  let found: Object3D | null = null
  root.traverse((o) => {
    if (o.userData.outfitSlot === slot && o.visible) found = o
  })
  return found
}

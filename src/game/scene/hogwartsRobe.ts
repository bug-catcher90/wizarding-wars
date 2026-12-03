import { Color, Mesh, MeshPhysicalMaterial, Object3D, type Texture } from 'three'
import { makeHatGeometry } from './gown'
import { isHoodieMesh, isShirtMesh, isShoeMesh, isTrouserMesh } from './mixamoRig'

export { makeHatGeometry }

function clothify(
  mat: MeshPhysicalMaterial,
  color: string,
  maps: { diff?: Texture; nor?: Texture; rough?: Texture },
  sheen = 0.35,
) {
  mat.color.set(color)
  if (maps.diff) mat.map = maps.diff
  if (maps.nor) mat.normalMap = maps.nor
  if (maps.rough) mat.roughnessMap = maps.rough
  mat.roughness = 0.72
  mat.metalness = 0.02
  mat.sheen = sheen
  mat.sheenColor = new Color(color).lerp(new Color('#fff4d8'), 0.2)
  mat.sheenRoughness = 0.62
  mat.envMapIntensity = 0.4
  mat.needsUpdate = true
}

/** Keep Mixamo shirt + trousers, hide hoodie/sneakers, tint hair. */
export function dressHogwarts(
  root: Object3D,
  opts: {
    hair: string
    frost: boolean
    shirt: string
    trousers: string
    cottonDiff: Texture
    woolDiff: Texture
    fabricNor: Texture
    fabricRough: Texture
  },
) {
  root.traverse((o) => {
    const mesh = o as Mesh
    if (!mesh.isMesh) return
    mesh.frustumCulled = false
    mesh.castShadow = true
    mesh.receiveShadow = true
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    const matNames = mats.map((m) => m?.name || '').join(' ')
    if (isShoeMesh(mesh.name, matNames) || isHoodieMesh(mesh.name)) {
      mesh.visible = false
      return
    }
    mats.forEach((raw, i) => {
      const mat = (raw as MeshPhysicalMaterial).clone()
      if (Array.isArray(mesh.material)) mesh.material[i] = mat
      else mesh.material = mat
      const mn = (mat.name || '').toLowerCase()
      const name = mesh.name.toLowerCase()
      if (mn.includes('hair') || name.includes('hair')) {
        mat.color.set(opts.hair)
        if (opts.frost) mat.color.lerp(new Color('#f2f6fb'), 0.35)
        return
      }
      if (isShirtMesh(mesh.name)) {
        clothify(mat, opts.shirt, { diff: opts.cottonDiff, nor: opts.fabricNor, rough: opts.fabricRough }, 0.22)
        return
      }
      if (isTrouserMesh(mesh.name)) {
        clothify(mat, opts.trousers, { diff: opts.woolDiff, nor: opts.fabricNor, rough: opts.fabricRough }, 0.28)
      }
    })
  })
}

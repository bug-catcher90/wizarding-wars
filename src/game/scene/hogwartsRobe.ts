import { Color, Mesh, MeshPhysicalMaterial, Object3D } from 'three'
import { makeHatGeometry } from './gown'

export { makeHatGeometry }

/** Tint Mixamo hair and hide modern street clothes. Robes are BoneFollow overlays in metres. */
export function dressHogwarts(
  root: Object3D,
  opts: {
    hair: string
    frost: boolean
  },
) {
  root.traverse((o) => {
    const mesh = o as Mesh
    if (!mesh.isMesh) return
    mesh.frustumCulled = false
    mesh.castShadow = true
    mesh.receiveShadow = true
    const name = mesh.name.toLowerCase()
    if (/^(bottoms|shoes)$/.test(name)) {
      mesh.visible = false
      return
    }
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    mats.forEach((raw, i) => {
      const mat = (raw as MeshPhysicalMaterial).clone()
      if (Array.isArray(mesh.material)) mesh.material[i] = mat
      else mesh.material = mat
      const mn = (mat.name || '').toLowerCase()
      if (mn.includes('hair') || name.includes('hair')) {
        mat.color.set(opts.hair)
        if (opts.frost) mat.color.lerp(new Color('#f2f6fb'), 0.35)
      }
    })
  })
}

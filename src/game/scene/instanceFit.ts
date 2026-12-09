import { Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { BAY, type BayAsset } from '../../data/bayManifest'
import { DRESS, type DressAsset } from '../../data/dressManifest'
import { KIT, type KitAsset } from '../../data/kitManifest'

export type FitAsset = KitAsset | DressAsset | BayAsset

const warned = new Set<string>()

/** The record that owns a placed id, whether it lives in the village kit or the dress kit. */
export function assetRecord(id: string): FitAsset | undefined {
  return KIT[id] ?? DRESS[id] ?? BAY[id]
}

function inDev() {
  try {
    return import.meta.env?.DEV === true
  } catch {
    return false
  }
}

/** Scale that turns the owning mesh's native meters into the requested meters. Once. */
export function fitScale(asset: string, sx: number, sy: number, sz: number): [number, number, number] {
  const size = assetRecord(asset)?.size
  if (!size || size[0] === 0 || size[1] === 0 || size[2] === 0) {
    if (inDev() && !warned.has(asset)) {
      warned.add(asset)
      console.warn(`[bellhollow] unknown kit id "${asset}" — instance scale left unfitted`)
    }
    return [1, 1, 1]
  }
  return [sx / size[0], sy / size[1], sz / size[2]]
}

const quat = new Quaternion()
const scale = new Vector3()
const pos = new Vector3()
const euler = new Euler()

export type FitItem = {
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
}

/** The instance matrix KitBatch writes. Scale is in mesh space, then the yaw/pitch. */
export function composeInstance(item: FitItem, matrix: Matrix4) {
  const fitted = fitScale(item.asset, item.sx, item.sy, item.sz)
  euler.set(item.rx ?? 0, item.ry ?? 0, item.rz ?? 0)
  quat.setFromEuler(euler)
  scale.set(fitted[0], fitted[1], fitted[2])
  pos.set(item.x, item.y, item.z)
  matrix.compose(pos, quat, scale)
  return matrix
}

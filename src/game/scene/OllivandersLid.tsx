import { useGLTF, useTexture } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { Group, Matrix4, Mesh, MeshStandardMaterial, NoColorSpace, RepeatWrapping, SRGBColorSpace, Vector3, type Texture } from 'three'
import { BAY_FILE } from '../../data/bayManifest'
import { INSTANCES } from '../../data/valley'
import { counterLidAngle, setCounterLidOpen, tickCounterLid } from '../counterLid'
import { composeInstance } from './instanceFit'

function stamp(tex: Texture, color = true) {
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.colorSpace = color ? SRGBColorSpace : NoColorSpace
  tex.anisotropy = 4
}

function findMesh(root: Group, name: string) {
  const node = root.getObjectByName(name)
  if (!node) return null
  if ((node as Mesh).isMesh) return node as Mesh
  let found: Mesh | null = null
  node.traverse((child) => {
    if (!found && (child as Mesh).isMesh) found = child as Mesh
  })
  return found
}

function closedGeometry(source: Mesh, root: Group) {
  source.updateWorldMatrix(true, false)
  root.updateWorldMatrix(true, false)
  const rel = new Matrix4().copy(root.matrixWorld).invert().multiply(source.matrixWorld)
  const geometry = source.geometry.clone()
  geometry.applyMatrix4(rel)
  return geometry
}

/** The south counter leaf. It swings up about the hinge so the passage opens. */
export function OllivandersLid() {
  const bay = useGLTF(BAY_FILE)
  const maps = useTexture({
    walnut: '/textures/ollivanders/furniture_diff.jpg',
    walnutNor: '/textures/ollivanders/furniture_nor.png',
    walnutRough: '/textures/ollivanders/furniture_rough.jpg',
  })
  const root = useRef<Group>(null)
  const placed = useMemo(() => new Matrix4(), [])
  const spin = useMemo(() => new Matrix4(), [])
  const pivot = useMemo(() => new Matrix4(), [])
  const back = useMemo(() => new Matrix4(), [])
  const lid = useMemo(() => {
    stamp(maps.walnut)
    stamp(maps.walnutNor, false)
    stamp(maps.walnutRough, false)
    const mesh = findMesh(bay.scene, 'bay_ollivanders__counter_lid')
    if (!mesh) return null
    const geometry = closedGeometry(mesh, bay.scene)
    geometry.computeBoundingBox()
    const box = geometry.boundingBox
    const hinge = new Vector3()
    if (box) {
      // The exported pivot sits above the leaf. The north lip of the lid is the hinge.
      hinge.set((box.min.x + box.max.x) * 0.5, box.max.y, box.min.z)
    } else {
      hinge.set(1.02, -2.77, 1.25)
    }
    const material = new MeshStandardMaterial({
      map: maps.walnut,
      normalMap: maps.walnutNor,
      roughnessMap: maps.walnutRough,
      color: '#ffffff',
      roughness: 0.52,
      vertexColors: true,
    })
    return { geometry, hinge, material }
  }, [bay, maps])

  useFrame((_, dt) => {
    const group = root.current
    const item = INSTANCES.find((entry) => entry.asset === 'bay_ollivanders')
    if (!group || !item || !lid) return
    const forced = (window as Window & { __WW_COUNTER_LID__?: boolean }).__WW_COUNTER_LID__
    if (forced === true || forced === false) setCounterLidOpen(forced)
    tickCounterLid(dt)
    composeInstance(item, placed)
    pivot.makeTranslation(lid.hinge.x, lid.hinge.y, lid.hinge.z)
    spin.makeRotationX(counterLidAngle())
    back.makeTranslation(-lid.hinge.x, -lid.hinge.y, -lid.hinge.z)
    group.matrixAutoUpdate = false
    group.matrix.copy(placed).multiply(pivot).multiply(spin).multiply(back)
    group.matrixWorldNeedsUpdate = true
    void dt
  })

  if (!lid) return null
  return (
    <group ref={root}>
      <mesh geometry={lid.geometry} material={lid.material} castShadow receiveShadow />
    </group>
  )
}

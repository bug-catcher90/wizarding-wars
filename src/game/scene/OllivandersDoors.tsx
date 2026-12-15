import { useGLTF, useTexture } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { Group, Matrix4, Mesh, MeshStandardMaterial, NoColorSpace, RepeatWrapping, SRGBColorSpace, Vector3, type Texture } from 'three'
import { BAY_FILE } from '../../data/bayManifest'
import { OLLIVANDERS_DOORS, OLLIVANDERS_SHELL } from '../../data/shopAssembly'
import { INSTANCES } from '../../data/valley'
import { doorStates } from '../doors'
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

/** Parent transforms put the leaf back in the closed pose of the centred building. */
function closedGeometry(source: Mesh, root: Group) {
  source.updateWorldMatrix(true, false)
  root.updateWorldMatrix(true, false)
  const rel = new Matrix4().copy(root.matrixWorld).invert().multiply(source.matrixWorld)
  const geometry = source.geometry.clone()
  geometry.applyMatrix4(rel)
  return geometry
}

function hingeGltf(hinge: readonly number[]) {
  const hx = hinge[0] ?? 0
  const hy = hinge[1] ?? 0
  const hz = hinge[2] ?? 0
  const shell = OLLIVANDERS_SHELL
  return new Vector3(hx - shell.x, hz - shell.y, -hy - shell.z)
}

/** The shop's own leaves. Each one swings inward or outward about its north stile. */
export function OllivandersDoors() {
  const bay = useGLTF(BAY_FILE)
  const maps = useTexture({
    timber: '/textures/ollivanders/timber_diff.jpg',
    timberNor: '/textures/ollivanders/timber_nor.png',
    timberRough: '/textures/ollivanders/timber_rough.jpg',
    timberHeight: '/textures/ollivanders/timber_height.png',
    glassRough: '/textures/ollivanders/glass_rough.jpg',
  })
  const root = useRef<Group>(null)
  const placed = useMemo(() => new Matrix4(), [])
  const spin = useMemo(() => new Matrix4(), [])
  const pivot = useMemo(() => new Matrix4(), [])
  const back = useMemo(() => new Matrix4(), [])
  const leaves = useMemo(() => {
    stamp(maps.timber)
    stamp(maps.timberNor, false)
    stamp(maps.timberRough, false)
    stamp(maps.timberHeight, false)
    stamp(maps.glassRough, false)
    const timberMat = new MeshStandardMaterial({
      map: maps.timber,
      normalMap: maps.timberNor,
      roughnessMap: maps.timberRough,
      bumpMap: maps.timberHeight,
      bumpScale: 0.008,
      color: '#ffffff',
      roughness: 0.82,
      vertexColors: true,
    })
    const glassMat = new MeshStandardMaterial({
      color: '#c9d5cc',
      roughnessMap: maps.glassRough,
      roughness: 0.08,
      metalness: 0,
      transparent: true,
      opacity: 0.62,
    })
    return OLLIVANDERS_DOORS.flatMap((door) => {
      const timber = findMesh(bay.scene, `${door.id}__timber`)
      const glass = findMesh(bay.scene, `${door.id}__glass`)
      if (!timber || !glass) return []
      const pivot = bay.scene.getObjectByName(`olli_pivot_${door.id}`)
      const hinge = new Vector3()
      if (pivot) {
        pivot.updateWorldMatrix(true, false)
        hinge.setFromMatrixPosition(pivot.matrixWorld).applyMatrix4(new Matrix4().copy(bay.scene.matrixWorld).invert())
      } else {
        hinge.copy(hingeGltf(door.hinge))
      }
      return [
        {
          id: door.id,
          hinge,
          timber: closedGeometry(timber, bay.scene),
          glass: closedGeometry(glass, bay.scene),
          timberMat,
          glassMat,
        },
      ]
    })
  }, [bay, maps])

  useFrame(() => {
    const group = root.current
    const item = INSTANCES.find((entry) => entry.asset === 'bay_ollivanders')
    if (!group || !item) return
    composeInstance(item, placed)
    const states = doorStates()
    leaves.forEach((leaf, index) => {
      const node = group.children[index] as Group | undefined
      if (!node) return
      const side = leaf.id.endsWith('east') ? ':e:' : ':w:'
      const state = states.find((door) => door.spec.building === 'ollivanders' && door.spec.id.includes(side))
      const delta = state ? state.angle - state.spec.closed : 0
      pivot.makeTranslation(leaf.hinge.x, leaf.hinge.y, leaf.hinge.z)
      spin.makeRotationY(delta)
      back.makeTranslation(-leaf.hinge.x, -leaf.hinge.y, -leaf.hinge.z)
      node.matrixAutoUpdate = false
      node.matrix.copy(placed).multiply(pivot).multiply(spin).multiply(back)
    })
  })

  if (leaves.length === 0) return null
  return (
    <group ref={root}>
      {leaves.map((leaf) => (
        <group key={leaf.id}>
          <mesh geometry={leaf.timber} material={leaf.timberMat} castShadow receiveShadow />
          <mesh geometry={leaf.glass} material={leaf.glassMat} />
        </group>
      ))}
    </group>
  )
}

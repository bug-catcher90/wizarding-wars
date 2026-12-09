import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { Group, Mesh, type Material, type Object3D } from 'three'
import { KIT_FILE } from '../../data/kitManifest'
import { doorStates } from '../doors'

function findMesh(root: Object3D, name: string) {
  const node = root.getObjectByName(name)
  if (!node) return null
  if ((node as Mesh).isMesh) return node as Mesh
  let found: Mesh | null = null
  node.traverse((child) => {
    if (!found && (child as Mesh).isMesh) found = child as Mesh
  })
  return found
}

/** Door leaves are not instanced. Each one pivots on its hinge. */
export function DoorLeaves() {
  const gltf = useGLTF(KIT_FILE)
  const root = useRef<Group>(null)
  const parts = useMemo(() => {
    return ['door_leaf__wood', 'door_leaf__part'].flatMap((name) => {
      const mesh = findMesh(gltf.scene, name)
      return mesh ? [mesh] : []
    })
  }, [gltf])
  const count = useMemo(() => doorStates().length, [])
  useFrame(() => {
    const group = root.current
    if (!group) return
    const states = doorStates()
    for (let i = 0; i < states.length; i++) {
      const node = group.children[i] as Group | undefined
      const door = states[i]
      if (!node || !door) continue
      const yaw = door.angle
      const reach = door.spec.width * 0.5
      node.position.set(door.spec.hx + Math.cos(yaw) * reach, door.spec.hy + door.spec.height * 0.5, door.spec.hz - Math.sin(yaw) * reach)
      node.rotation.set(0, yaw, 0)
    }
  })
  return (
    <group ref={root}>
      {Array.from({ length: count }, (_, i) => (
        <group key={i}>
          {parts.map((mesh) => (
            <mesh key={mesh.name} geometry={mesh.geometry} material={mesh.material as Material} castShadow receiveShadow />
          ))}
        </group>
      ))}
    </group>
  )
}

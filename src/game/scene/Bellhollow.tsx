import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useRef } from 'react'
import { Color, type DirectionalLight, type Material, type Mesh } from 'three'
import type { GameEngine } from '../engine'

function Sun({ engine }: { engine: GameEngine }) {
  const light = useRef<DirectionalLight>(null)
  useFrame(() => {
    const sun = light.current
    if (!sun) return
    const focus = engine.view ? null : engine.player
    const x = focus ? focus.x : 0
    const z = focus ? focus.z : 0
    sun.position.set(x + 26, 34, z - 18)
    sun.target.position.set(x, 0, z)
    sun.target.updateMatrixWorld()
  })
  return (
    <directionalLight
      ref={light}
      intensity={1.85}
      color="#fff3d8"
      castShadow
      shadow-mapSize-width={2048}
      shadow-mapSize-height={2048}
      shadow-camera-near={2}
      shadow-camera-far={90}
      shadow-camera-left={-32}
      shadow-camera-right={32}
      shadow-camera-top={32}
      shadow-camera-bottom={-32}
      shadow-bias={-0.0003}
    />
  )
}

const GLOW = new Color('#ffc98a')

function DressedVillage() {
  const gltf = useGLTF('/models/bellhollow.glb')
  useLayoutEffect(() => {
    gltf.scene.traverse((obj) => {
      const mesh = obj as Mesh
      if (!mesh.isMesh) return
      const label = mesh.name.toLowerCase()
      mesh.castShadow = !/cobble|water|glass|grass|dirt|leaf/.test(label)
      mesh.receiveShadow = true
      const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as Material[]
      for (const mat of mats) {
        const named = mat as Material & { transparent?: boolean; opacity?: number; depthWrite?: boolean; roughness?: number }
        const name = `${mat.name} ${label}`.toLowerCase()
        if (name.includes('glass') || name.includes('water') || name.includes('bottle')) {
          named.transparent = true
          named.depthWrite = false
          named.opacity = name.includes('water') ? 0.72 : name.includes('bottle') ? 0.8 : 0.42
          const tinted = named as Material & { color?: { set: (hex: string) => void } }
          if (name.includes('glass') && tinted.color) tinted.color.set('#b7e6cf')
          if (name.includes('bottle') && tinted.color) tinted.color.set('#7dcea0')
        }
        if (typeof named.roughness === 'number' && named.roughness < 0.2 && !name.includes('glass') && !name.includes('water')) {
          named.roughness = 0.62
        }
      }
    })
  }, [gltf])
  return <primitive object={gltf.scene} />
}

useGLTF.preload('/models/bellhollow.glb')

/** Daytime village for menus. The match uses BellhollowVillage, which follows the player with the sun. */
export function VillageBackdrop() {
  return (
    <>
      <color attach="background" args={['#b7cbe0']} />
      <fog attach="fog" args={['#c5d4e6', 50, 240]} />
      <hemisphereLight args={['#d7e7f6', '#8d7358', 0.5]} />
      <ambientLight intensity={0.2} color="#fff1df" />
      <directionalLight
        position={[26, 34, -18]}
        intensity={1.7}
        color="#fff3d8"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-near={2}
        shadow-camera-far={90}
        shadow-camera-left={-40}
        shadow-camera-right={40}
        shadow-camera-top={40}
        shadow-camera-bottom={-40}
      />
      <DressedVillage />
    </>
  )
}

export function BellhollowVillage({ engine }: { engine: GameEngine }) {
  return (
    <group>
      <DressedVillage />
      {[
        [-76, 1.7, -75],
        [74, 1.7, -76],
        [-54, 1.8, -8],
        [-41, 1.8, 8],
        [47, 1.7, -6],
        [62, 1.8, 4],
        [-76, 1.7, 73],
        [72, 1.8, 78],
        [0, 1.6, 0],
      ].map(([x, y, z]) => (
        <pointLight key={`${x}-${z}`} position={[x, y, z]} color={GLOW} intensity={2.2} distance={12} decay={2} />
      ))}
      <Sun engine={engine} />
    </group>
  )
}

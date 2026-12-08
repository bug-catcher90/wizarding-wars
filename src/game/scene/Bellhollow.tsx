import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { type DirectionalLight } from 'three'
import { BELLHOLLOW_VIEWS } from '../../data/bellhollow'
import type { GameEngine } from '../engine'
import { useCanvasQuality } from '../graphics'
import { ValleyMesh } from './ValleyMesh'

function Sun({ engine }: { engine: GameEngine }) {
  const light = useRef<DirectionalLight>(null)
  const quality = useCanvasQuality()
  const shadow = quality.shadowSize || 512
  useFrame(() => {
    const sun = light.current
    if (!sun) return
    const named = engine.view ? BELLHOLLOW_VIEWS[engine.view] : undefined
    const focus = named ?? (engine.overview ? null : engine.player)
    const x = focus ? focus.x : 0
    const z = focus ? focus.z : 0
    sun.position.set(x + 28, 42, z - 20)
    sun.target.position.set(x, 0, z)
    sun.target.updateMatrixWorld()
  })
  return (
    <directionalLight
      ref={light}
      intensity={2.55}
      color="#fff6e4"
      castShadow={quality.shadows}
      shadow-mapSize-width={shadow}
      shadow-mapSize-height={shadow}
      shadow-camera-near={2}
      shadow-camera-far={110}
      shadow-camera-left={-42}
      shadow-camera-right={42}
      shadow-camera-top={42}
      shadow-camera-bottom={-42}
      shadow-bias={-0.0004}
    />
  )
}

function Fill() {
  return (
    <>
      <hemisphereLight args={['#d5e6f6', '#8d7354', 0.55]} />
      <ambientLight intensity={0.2} color="#fff3e4" />
    </>
  )
}

export function VillageBackdrop() {
  return (
    <>
      <color attach="background" args={['#b7cbe0']} />
      <fog attach="fog" args={['#c5d4e6', 40, 220]} />
      <Fill />
      <directionalLight
        position={[26, 34, -18]}
        intensity={1.9}
        color="#fff6e4"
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
      <ValleyMesh />
    </>
  )
}

export function BellhollowVillage({ engine }: { engine: GameEngine }) {
  return (
    <group>
      <ValleyMesh />
      <Sun engine={engine} />
    </group>
  )
}

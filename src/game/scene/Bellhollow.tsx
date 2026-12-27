import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { type DirectionalLight, type HemisphereLight } from 'three'
import { BELLHOLLOW_VIEWS } from '../../data/bellhollow'
import type { GameEngine } from '../engine'
import { useCanvasQuality } from '../graphics'
import { OllivandersDoors } from './OllivandersDoors'
import { OllivandersLid } from './OllivandersLid'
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
    // Fit the shadow map to the building when the player is at the inn.
    // The valley frustum is 84 m wide, which makes a 4 cm rebate disappear.
    const extent = x > 2 && x < 28 && z > 2 && z < 26 ? 16 : 42
    const cam = sun.shadow.camera
    if (Math.abs(cam.right - extent) > 0.1) {
      cam.left = -extent
      cam.right = extent
      cam.top = extent
      cam.bottom = -extent
      cam.updateProjectionMatrix()
    }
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

function InnFill({ engine }: { engine: GameEngine }) {
  const light = useRef<HemisphereLight>(null)
  useFrame(() => {
    const { x, z } = engine.player
    const inside = x > 8.5 && x < 21.5 && z > 6.5 && z < 19.5
    if (light.current) light.current.intensity = inside ? 0.42 : 0
  })
  // Warm ceiling, dark floor. Off on the street so the sun stays the key.
  return <hemisphereLight ref={light} args={['#e4c9a4', '#2c1c14', 0]} />
}

export function BellhollowVillage({ engine }: { engine: GameEngine }) {
  return (
    <group>
      <ValleyMesh />
      <OllivandersDoors />
      <OllivandersLid />
      <Sun engine={engine} />
      <InnFill engine={engine} />
    </group>
  )
}

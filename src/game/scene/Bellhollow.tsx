import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { Color, InstancedMesh, Object3D, type DirectionalLight } from 'three'
import { BELLHOLLOW_PIECES, type VillageKind, type VillagePiece } from '../../data/bellhollow'
import type { GameEngine } from '../engine'

const COLOR: Record<VillageKind, string> = {
  stone: '#cbb89a',
  plaster: '#e7d7c2',
  timber: '#6d4630',
  clay: '#a24b32',
  slate: '#3d4654',
  cover: '#b7a488',
  stair: '#d2c2a4',
  glass: '#b7e2c8',
  water: '#3f8fbf',
  foliage: '#3f7a3a',
  fabric: '#8d4d55',
  marker: '#e2b340',
}

const ORDER: VillageKind[] = ['stone', 'plaster', 'timber', 'clay', 'slate', 'cover', 'stair', 'glass', 'water', 'foliage', 'fabric', 'marker']

function Kit({ pieces, engine }: { pieces: VillagePiece[]; engine: GameEngine }) {
  const grouped = useMemo(() => {
    const out = {} as Record<VillageKind, VillagePiece[]>
    for (const kind of ORDER) out[kind] = []
    for (const piece of pieces) out[piece.kind].push(piece)
    return out
  }, [pieces])
  const refs = useRef<Partial<Record<VillageKind, InstancedMesh | null>>>({})
  useLayoutEffect(() => {
    const dummy = new Object3D()
    for (const kind of ORDER) {
      const mesh = refs.current[kind]
      const list = grouped[kind]
      if (!mesh || !list.length) continue
      list.forEach((piece, i) => {
        const base = piece.base ?? 0
        const top = piece.h ?? 1
        dummy.position.set(piece.x, base + (top - base) / 2, piece.z)
        dummy.scale.set(Math.max(0.05, piece.w), Math.max(0.05, top - base), Math.max(0.05, piece.d))
        dummy.rotation.set(0, 0, 0)
        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
      })
      mesh.count = list.length
      mesh.instanceMatrix.needsUpdate = true
    }
  }, [grouped])
  useFrame(() => {
    const hide = engine.overview
    const clay = refs.current.clay
    const slate = refs.current.slate
    if (clay) clay.visible = !hide
    if (slate) slate.visible = !hide
  })
  return (
    <group>
      {ORDER.map((kind) =>
        grouped[kind].length ? (
          <instancedMesh
            key={kind}
            ref={(el) => {
              refs.current[kind] = el
            }}
            args={[undefined, undefined, grouped[kind].length]}
            castShadow={kind !== 'glass' && kind !== 'water' && kind !== 'foliage' && kind !== 'fabric'}
            receiveShadow
          >
            {kind === 'foliage' ? <coneGeometry args={[0.5, 1, 6]} /> : <boxGeometry args={[1, 1, 1]} />}
            <meshStandardMaterial
              color={COLOR[kind]}
              roughness={kind === 'water' ? 0.25 : 0.78}
              metalness={kind === 'marker' ? 0.2 : 0.02}
              transparent={kind === 'glass' || kind === 'water' || kind === 'fabric'}
              opacity={kind === 'glass' ? 0.28 : kind === 'water' ? 0.55 : kind === 'fabric' ? 0.8 : 1}
              emissive={kind === 'marker' ? '#e2b340' : kind === 'glass' ? '#9fd7b8' : '#000'}
              emissiveIntensity={kind === 'marker' ? 0.7 : kind === 'glass' ? 0.15 : 0}
              depthWrite={kind !== 'glass' && kind !== 'water'}
            />
          </instancedMesh>
        ) : null,
      )}
    </group>
  )
}

function Sun({ engine }: { engine: GameEngine }) {
  const light = useRef<DirectionalLight>(null)
  useFrame(() => {
    const sun = light.current
    if (!sun) return
    sun.position.set(engine.player.x + 22, 32, engine.player.z - 14)
    sun.target.position.set(engine.player.x, 0, engine.player.z)
    sun.target.updateMatrixWorld()
  })
  return (
    <directionalLight
      ref={light}
      intensity={1.45}
      color="#fff6e4"
      castShadow
      shadow-mapSize-width={1024}
      shadow-mapSize-height={1024}
      shadow-camera-near={2}
      shadow-camera-far={80}
      shadow-camera-left={-28}
      shadow-camera-right={28}
      shadow-camera-top={28}
      shadow-camera-bottom={-28}
      shadow-bias={-0.0004}
    />
  )
}

const GLOW = new Color('#ffd7a8')

export function BellhollowVillage({ engine }: { engine: GameEngine }) {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[200, 200]} />
        <meshStandardMaterial color="#c6b498" roughness={0.9} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-72, 0.02, -70]}>
        <planeGeometry args={[28, 26]} />
        <meshStandardMaterial color="#8eaa6e" roughness={0.95} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[72, 0.02, -72]}>
        <planeGeometry args={[26, 26]} />
        <meshStandardMaterial color="#b08968" roughness={0.92} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-70, 0.02, 72]}>
        <planeGeometry args={[26, 24]} />
        <meshStandardMaterial color="#7f9a62" roughness={0.95} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[50, 0.02, 6]}>
        <planeGeometry args={[28, 22]} />
        <meshStandardMaterial color="#86a56a" roughness={0.94} />
      </mesh>
      <mesh position={[48, 6, 96]}>
        <boxGeometry args={[18, 14, 2]} />
        <meshStandardMaterial color="#7eb4d6" transparent opacity={0.45} />
      </mesh>
      <Kit pieces={BELLHOLLOW_PIECES} engine={engine} />
      {[
        [-76, 1.6, -75],
        [74, 1.6, -76],
        [-54, 1.6, -8],
        [-42, 1.6, 8],
        [47, 1.6, -6],
        [62, 1.6, 4],
        [-76, 1.6, 73],
        [72, 1.6, 78],
        [0, 1.8, 0],
        [0, 3.2, -50],
      ].map(([x, y, z]) => (
        <pointLight key={`${x}-${z}`} position={[x, y, z]} color={GLOW} intensity={0.7} distance={9} decay={2} />
      ))}
      <Sun engine={engine} />
    </group>
  )
}

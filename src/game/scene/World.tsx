import { EffectComposer, Bloom, Vignette, SMAA, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { Color, Group, Mesh, Vector3 } from 'three'
import { LOOT_BY_ID } from '../../data/loot'
import type { GameEngine } from '../engine'
import { Atmosphere } from './Castle'
import { SpellVfx } from './Vfx'
import { WizardRig } from './Wizard'

const _cam = new Vector3()
const _look = new Vector3()

function Actors({ engine }: { engine: GameEngine }) {
  const shields = useRef<Mesh[]>([])
  useFrame(() => {
    engine.actors.forEach((a, i) => {
      const sh = shields.current[i]
      if (sh) {
        sh.visible = a.alive && a.blocking
        sh.position.set(a.x, 1.15, a.z)
      }
    })
  })
  return (
    <group>
      {engine.actors.map((a, i) => (
        <group key={a.id}>
          <WizardRig actor={a} />
          <mesh
            ref={(el) => {
              if (el) shields.current[i] = el
            }}
            visible={false}
          >
            <sphereGeometry args={[1.15, 32, 24]} />
            <meshPhysicalMaterial
              color="#f0d48a"
              transparent
              opacity={0.18}
              emissive="#d4b15a"
              emissiveIntensity={1.8}
              roughness={0.15}
              metalness={0.2}
              transmission={0.35}
              thickness={0.4}
            />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function LootView({ engine }: { engine: GameEngine }) {
  const refs = useRef<Group[]>([])
  useFrame((s) => {
    engine.loot.forEach((l, i) => {
      const g = refs.current[i]
      if (!g) return
      g.visible = !l.taken
      g.rotation.y = s.clock.elapsedTime * 0.8
      g.position.y = 0.15 + Math.sin(s.clock.elapsedTime * 2 + i) * 0.08
    })
  })
  return (
    <group>
      {engine.loot.map((l, i) => {
        const def = LOOT_BY_ID[l.defId]
        return (
          <group
            key={l.id}
            ref={(el) => {
              if (el) refs.current[i] = el
            }}
            position={[l.x, 0.2, l.z]}
          >
            <mesh>
              {l.kind === 'chest' ? <boxGeometry args={[0.55, 0.38, 0.4]} /> : <dodecahedronGeometry args={[0.22, 0]} />}
              <meshStandardMaterial color={def.color} emissive={def.color} emissiveIntensity={0.7} metalness={0.35} roughness={0.35} />
            </mesh>
            <pointLight color={def.color} intensity={2.2} distance={3.5} />
          </group>
        )
      })}
    </group>
  )
}

function TrapsView({ engine }: { engine: GameEngine }) {
  const refs = useRef<Mesh[]>([])
  useFrame(() => {
    for (let i = 0; i < refs.current.length; i++) {
      const m = refs.current[i]
      const t = engine.traps[i]
      if (!m) continue
      if (!t) {
        m.visible = false
        continue
      }
      m.visible = true
      m.position.set(t.x, 0.06, t.z)
    }
  })
  return (
    <group>
      {Array.from({ length: 16 }).map((_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            if (el) refs.current[i] = el
          }}
          visible={false}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry args={[0.35, 0.85, 24]} />
          <meshStandardMaterial color="#8b6cff" emissive="#8b6cff" emissiveIntensity={1.2} />
        </mesh>
      ))}
    </group>
  )
}

function ZoneRing({ engine }: { engine: GameEngine }) {
  const mesh = useRef<Mesh>(null)
  const col = useMemo(() => new Color('#d4b15a'), [])
  useFrame(() => {
    if (!mesh.current) return
    mesh.current.scale.set(engine.zone.radius, 1, engine.zone.radius)
  })
  return (
    <mesh ref={mesh} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.14, 0]}>
      <ringGeometry args={[0.992, 1, 96]} />
      <meshBasicMaterial color={col} transparent opacity={0.75} />
    </mesh>
  )
}

function CameraRig({ engine }: { engine: GameEngine }) {
  const { camera } = useThree()
  useFrame((_, dt) => {
    engine.step(dt)
    const p = engine.player
    const pitch = engine.cameraPitch
    const yaw = engine.cameraYaw
    const dist = 5.9
    const shoulder = 1.35
    _cam.set(
      p.x - Math.sin(yaw) * Math.cos(pitch) * dist + Math.cos(yaw) * shoulder,
      p.y + 2.05 + Math.sin(pitch) * 2.8,
      p.z - Math.cos(yaw) * Math.cos(pitch) * dist - Math.sin(yaw) * shoulder,
    )
    camera.position.lerp(_cam, 0.18)
    _look.set(p.x + Math.sin(yaw) * 2.8, p.y + 1.15, p.z + Math.cos(yaw) * 2.8)
    camera.lookAt(_look)
  })
  return null
}

export function MatchWorld({ engine }: { engine: GameEngine }) {
  return (
    <>
      <Atmosphere />
      <CameraRig engine={engine} />
      <Actors engine={engine} />
      <SpellVfx engine={engine} />
      <LootView engine={engine} />
      <TrapsView engine={engine} />
      <ZoneRing engine={engine} />
      <EffectComposer enableNormalPass={false} multisampling={0}>
        <Bloom luminanceThreshold={0.55} intensity={0.85} mipmapBlur luminanceSmoothing={0.2} />
        <Vignette eskil={false} offset={0.22} darkness={0.62} />
        <SMAA />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    </>
  )
}

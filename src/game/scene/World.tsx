import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { Color, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three'
import { ARCHETYPE_BY_ID } from '../../data/archetypes'
import { TEAM_BY_ID } from '../../data/teams'
import { LOOT_BY_ID } from '../../data/loot'
import type { GameEngine } from '../engine'
import { Atmosphere } from './Castle'

const _cam = new Vector3()
const _look = new Vector3()

function Wizard({
  color,
  accent,
  cloak,
}: {
  color: string
  accent: string
  cloak: string
}) {
  return (
    <group>
      <mesh position={[0, 0.9, 0]} castShadow>
        <capsuleGeometry args={[0.38, 1.05, 4, 8]} />
        <meshStandardMaterial color={cloak} roughness={0.7} />
      </mesh>
      <mesh position={[0, 1.85, 0]} castShadow>
        <sphereGeometry args={[0.28, 12, 12]} />
        <meshStandardMaterial color="#e8d5c0" />
      </mesh>
      <mesh position={[0, 2.18, 0]} rotation={[0.15, 0, 0]}>
        <coneGeometry args={[0.32, 0.7, 8]} />
        <meshStandardMaterial color={color} />
      </mesh>
      <mesh position={[0.42, 1.25, 0.15]} rotation={[0.4, 0, -0.4]}>
        <cylinderGeometry args={[0.04, 0.05, 1.15, 6]} />
        <meshStandardMaterial color="#5a3a22" />
      </mesh>
      <mesh position={[0.42, 1.82, 0.42]}>
        <sphereGeometry args={[0.07, 8, 8]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={2} />
      </mesh>
    </group>
  )
}

function Actors({ engine }: { engine: GameEngine }) {
  const meshes = useRef<Group[]>([])
  const shields = useRef<Mesh[]>([])
  const list = engine.actors

  useFrame(() => {
    list.forEach((a, i) => {
      const g = meshes.current[i]
      if (!g) return
      g.visible = a.alive
      g.position.set(a.x, 0, a.z)
      g.rotation.y = a.yaw
      const sh = shields.current[i]
      if (sh) sh.visible = a.blocking
    })
  })

  return (
    <group>
      {list.map((a, i) => {
        const arch = ARCHETYPE_BY_ID[a.archetypeId]
        const team = TEAM_BY_ID[a.teamId]
        return (
          <group
            key={a.id}
            ref={(el) => {
              if (el) meshes.current[i] = el
            }}
            position={[a.x, 0, a.z]}
          >
            <Wizard
              color={team.colors.primary}
              accent={arch.accent}
              cloak={a.isPlayer ? arch.cloak : team.colors.cloth}
            />
            <mesh
              ref={(el) => {
                if (el) shields.current[i] = el
              }}
              position={[0, 1.2, 0.4]}
              visible={false}
            >
              <sphereGeometry args={[1.15, 16, 12]} />
              <meshStandardMaterial color="#f0d48a" transparent opacity={0.22} emissive="#d4b15a" emissiveIntensity={1.4} />
            </mesh>
          </group>
        )
      })}
    </group>
  )
}

function Projectiles({ engine }: { engine: GameEngine }) {
  const refs = useRef<Mesh[]>([])
  useFrame(() => {
    for (let i = 0; i < refs.current.length; i++) {
      const m = refs.current[i]
      const p = engine.projectiles[i]
      if (!m) continue
      if (!p) {
        m.visible = false
        continue
      }
      m.visible = true
      m.position.set(p.x, p.y, p.z)
      const mat = m.material
      if (mat instanceof MeshStandardMaterial) {
        mat.color.set(p.color)
        mat.emissive.set(p.color)
      }
    }
  })
  return (
    <group>
      {Array.from({ length: 32 }).map((_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            if (el) refs.current[i] = el
          }}
          visible={false}
        >
          <sphereGeometry args={[0.22, 8, 8]} />
          <meshStandardMaterial color="#fff" emissive="#fff" emissiveIntensity={2.5} />
        </mesh>
      ))}
    </group>
  )
}

function LootView({ engine }: { engine: GameEngine }) {
  const refs = useRef<Group[]>([])
  useFrame(() => {
    engine.loot.forEach((l, i) => {
      const g = refs.current[i]
      if (g) g.visible = !l.taken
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
            position={[l.x, 0, l.z]}
          >
            <mesh position={[0, 0.55, 0]}>
              {l.kind === 'chest' ? <boxGeometry args={[0.7, 0.5, 0.5]} /> : <coneGeometry args={[0.28, 0.7, 6]} />}
              <meshStandardMaterial color={def.color} emissive={def.color} emissiveIntensity={0.45} />
            </mesh>
            <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[0.45, 10]} />
              <meshStandardMaterial color={def.color} transparent opacity={0.25} />
            </mesh>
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
      m.position.set(t.x, 0.05, t.z)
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
          <ringGeometry args={[0.4, 0.9, 16]} />
          <meshStandardMaterial color="#8b6cff" emissive="#8b6cff" emissiveIntensity={0.8} />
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
    const r = engine.zone.radius
    mesh.current.scale.set(r, 1, r)
  })
  return (
    <mesh ref={mesh} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.12, 0]}>
      <ringGeometry args={[0.985, 1, 64]} />
      <meshBasicMaterial color={col} transparent opacity={0.85} />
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
    const dist = 7.4
    const height = 2.6
    _cam.set(
      p.x - Math.sin(yaw) * Math.cos(pitch) * dist,
      p.y + height + Math.sin(pitch) * dist,
      p.z - Math.cos(yaw) * Math.cos(pitch) * dist,
    )
    camera.position.lerp(_cam, 0.18)
    _look.set(p.x, p.y + 1.45, p.z)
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
      <Projectiles engine={engine} />
      <LootView engine={engine} />
      <TrapsView engine={engine} />
      <ZoneRing engine={engine} />
    </>
  )
}

import { EffectComposer, Bloom, Vignette, SMAA, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { Color, Group, Mesh, MeshBasicMaterial, PointLight, Vector3 } from 'three'
import { BALANCE } from '../../data/balance'
import { CLIMB_BLOCK, shotBlocked, VAULT_BLOCK } from '../../data/map'
import { BELLHOLLOW_VIEWS } from '../../data/bellhollow'
import { BellhollowVillage } from './Bellhollow'
import { LOOT_BY_ID } from '../../data/loot'
import { CATALOG_BY_ID } from '../../data/spellKit'
import type { GameEngine } from '../engine'
import { Atmosphere as NightCourt } from './Castle'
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
        sh.position.set(a.x, 0.95 + a.airY, a.z)
        const pulse = 1 + Math.sin(engine.time * 7) * 0.03
        sh.scale.setScalar(pulse)
      }
    })
  })
  return (
    <group>
      {engine.actors.map((a, i) => (
        <group key={a.id}>
          <WizardRig actor={a} engine={engine} />
          <mesh
            ref={(el) => {
              if (el) shields.current[i] = el
            }}
            visible={false}
          >
            <sphereGeometry args={[1.15, 28, 20]} />
            <meshPhysicalMaterial
              color="#f0d48a"
              transparent
              opacity={0.22}
              emissive="#d4b15a"
              emissiveIntensity={1.4}
              roughness={0.18}
              metalness={0.22}
              transmission={0.45}
              thickness={0.28}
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
        const color = LOOT_BY_ID[l.defId]?.color ?? CATALOG_BY_ID[l.defId]?.color ?? '#d4b15a'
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
              <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.7} metalness={0.35} roughness={0.35} />
            </mesh>
            <pointLight color={color} intensity={2.2} distance={3.5} />
          </group>
        )
      })}
    </group>
  )
}

function Glimmer({ engine }: { engine: GameEngine }) {
  const ring = useRef<Mesh>(null)
  const glow = useRef<PointLight>(null)
  const foes = useRef<Mesh[]>([])
  const items = useRef<Mesh[]>([])
  useFrame(() => {
    const on = engine.time < engine.glimmerUntil
    const age = Math.max(0, engine.time - engine.glimmerAt)
    const u = Math.min(1, age / 0.55)
    if (ring.current) {
      ring.current.visible = on
      ring.current.position.set(engine.player.x, 0.08, engine.player.z)
      ring.current.scale.setScalar(0.35 + u * BALANCE.glimmer.range)
      const mat = ring.current.material as MeshBasicMaterial
      mat.opacity = on ? 0.5 * (1 - u) : 0
    }
    if (glow.current) {
      glow.current.position.set(engine.player.x, 1.5, engine.player.z)
      glow.current.intensity = on ? 9 * (1 - u * 0.65) : 0
    }
    const range = BALANCE.glimmer.range
    const px = engine.player.x
    const pz = engine.player.z
    engine.actors.forEach((actor, i) => {
      const mark = foes.current[i]
      if (!mark) return
      const near = on && actor.alive && actor.id !== engine.player.id && Math.hypot(actor.x - px, actor.z - pz) <= range
      mark.visible = near
      if (near) {
        mark.position.set(actor.x, 0.05 + actor.airY, actor.z)
        mark.rotation.z = engine.time * 1.6
      }
    })
    engine.loot.forEach((loot, i) => {
      const mark = items.current[i]
      if (!mark) return
      const near = on && !loot.taken && Math.hypot(loot.x - px, loot.z - pz) <= range
      mark.visible = near
      if (near) mark.position.set(loot.x, 0.04, loot.z)
    })
  })
  return (
    <group>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.86, 1, 64]} />
        <meshBasicMaterial color="#f4e2a4" transparent opacity={0.45} depthWrite={false} />
      </mesh>
      <pointLight ref={glow} color="#fff1c4" intensity={0} distance={20} />
      {engine.actors.map((actor, i) => (
        <mesh
          key={`glimmer-${actor.id}`}
          ref={(el) => {
            if (el) foes.current[i] = el
          }}
          rotation={[-Math.PI / 2, 0, 0]}
          visible={false}
        >
          <ringGeometry args={[0.55, 0.72, 28]} />
          <meshBasicMaterial color="#f4e2a4" transparent opacity={0.85} depthWrite={false} />
        </mesh>
      ))}
      {engine.loot.map((loot, i) => (
        <mesh
          key={`glimmer-${loot.id}`}
          ref={(el) => {
            if (el) items.current[i] = el
          }}
          rotation={[-Math.PI / 2, 0, 0]}
          visible={false}
        >
          <ringGeometry args={[0.28, 0.4, 20]} />
          <meshBasicMaterial color="#9fd7ff" transparent opacity={0.8} depthWrite={false} />
        </mesh>
      ))}
    </group>
  )
}

function BarriersView({ engine }: { engine: GameEngine }) {
  const refs = useRef<Mesh[]>([])
  useFrame(() => {
    for (let i = 0; i < refs.current.length; i++) {
      const mesh = refs.current[i]
      const wall = engine.barriers[i]
      if (!mesh) continue
      if (!wall) {
        mesh.visible = false
        continue
      }
      mesh.visible = true
      mesh.position.set(wall.x, 1.25, wall.z)
      mesh.rotation.y = wall.yaw
    }
  })
  return (
    <group>
      {Array.from({ length: 4 }).map((_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            if (el) refs.current[i] = el
          }}
          visible={false}
        >
          <boxGeometry args={[3, 2.5, 0.12]} />
          <meshStandardMaterial color="#d7e6ff" transparent opacity={0.42} emissive="#9ecbff" emissiveIntensity={0.35} />
        </mesh>
      ))}
    </group>
  )
}

function StrikeMarks({ engine }: { engine: GameEngine }) {
  const refs = useRef<Mesh[]>([])
  useFrame(() => {
    const pending = engine.strikes.filter((s) => Number.isFinite(s.at) && engine.time < s.at)
    for (let i = 0; i < refs.current.length; i++) {
      const mesh = refs.current[i]
      const mark = pending[i]
      if (!mesh) continue
      if (!mark) {
        mesh.visible = false
        continue
      }
      mesh.visible = true
      mesh.position.set(mark.x, 0.05, mark.z)
    }
  })
  return (
    <group>
      {Array.from({ length: 8 }).map((_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            if (el) refs.current[i] = el
          }}
          visible={false}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry args={[1.55, 2, 32]} />
          <meshBasicMaterial color="#c4b5fd" transparent opacity={0.7} />
        </mesh>
      ))}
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
    mesh.current.position.set(engine.zone.x, 0.2, engine.zone.z)
  })
  return (
    <mesh ref={mesh} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.14, 0]}>
      <ringGeometry args={[0.992, 1, 96]} />
      <meshBasicMaterial color={col} transparent opacity={0.75} />
    </mesh>
  )
}

function insideSolid(x: number, y: number, z: number) {
  return shotBlocked(x, z, y)
}

function CameraRig({ engine }: { engine: GameEngine }) {
  const { camera } = useThree()
  const booted = useRef(false)
  useFrame((state, dt) => {
    engine.step(dt)
    const info = state.gl.info.render
    ;(globalThis as { __WW_FRAME?: { calls: number; triangles: number } }).__WW_FRAME = {
      calls: info.calls,
      triangles: info.triangles,
    }
    state.gl.toneMappingExposure = engine.mode === 'duel' ? 1 : 1.05
    const fog = state.scene.fog as { near: number; far: number } | null
    if (engine.overview) {
      camera.far = 800
      camera.updateProjectionMatrix()
      if (fog) {
        fog.near = 900
        fog.far = 1400
      }
      camera.position.set(0, 260, 6)
      camera.lookAt(0, 0, 0)
      return
    }
    if (camera.far > 200) {
      camera.far = 160
      camera.updateProjectionMatrix()
      if (fog) {
        fog.near = 90
        fog.far = 380
      }
    }
    const view = engine.view ? BELLHOLLOW_VIEWS[engine.view] : undefined
    if (view) {
      const eye = (view.y ?? 0) + 1.62
      const pitch = view.pitch ?? -0.05
      camera.position.set(view.x, eye, view.z)
      camera.lookAt(view.x + Math.sin(view.yaw) * 8, eye + Math.sin(pitch) * 8, view.z + Math.cos(view.yaw) * 8)
      return
    }
    const p = engine.player
    const pitch = engine.cameraPitch
    const yaw = engine.cameraYaw
    const baseShoulder = engine.mode === 'duel' ? 0.82 : 0.48
    const eyeBase = 1.62 + (1.05 - 1.62) * engine.crouchBlend + p.airY
    const bob = !engine.reducedMotion && p.speed > 0.4 && p.airY < 0.08 ? Math.sin(engine.time * 9) * 0.015 * Math.min(1, p.speed / 4.5) : 0
    const eye = eyeBase + bob
    const aimY = eye - 0.12
    const vx = Math.sin(yaw) * Math.cos(pitch)
    const vy = Math.sin(pitch)
    const vz = Math.cos(yaw) * Math.cos(pitch)
    let dist = engine.mode === 'duel' ? 3.55 : 4.15
    let placed = false
    for (; dist >= 0.85; dist -= 0.18) {
      for (const shMul of [1, 0.45, 0]) {
        const shoulder = baseShoulder * shMul
        const x = p.x - vx * dist + Math.cos(yaw) * shoulder
        const z = p.z - vz * dist - Math.sin(yaw) * shoulder
        if (!insideSolid(x, aimY - vy * dist, z)) {
          _cam.set(x, Math.max(0.35, aimY - vy * dist), z)
          placed = true
          break
        }
      }
      if (placed) break
    }
    if (!placed) {
      _cam.set(p.x, eye + 0.4, p.z)
    }
    if (!booted.current) {
      camera.position.copy(_cam)
      booted.current = true
    } else {
      camera.position.lerp(_cam, 0.28)
    }
    _look.set(p.x + vx * 6, aimY + vy * 6, p.z + vz * 6)
    camera.lookAt(_look)
  })
  return null
}

function ClimbBlock() {
  const { x, z, w, d, h } = CLIMB_BLOCK
  const height = h ?? 2.2
  return (
    <group position={[x, height / 2, z]}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[w, height, d]} />
        <meshStandardMaterial color="#4a4038" roughness={0.82} metalness={0.08} />
      </mesh>
      <mesh position={[0, height / 2 - 0.08, 0]}>
        <boxGeometry args={[w + 0.08, 0.16, d + 0.08]} />
        <meshStandardMaterial color="#d4b15a" emissive="#8a6a28" emissiveIntensity={0.35} roughness={0.45} metalness={0.4} />
      </mesh>
    </group>
  )
}

function VaultBlock() {
  const { x, z, w, d, h } = VAULT_BLOCK
  const height = h ?? 1
  return (
    <group position={[x, height / 2, z]}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[w, height, d]} />
        <meshStandardMaterial color="#3e4650" roughness={0.78} metalness={0.06} />
      </mesh>
      <mesh position={[0, height / 2 - 0.05, 0]}>
        <boxGeometry args={[w + 0.06, 0.1, d + 0.06]} />
        <meshStandardMaterial color="#7eb8c9" emissive="#245868" emissiveIntensity={0.28} roughness={0.4} metalness={0.35} />
      </mesh>
    </group>
  )
}

function DuelRing() {
  return (
    <group position={[18, 0.04, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[8.35, 8.85, 72]} />
        <meshBasicMaterial color="#f0d48a" transparent opacity={0.55} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <ringGeometry args={[2.1, 2.28, 48]} />
        <meshBasicMaterial color="#d4b15a" transparent opacity={0.4} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
        <circleGeometry args={[8.4, 64]} />
        <meshBasicMaterial color="#f0d48a" transparent opacity={0.05} />
      </mesh>
    </group>
  )
}

function Sky({ engine }: { engine: GameEngine }) {
  if (engine.mode !== 'duel') {
    return (
      <>
        <color attach="background" args={['#b7cbe0']} />
        <fog attach="fog" args={['#c5d4e6', 90, 380]} />
        <hemisphereLight args={['#d7e7f6', '#8d7358', 0.42]} />
        <ambientLight intensity={0.16} color="#fff1df" />
        <BellhollowVillage engine={engine} />
      </>
    )
  }
  return <NightCourt />
}

export function MatchWorld({ engine }: { engine: GameEngine }) {
  return (
    <>
      <Sky engine={engine} />
      <CameraRig engine={engine} />
      <Actors engine={engine} />
      <SpellVfx engine={engine} />
      {engine.mode === 'duel' && <DuelRing />}
      {engine.mode === 'duel' && <ClimbBlock />}
      {engine.mode === 'duel' && <VaultBlock />}
      <LootView engine={engine} />
      <Glimmer engine={engine} />
      <BarriersView engine={engine} />
      <StrikeMarks engine={engine} />
      {engine.mode !== 'duel' && <TrapsView engine={engine} />}
      {engine.mode !== 'duel' && <ZoneRing engine={engine} />}
      <EffectComposer enableNormalPass={false} multisampling={0}>
        <Bloom luminanceThreshold={0.38} intensity={engine.mode === 'duel' ? 1.15 : 0.85} mipmapBlur luminanceSmoothing={0.18} />
        <Vignette eskil={false} offset={0.22} darkness={0.62} />
        <SMAA />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    </>
  )
}

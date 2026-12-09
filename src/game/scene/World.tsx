import { EffectComposer, Bloom, Vignette, SMAA, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { BackSide, Color, Float32BufferAttribute, Group, InstancedMesh, Mesh, MeshBasicMaterial, Object3D, PerspectiveCamera, PointLight, SphereGeometry, Vector3 } from 'three'
import { BALANCE } from '../../data/balance'
import { lastBlocker, shotBlocked, standOn, worldSolids } from '../../data/map'
import { BELLHOLLOW_VIEWS, groundY } from '../../data/bellhollow'
import { useGame } from '../../state/store'
import { BellhollowVillage } from './Bellhollow'
import { DoorLeaves } from './DoorLeaves'
import { LOOT_BY_ID } from '../../data/loot'
import { CATALOG_BY_ID } from '../../data/spellKit'
import type { GameEngine } from '../engine'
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
      g.position.y = groundY(l.x, l.z) + 0.55 + Math.sin(s.clock.elapsedTime * 2 + i) * 0.08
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
            position={[l.x, groundY(l.x, l.z) + 0.55, l.z]}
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
      if (near) mark.position.set(loot.x, groundY(loot.x, loot.z) + 0.2, loot.z)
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
      mesh.position.set(wall.x, groundY(wall.x, wall.z) + 1.25, wall.z)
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
      mesh.position.set(mark.x, groundY(mark.x, mark.z) + 0.08, mark.z)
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
      m.position.set(t.x, groundY(t.x, t.z) + 0.08, t.z)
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
    mesh.current.position.set(engine.zone.x, 3.1, engine.zone.z)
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
    if (!document.hidden && !engine.simPaused && !engine.mapOpen) engine.step(dt)
    const fov = useGame.getState().settings.fov
    if (camera instanceof PerspectiveCamera && Math.abs(camera.fov - fov) > 0.1) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    const info = state.gl.info.render
    ;(globalThis as { __WW_FRAME__?: { calls: number; triangles: number } }).__WW_FRAME__ = {
      calls: info.calls,
      triangles: info.triangles,
    }
    state.gl.toneMappingExposure = 1.05
    const fog = state.scene.fog as { near: number; far: number } | null
    if (engine.overview) {
      camera.far = 1400
      camera.updateProjectionMatrix()
      if (fog) {
        fog.near = 900
        fog.far = 2200
      }
      camera.position.set(0, 430, 18)
      camera.lookAt(0, 0, 0)
      return
    }
    if (camera.far > 1100) {
      camera.far = 980
      camera.updateProjectionMatrix()
      if (fog) {
        fog.near = 240
        fog.far = 860
      }
    }
    const view = engine.view ? BELLHOLLOW_VIEWS[engine.view] : undefined
    if (view) {
      const eye = (view.y ?? 0) + BALANCE.body.eye
      const pitch = view.pitch ?? -0.05
      camera.position.set(view.x, eye, view.z)
      camera.lookAt(view.x + Math.sin(view.yaw) * 8, eye + Math.sin(pitch) * 8, view.z + Math.cos(view.yaw) * 8)
      return
    }
    const p = engine.player
    const pitch = engine.cameraPitch
    const yaw = engine.cameraYaw
    const baseShoulder = engine.mode === 'duel' ? 0.82 : 0.48
    const eyeBase = BALANCE.body.eye + (BALANCE.body.crouchEye - BALANCE.body.eye) * engine.crouchBlend + p.airY
    const gy = standOn(p.x, p.z, p.airY)
    const bob = !engine.reducedMotion && p.speed > 0.4 && p.airY < gy + 0.08 ? Math.sin(engine.time * 9) * 0.015 * Math.min(1, p.speed / 4.5) : 0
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

function SkyDome() {
  const ref = useRef<Mesh>(null)
  const { camera } = useThree()
  const geometry = useMemo(() => {
    const geo = new SphereGeometry(420, 20, 12)
    const pos = geo.attributes.position
    const colors = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      const h = Math.min(1, Math.max(0, (pos.getY(i) / 420 + 0.08) / 0.55))
      colors[i * 3] = 0.93 + (0.40 - 0.93) * h
      colors[i * 3 + 1] = 0.84 + (0.58 - 0.84) * h
      colors[i * 3 + 2] = 0.72 + (0.82 - 0.72) * h
    }
    geo.setAttribute('color', new Float32BufferAttribute(colors, 3))
    return geo
  }, [])
  useFrame(() => {
    ref.current?.position.copy(camera.position)
  })
  return (
    <mesh ref={ref} geometry={geometry} frustumCulled={false} renderOrder={-1}>
      <meshBasicMaterial vertexColors side={BackSide} depthWrite={false} fog={false} />
    </mesh>
  )
}

function Sky({ engine }: { engine: GameEngine }) {
  return (
    <>
      <color attach="background" args={['#c5d6e6']} />
      <fog attach="fog" args={['#c5d4e6', 240, 860]} />
      <SkyDome />
      <hemisphereLight args={['#e7f2fb', '#8a6e4e', 0.52]} />
      <ambientLight intensity={0.18} color="#fff6ea" />
      <BellhollowVillage engine={engine} />
    </>
  )
}

function CollisionDebug({ engine }: { engine: GameEngine }) {
  const ref = useRef<InstancedMesh>(null)
  const marker = useRef<Mesh>(null)
  const solids = useMemo(() => worldSolids().filter((c) => !c.pass), [])
  const dummy = useMemo(() => new Object3D(), [])
  const color = useMemo(() => new Color(), [])
  useFrame(() => {
    const mesh = ref.current
    const pin = marker.current
    if (!mesh || !pin) return
    mesh.visible = engine.collisionDebug
    pin.visible = false
    if (!engine.collisionDebug || !engine.player) return
    const p = engine.player
    const view = engine.view ? BELLHOLLOW_VIEWS[engine.view] : undefined
    const px = view?.x ?? p.x
    const pz = view?.z ?? p.z
    const hit = lastBlocker()
    let n = 0
    for (const c of solids) {
      if (n >= 700) break
      if (Math.abs(c.x - px) > 18 || Math.abs(c.z - pz) > 18) continue
      const top = c.h ?? p.airY + 3
      const bottom = c.base ?? 0
      const h = Math.max(0.08, top - bottom)
      dummy.position.set(c.x, bottom + h / 2, c.z)
      dummy.rotation.set(0, 0, 0)
      dummy.scale.set(c.w, h, c.d)
      dummy.updateMatrix()
      mesh.setMatrixAt(n, dummy.matrix)
      const hot = hit?.reason === 'solid' && Math.abs(hit.x - c.x) < 0.02 && Math.abs(hit.z - c.z) < 0.02 && Math.abs(hit.top - top) < 0.08
      color.set(hot ? '#ff2a1a' : c.stair ? '#f0c14a' : c.climb ? '#6ec6ff' : '#ffb199')
      mesh.setColorAt(n, color)
      n++
    }
    mesh.count = n
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    if (hit?.reason === 'step') {
      pin.visible = true
      pin.position.set(hit.x, hit.toY + 0.08, hit.z)
    }
  })
  return (
    <group>
      <instancedMesh ref={ref} args={[undefined, undefined, 700]} frustumCulled={false} visible={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial transparent opacity={0.55} depthWrite={false} depthTest={false} vertexColors />
      </instancedMesh>
      <mesh ref={marker} visible={false}>
        <boxGeometry args={[0.7, 0.12, 0.7]} />
        <meshBasicMaterial color="#ff2a1a" transparent opacity={0.85} depthWrite={false} />
      </mesh>
    </group>
  )
}

export function MatchWorld({ engine }: { engine: GameEngine }) {
  return (
    <>
      <Sky engine={engine} />
      <DoorLeaves />
      <CollisionDebug engine={engine} />
      <CameraRig engine={engine} />
      <Actors engine={engine} />
      <SpellVfx engine={engine} />
      <LootView engine={engine} />
      <Glimmer engine={engine} />
      <BarriersView engine={engine} />
      <StrikeMarks engine={engine} />
      {engine.mode !== 'duel' && <TrapsView engine={engine} />}
      {engine.mode !== 'duel' && <ZoneRing engine={engine} />}
      <EffectComposer enableNormalPass={false} multisampling={0}>
        <Bloom luminanceThreshold={0.86} intensity={engine.mode === 'duel' ? 0.4 : 0.28} mipmapBlur luminanceSmoothing={0.2} />
        <Vignette eskil={false} offset={0.22} darkness={0.62} />
        <SMAA />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    </>
  )
}

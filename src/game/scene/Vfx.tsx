import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { AdditiveBlending, Color, Group, Mesh, MeshBasicMaterial, PointLight, Vector3 } from 'three'
import type { GameEngine } from '../engine'

const _p = new Vector3()
const _look = new Vector3()

export function SpellVfx({ engine }: { engine: GameEngine }) {
  const shafts = useRef<Mesh[]>([])
  const tips = useRef<Mesh[]>([])
  const glows = useRef<Mesh[]>([])
  const lights = useRef<PointLight[]>([])
  const puddles = useRef<Mesh[]>([])
  const sparkMats = useMemo(() => {
    return Array.from({ length: 64 }, () =>
      new MeshBasicMaterial({
        color: '#ffb347',
        transparent: true,
        opacity: 0.9,
        blending: AdditiveBlending,
        depthWrite: false,
      }),
    )
  }, [])
  const sparkMesh = useRef<Mesh[]>([])
  const sparkLife = useRef<number[]>(Array(64).fill(0))
  const sparkVel = useRef<{ x: number; y: number; z: number }[]>(
    Array.from({ length: 64 }, () => ({ x: 0, y: 0, z: 0 })),
  )
  const lastCount = useRef(0)
  const emitAcc = useRef(0)

  const spawnSparks = (x: number, y: number, z: number, color: string, n: number, vx = 0, vz = 0) => {
    for (let k = 0; k < n; k++) {
      const idx = sparkLife.current.findIndex((l) => l <= 0)
      if (idx < 0) break
      sparkLife.current[idx] = 0.28 + Math.random() * 0.28
      sparkVel.current[idx] = {
        x: vx * 0.15 + (Math.random() - 0.5) * 5.5,
        y: 1.2 + Math.random() * 4.2,
        z: vz * 0.15 + (Math.random() - 0.5) * 5.5,
      }
      const sm = sparkMesh.current[idx]
      if (sm) {
        sm.visible = true
        sm.position.set(x, y, z)
        sparkMats[idx].color.set(color)
      }
    }
  }

  useFrame((_, dt) => {
    emitAcc.current += dt
    for (let i = 0; i < shafts.current.length; i++) {
      const m = shafts.current[i]
      const tip = tips.current[i]
      const g = glows.current[i]
      const light = lights.current[i]
      const puddle = puddles.current[i]
      const p = engine.projectiles[i]
      if (!m) continue
      if (!p) {
        m.visible = false
        if (tip) tip.visible = false
        if (g) g.visible = false
        if (light) light.intensity = 0
        if (puddle) puddle.visible = false
        continue
      }
      m.visible = true
      m.position.set(p.x, p.y, p.z)
      _look.set(p.x + p.vx, p.y, p.z + p.vz)
      m.lookAt(_look)
      m.rotateX(Math.PI / 2)
      const mat = m.material as MeshBasicMaterial
      mat.color.set(p.color)
      if (tip) {
        tip.visible = true
        tip.position.copy(m.position)
        tip.quaternion.copy(m.quaternion)
        tip.translateY(0.72)
        const tm = tip.material as MeshBasicMaterial
        tm.color.set(p.color)
      }
      if (g) {
        g.visible = true
        g.position.set(p.x, p.y, p.z)
        const gm = g.material as MeshBasicMaterial
        gm.color.set(p.color)
        g.scale.setScalar(1.8 + Math.sin(engine.time * 22 + i) * 0.28)
      }
      if (light) {
        light.position.set(p.x, p.y, p.z)
        light.color.set(p.color)
        light.intensity = 8 + Math.sin(engine.time * 20 + i) * 2
        light.distance = 6.5
      }
      if (puddle) {
        puddle.visible = true
        puddle.position.set(p.x, 0.05, p.z)
        const pm = puddle.material as MeshBasicMaterial
        pm.color.set(p.color)
        pm.opacity = 0.35
        const s = 1.6 + (1 - Math.min(1, p.y / 2)) * 1.4
        puddle.scale.set(s, s, 1)
      }
      if (emitAcc.current > 0.045) {
        spawnSparks(p.x, p.y, p.z, p.color, 1, p.vx, p.vz)
      }
    }
    if (emitAcc.current > 0.045) emitAcc.current = 0

    if (engine.projectiles.length > lastCount.current) {
      const spawned = engine.projectiles.slice(lastCount.current)
      for (const p of spawned) spawnSparks(p.x, p.y, p.z, p.color, 8, p.vx, p.vz)
    } else if (engine.projectiles.length < lastCount.current) {
      // impacts: leftover sparks already in flight
    }
    lastCount.current = engine.projectiles.length

    for (let i = 0; i < sparkMesh.current.length; i++) {
      const sm = sparkMesh.current[i]
      if (!sm) continue
      if (sparkLife.current[i] <= 0) {
        sm.visible = false
        continue
      }
      sparkLife.current[i] -= dt
      const v = sparkVel.current[i]
      sm.position.x += v.x * dt
      sm.position.y += v.y * dt
      sm.position.z += v.z * dt
      v.y -= 9 * dt
      sparkMats[i].opacity = Math.max(0, sparkLife.current[i] * 2.4)
      sm.lookAt(sm.position.x + v.x, sm.position.y + v.y, sm.position.z + v.z)
      sm.visible = true
    }
  })

  return (
    <group>
      {Array.from({ length: 16 }).map((_, i) => (
        <group key={i}>
          <mesh
            ref={(el) => {
              if (el) shafts.current[i] = el
            }}
            visible={false}
          >
            <cylinderGeometry args={[0.028, 0.07, 2.05, 8]} />
            <meshBasicMaterial color="#fff" blending={AdditiveBlending} transparent opacity={0.95} depthWrite={false} />
          </mesh>
          <mesh
            ref={(el) => {
              if (el) tips.current[i] = el
            }}
            visible={false}
          >
            <coneGeometry args={[0.11, 0.32, 8]} />
            <meshBasicMaterial color="#fff" blending={AdditiveBlending} transparent opacity={1} depthWrite={false} />
          </mesh>
          <mesh
            ref={(el) => {
              if (el) glows.current[i] = el
            }}
            visible={false}
          >
            <sphereGeometry args={[0.22, 10, 10]} />
            <meshBasicMaterial color="#ffaa66" blending={AdditiveBlending} transparent opacity={0.22} depthWrite={false} />
          </mesh>
          {i < 8 && (
            <pointLight
              ref={(el) => {
                if (el) lights.current[i] = el
              }}
              intensity={0}
              distance={9}
              decay={2}
              color="#ffaa66"
            />
          )}
          <mesh
            ref={(el) => {
              if (el) puddles.current[i] = el
            }}
            visible={false}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <circleGeometry args={[0.55, 16]} />
            <meshBasicMaterial color="#ffaa66" blending={AdditiveBlending} transparent opacity={0.22} depthWrite={false} />
          </mesh>
        </group>
      ))}
      <group>
        {Array.from({ length: 64 }).map((_, i) => (
          <mesh
            key={i}
            ref={(el) => {
              if (el) sparkMesh.current[i] = el
            }}
            visible={false}
            material={sparkMats[i]}
          >
            <boxGeometry args={[0.025, 0.025, 0.16]} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

export function DebrisBurst({ engine }: { engine: GameEngine }) {
  const ref = useRef<Group>(null)
  const col = useMemo(() => new Color('#c9a06a'), [])
  useFrame(() => {
    if (!ref.current) return
    ref.current.rotation.y = engine.time * 0.05
  })
  return (
    <group ref={ref}>
      {engine.floats.slice(0, 12).map((f) => (
        <mesh key={f.id} position={[f.x, f.y, f.z]}>
          <sphereGeometry args={[0.05, 6, 6]} />
          <meshBasicMaterial color={col} transparent opacity={Math.max(0, f.life)} />
        </mesh>
      ))}
    </group>
  )
}

void _p

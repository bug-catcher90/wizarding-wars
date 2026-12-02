import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { AdditiveBlending, Color, Group, Mesh, MeshBasicMaterial, Vector3 } from 'three'
import type { GameEngine } from '../engine'

const _p = new Vector3()

export function SpellVfx({ engine }: { engine: GameEngine }) {
  const cores = useRef<Mesh[]>([])
  const glows = useRef<Mesh[]>([])
  const sparks = useRef<Group>(null)
  const sparkMats = useMemo(() => {
    return Array.from({ length: 48 }, () => new MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.9, blending: AdditiveBlending, depthWrite: false }))
  }, [])
  const sparkMesh = useRef<Mesh[]>([])
  const sparkLife = useRef<number[]>(Array(48).fill(0))
  const sparkVel = useRef<{ x: number; y: number; z: number }[]>(Array.from({ length: 48 }, () => ({ x: 0, y: 0, z: 0 })))
  const lastCount = useRef(0)

  useFrame((_, dt) => {
    for (let i = 0; i < cores.current.length; i++) {
      const m = cores.current[i]
      const g = glows.current[i]
      const p = engine.projectiles[i]
      if (!m) continue
      if (!p) {
        m.visible = false
        if (g) g.visible = false
        continue
      }
      m.visible = true
      m.position.set(p.x, p.y, p.z)
      m.lookAt(p.x + p.vx, p.y, p.z + p.vz)
      m.scale.set(1, 1, 2.4)
      const mat = m.material as MeshBasicMaterial
      mat.color.set(p.color)
      if (g) {
        g.visible = true
        g.position.set(p.x, p.y, p.z)
        const gm = g.material as MeshBasicMaterial
        gm.color.set(p.color)
        g.scale.setScalar(2.1 + Math.sin(engine.time * 18 + i) * 0.35)
      }
    }

    if (engine.projectiles.length > lastCount.current) {
      const spawned = engine.projectiles.slice(lastCount.current)
      for (const p of spawned) {
        for (let k = 0; k < 6; k++) {
          const idx = sparkLife.current.findIndex((l) => l <= 0)
          if (idx < 0) break
          sparkLife.current[idx] = 0.35 + Math.random() * 0.2
          sparkVel.current[idx] = {
            x: (Math.random() - 0.5) * 4,
            y: Math.random() * 3,
            z: (Math.random() - 0.5) * 4,
          }
          const sm = sparkMesh.current[idx]
          if (sm) {
            sm.visible = true
            sm.position.set(p.x, p.y, p.z)
            sparkMats[idx].color.set(p.color)
          }
        }
      }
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
      v.y -= 4 * dt
      sparkMats[i].opacity = Math.max(0, sparkLife.current[i] * 2.2)
      sm.visible = true
    }

    for (const a of engine.actors) {
      if (!a.alive || !a.blocking) continue
      // shield spheres handled on actor groups
    }
  })

  return (
    <group>
      {Array.from({ length: 32 }).map((_, i) => (
        <group key={i}>
          <mesh
            ref={(el) => {
              if (el) cores.current[i] = el
            }}
            visible={false}
          >
            <sphereGeometry args={[0.16, 12, 12]} />
            <meshBasicMaterial color="#fff" blending={AdditiveBlending} transparent opacity={1} depthWrite={false} />
          </mesh>
          <mesh
            ref={(el) => {
              if (el) glows.current[i] = el
            }}
            visible={false}
          >
            <sphereGeometry args={[0.48, 12, 12]} />
            <meshBasicMaterial color="#ffaa66" blending={AdditiveBlending} transparent opacity={0.35} depthWrite={false} />
          </mesh>
        </group>
      ))}
      <group ref={sparks}>
        {Array.from({ length: 48 }).map((_, i) => (
          <mesh
            key={i}
            ref={(el) => {
              if (el) sparkMesh.current[i] = el
            }}
            visible={false}
            material={sparkMats[i]}
          >
            <sphereGeometry args={[0.04, 6, 6]} />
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

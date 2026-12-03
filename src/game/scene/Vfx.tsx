import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { AdditiveBlending, Color, Group, Mesh, MeshBasicMaterial, PointLight, Vector3 } from 'three'
import type { GameEngine } from '../engine'

const _look = new Vector3()
const glow = { transparent: true, blending: AdditiveBlending, depthWrite: false } as const

export function SpellVfx({ engine }: { engine: GameEngine }) {
  const shafts = useRef<Mesh[]>([])
  const glows = useRef<Mesh[]>([])
  const tips = useRef<Mesh[]>([])
  const discs = useRef<Mesh[]>([])
  const lights = useRef<PointLight[]>([])
  const puddles = useRef<Mesh[]>([])
  const trails = useRef<Mesh[][]>([])
  const impacts = useRef<Mesh[]>([])
  const impactLife = useRef<number[]>(Array(16).fill(0))
  const impactCol = useRef<string[]>(Array(16).fill('#ffb347'))
  const sparkMats = useMemo(
    () =>
      Array.from({ length: 96 }, () =>
        new MeshBasicMaterial({
          color: '#ffb347',
          transparent: true,
          opacity: 0.9,
          blending: AdditiveBlending,
          depthWrite: false,
        }),
      ),
    [],
  )
  const sparkMesh = useRef<Mesh[]>([])
  const sparkLife = useRef<number[]>(Array(96).fill(0))
  const sparkVel = useRef<{ x: number; y: number; z: number }[]>(
    Array.from({ length: 96 }, () => ({ x: 0, y: 0, z: 0 })),
  )
  const seen = useRef<Set<string>>(new Set())
  const seenImp = useRef<Set<string>>(new Set())
  const emitAcc = useRef(0)
  const trailPos = useRef<{ x: number; y: number; z: number }[][]>(
    Array.from({ length: 16 }, () => Array.from({ length: 8 }, () => ({ x: 0, y: 0, z: 0 }))),
  )

  const spawnSparks = (x: number, y: number, z: number, color: string, n: number, vx = 0, vz = 0, burst = false) => {
    for (let k = 0; k < n; k++) {
      const idx = sparkLife.current.findIndex((l) => l <= 0)
      if (idx < 0) break
      sparkLife.current[idx] = burst ? 0.42 + Math.random() * 0.28 : 0.22 + Math.random() * 0.22
      sparkVel.current[idx] = {
        x: vx * 0.12 + (Math.random() - 0.5) * (burst ? 8.5 : 4.8),
        y: (burst ? 2.4 : 1.1) + Math.random() * (burst ? 6.5 : 3.6),
        z: vz * 0.12 + (Math.random() - 0.5) * (burst ? 8.5 : 4.8),
      }
      const sm = sparkMesh.current[idx]
      if (sm) {
        sm.visible = true
        sm.position.set(x, y, z)
        sparkMats[idx].color.set(color)
      }
    }
  }

  const spawnImpact = (x: number, y: number, z: number, color: string) => {
    const idx = impactLife.current.findIndex((l) => l <= 0)
    if (idx < 0) return
    impactLife.current[idx] = 0.38
    impactCol.current[idx] = color
    const m = impacts.current[idx]
    if (m) {
      m.visible = true
      m.position.set(x, y, z)
      m.scale.setScalar(0.4)
      const mat = m.material as MeshBasicMaterial
      mat.color.set(color)
      mat.opacity = 0.95
    }
    spawnSparks(x, y, z, color, 18, 0, 0, true)
  }

  useFrame((_, dt) => {
    emitAcc.current += dt
    const live = new Set<string>()

    for (let i = 0; i < shafts.current.length; i++) {
      const m = shafts.current[i]
      const glow = glows.current[i]
      const tip = tips.current[i]
      const disc = discs.current[i]
      const light = lights.current[i]
      const puddle = puddles.current[i]
      const p = engine.projectiles[i]
      if (!m) continue
      if (!p) {
        m.visible = false
        if (glow) glow.visible = false
        if (tip) tip.visible = false
        if (disc) disc.visible = false
        if (light) light.intensity = 0
        if (puddle) puddle.visible = false
        const segs = trails.current[i]
        if (segs) for (const s of segs) if (s) s.visible = false
        continue
      }
      live.add(p.id)
      if (!seen.current.has(p.id)) {
        spawnSparks(p.x, p.y, p.z, p.color, 16, p.vx, p.vz, true)
      }

      const pulse = 1 + Math.sin(engine.time * 28 + i) * 0.12
      m.visible = true
      m.position.set(p.x, p.y, p.z)
      _look.set(p.x + p.vx, p.y, p.z + p.vz)
      m.lookAt(_look)
      m.rotateX(Math.PI / 2)
      const mat = m.material as MeshBasicMaterial
      mat.color.set('#fff6e8')
      mat.opacity = 0.98

      if (glow) {
        glow.visible = true
        glow.position.copy(m.position)
        glow.quaternion.copy(m.quaternion)
        const gm = glow.material as MeshBasicMaterial
        gm.color.set(p.color)
        gm.opacity = 0.55
        glow.scale.set(1.15 * pulse, 1, 1.15 * pulse)
      }
      if (tip) {
        tip.visible = true
        tip.position.copy(m.position)
        tip.quaternion.copy(m.quaternion)
        tip.translateY(1.05)
        const tm = tip.material as MeshBasicMaterial
        tm.color.set(p.color)
      }
      if (disc) {
        disc.visible = true
        disc.position.set(p.x, p.y, p.z)
        disc.scale.setScalar((p.heavy ? 1.35 : 1) * pulse)
        const dm = disc.material as MeshBasicMaterial
        dm.color.set(p.color)
        dm.opacity = 0.38
      }
      if (light) {
        light.position.set(p.x, p.y, p.z)
        light.color.set(p.color)
        light.intensity = (p.heavy ? 14 : 10) + Math.sin(engine.time * 22 + i) * 2.4
        light.distance = 8
      }
      if (puddle) {
        puddle.visible = true
        puddle.position.set(p.x, 0.04, p.z)
        const pm = puddle.material as MeshBasicMaterial
        pm.color.set(p.color)
        pm.opacity = 0.42
        const s = 1.8 + (1 - Math.min(1, p.y / 2)) * 1.8
        puddle.scale.set(s, s, 1)
      }

      const hist = trailPos.current[i]
      if (hist) {
        for (let k = hist.length - 1; k > 0; k--) hist[k] = hist[k - 1]
        hist[0] = { x: p.x, y: p.y, z: p.z }
        const segs = trails.current[i] ?? []
        for (let k = 0; k < segs.length; k++) {
          const s = segs[k]
          if (!s) continue
          const h = hist[k] ?? hist[0]
          s.visible = true
          s.position.set(h.x, h.y, h.z)
          const sm = s.material as MeshBasicMaterial
          sm.color.set(p.color)
          sm.opacity = 0.55 * (1 - k / segs.length)
          const sc = 0.85 - k * 0.08
          s.scale.setScalar(sc)
        }
      }

      if (emitAcc.current > 0.028) spawnSparks(p.x, p.y, p.z, p.color, p.heavy ? 3 : 2, p.vx, p.vz)
    }
    if (emitAcc.current > 0.028) emitAcc.current = 0

    seen.current = live
    const liveImp = new Set<string>()
    for (const im of engine.impacts) {
      liveImp.add(im.id)
      if (seenImp.current.has(im.id)) continue
      seenImp.current.add(im.id)
      spawnImpact(im.x, im.y, im.z, im.color)
    }
    seenImp.current = liveImp

    for (let i = 0; i < impactLife.current.length; i++) {
      const m = impacts.current[i]
      if (!m) continue
      if (impactLife.current[i] <= 0) {
        m.visible = false
        continue
      }
      impactLife.current[i] -= dt
      const u = Math.max(0, impactLife.current[i] / 0.38)
      m.visible = true
      m.scale.setScalar(0.5 + (1 - u) * 2.4)
      const mat = m.material as MeshBasicMaterial
      mat.opacity = u * 0.9
      mat.color.set(impactCol.current[i])
    }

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
      v.y -= 11 * dt
      sparkMats[i].opacity = Math.max(0, sparkLife.current[i] * 2.6)
      sm.lookAt(sm.position.x + v.x, sm.position.y + v.y, sm.position.z + v.z)
      sm.visible = true
    }

    for (const a of engine.actors) {
      if (a.action !== 'cast' && a.action !== 'combo') continue
      const fx = Math.sin(a.yaw)
      const fz = Math.cos(a.yaw)
      if (Math.random() < 0.4) {
        spawnSparks(a.x + fx * 0.7, 1.45 + a.airY, a.z + fz * 0.7, a.action === 'combo' ? '#ffe9a8' : '#fff4d2', 2, fx * 4, fz * 4)
      }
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
            <cylinderGeometry args={[0.018, 0.055, 3.4, 8]} />
            <meshBasicMaterial color="#fff6e8" {...glow} opacity={0.98} />
          </mesh>
          <mesh
            ref={(el) => {
              if (el) glows.current[i] = el
            }}
            visible={false}
          >
            <cylinderGeometry args={[0.07, 0.16, 3.1, 8]} />
            <meshBasicMaterial color="#ffaa66" {...glow} opacity={0.5} />
          </mesh>
          <mesh
            ref={(el) => {
              if (el) tips.current[i] = el
            }}
            visible={false}
          >
            <coneGeometry args={[0.12, 0.55, 8]} />
            <meshBasicMaterial color="#ffffff" {...glow} opacity={1} />
          </mesh>
          <mesh
            ref={(el) => {
              if (el) discs.current[i] = el
            }}
            visible={false}
          >
            <sphereGeometry args={[0.32, 12, 12]} />
            <meshBasicMaterial color="#ffffff" {...glow} opacity={0.38} />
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
            <circleGeometry args={[0.7, 20]} />
            <meshBasicMaterial color="#ffaa66" {...glow} opacity={0.35} />
          </mesh>
          {Array.from({ length: 8 }).map((__, k) => (
            <mesh
              key={k}
              ref={(el) => {
                if (!trails.current[i]) trails.current[i] = []
                if (el) trails.current[i][k] = el
              }}
              visible={false}
            >
              <sphereGeometry args={[0.09, 8, 8]} />
              <meshBasicMaterial color="#ffaa66" {...glow} opacity={0.5} />
            </mesh>
          ))}
        </group>
      ))}
      {Array.from({ length: 16 }).map((_, i) => (
        <mesh
          key={`imp-${i}`}
          ref={(el) => {
            if (el) impacts.current[i] = el
          }}
          visible={false}
        >
          <sphereGeometry args={[0.28, 12, 12]} />
          <meshBasicMaterial color="#ffaa66" {...glow} opacity={0.9} />
        </mesh>
      ))}
      <group>
        {Array.from({ length: 96 }).map((_, i) => (
          <mesh
            key={i}
            ref={(el) => {
              if (el) sparkMesh.current[i] = el
            }}
            visible={false}
            material={sparkMats[i]}
          >
            <sphereGeometry args={[0.035, 6, 6]} />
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


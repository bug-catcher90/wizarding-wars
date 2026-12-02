import { useAnimations, useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Color, Group, LoopOnce, Mesh, MeshStandardMaterial, Object3D } from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { ARCHETYPE_BY_ID } from '../../data/archetypes'
import { TEAM_BY_ID } from '../../data/teams'
import type { Actor } from '../engine'

useGLTF.preload('/models/mage.glb')
useGLTF.preload('/models/knight.glb')

function clipFor(action: Actor['action']) {
  if (action === 'run') return 'Running_A'
  if (action === 'walk') return 'Walking_A'
  if (action === 'cast') return 'Throw'
  if (action === 'dodge') return 'Jump_Start'
  if (action === 'block') return 'Idle_B'
  if (action === 'dead') return 'Death_A'
  return 'Idle_A'
}

export function WizardRig({ actor }: { actor: Actor }) {
  const arch = ARCHETYPE_BY_ID[actor.archetypeId]
  const team = TEAM_BY_ID[actor.teamId]
  const src = arch.id === 'frost-binder' ? '/models/mage.glb' : '/models/knight.glb'
  const { scene, animations } = useGLTF(src)
  const cloned = useMemo(() => cloneSkinned(scene), [scene])
  const group = useRef<Group>(null)
  const { actions } = useAnimations(animations, group)
  const current = useRef('Idle_A')
  const tint = useMemo(() => new Color(actor.isPlayer ? arch.cloak : team.colors.cloth), [actor.isPlayer, arch.cloak, team.colors.cloth])
  const trim = useMemo(() => new Color(team.colors.secondary), [team.colors.secondary])
  const accent = useMemo(() => new Color(arch.accent), [arch.accent])

  useEffect(() => {
    cloned.scale.setScalar(0.98)
    cloned.traverse((o) => {
      const mesh = o as Mesh
      if (!mesh.isMesh) return
      mesh.castShadow = true
      mesh.receiveShadow = true
      const mat = (mesh.material as MeshStandardMaterial).clone()
      mesh.material = mat
      const n = mesh.name.toLowerCase()
      if (n.includes('cape') || n.includes('hat') || n.includes('body')) {
        mat.color.copy(tint)
        mat.roughness = 0.55
        mat.metalness = 0.08
      } else if (n.includes('helmet') || n.includes('visor')) {
        mat.color.copy(trim)
        mat.metalness = 0.65
        mat.roughness = 0.3
      } else if (n.includes('arm') || n.includes('leg')) {
        mat.color.multiplyScalar(0.85)
      }
      mat.envMapIntensity = 0.8
    })
  }, [cloned, tint, trim])

  useEffect(() => {
    const idle = actions.Idle_A
    idle?.reset().fadeIn(0.2).play()
    current.current = 'Idle_A'
    return () => {
      idle?.fadeOut(0.1)
    }
  }, [actions])

  useFrame((_, dt) => {
    const g = group.current
    if (!g) return
    g.visible = actor.alive || actor.action === 'dead'
    g.position.set(actor.x, 0, actor.z)
    g.rotation.y = actor.yaw
    const want = clipFor(actor.action)
    if (want !== current.current) {
      const next = actions[want]
      const prev = actions[current.current]
      if (next) {
        next.reset().setEffectiveTimeScale(actor.action === 'run' ? 1.15 : 1).fadeIn(0.12).play()
        if (actor.action === 'cast' || actor.action === 'dodge' || actor.action === 'dead') next.setLoop(LoopOnce, 1) 
      }
      prev?.fadeOut(0.12)
      current.current = want
    }
    void dt
    cloned.traverse((o) => {
      if (o.name === 'ward-wand') {
        /* wand follows handslot */
      }
    })
  })

  const wandColor = accent

  return (
    <group ref={group} dispose={null}>
      <primitive object={cloned} />
      <WandAnchor cloned={cloned} color={wandColor} />
    </group>
  )
}

function WandAnchor({ cloned, color }: { cloned: Object3D; color: Color }) {
  const ref = useRef<Group>(null)
  useEffect(() => {
    const slot = cloned.getObjectByName('handslot.r') ?? cloned.getObjectByName('hand.r')
    if (slot && ref.current) slot.add(ref.current)
    return () => {
      if (ref.current?.parent) ref.current.parent.remove(ref.current)
    }
  }, [cloned])
  return (
    <group ref={ref} rotation={[Math.PI / 2, 0, 0]} position={[0, 0.02, 0.02]}>
      <mesh>
        <cylinderGeometry args={[0.018, 0.028, 0.55, 8]} />
        <meshStandardMaterial color="#3a2414" roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.28, 0]}>
        <sphereGeometry args={[0.04, 10, 10]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={2.8} toneMapped={false} />
      </mesh>
    </group>
  )
}

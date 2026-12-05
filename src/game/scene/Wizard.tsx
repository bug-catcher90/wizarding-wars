import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimationMixer, Color, Group, Mesh, MeshStandardMaterial, Object3D, Quaternion, Vector3 } from 'three'
import { ARCHETYPE_BY_ID } from '../../data/archetypes'
import { TEAM_BY_ID } from '../../data/teams'
import type { Actor, GameEngine } from '../engine'
import { makeHatGeometry } from './gown'
import {
  applyStudioPose,
  cloneCharacter,
  loadCharacterKit,
  locoClip,
  makeActions,
  setClothing,
  spellClipFor,
  syncCharacter,
  type CharacterKit,
  type PlayerState,
} from './characterPlayer'
import { fitHeightScale, measureStandingHeight } from './mixamoRig'

const BONE = {
  hips: 'Hips',
  head: 'Head',
  rightHand: 'RightHand',
} as const

function findBone(root: Object3D, key: string) {
  return (
    root.getObjectByName(`mixamorig${key}`) ??
    root.getObjectByName(`mixamorig:${key}`) ??
    root.getObjectByName(key) ??
    null
  )
}

function BoneFollow({
  root,
  bone,
  children,
  follow = 1,
}: {
  root: Object3D
  bone: string
  children: ReactNode
  follow?: number
}) {
  const ref = useRef<Group>(null)
  const pos = useMemo(() => new Vector3(), [])
  const quat = useMemo(() => new Quaternion(), [])
  const scl = useMemo(() => new Vector3(), [])
  const parentQ = useMemo(() => new Quaternion(), [])
  const boneQ = useMemo(() => new Quaternion(), [])
  const targetQ = useMemo(() => new Quaternion(), [])
  useFrame(() => {
    const b = findBone(root, bone)
    const g = ref.current
    if (!b || !g?.parent) return
    b.updateWorldMatrix(true, false)
    b.matrixWorld.decompose(pos, quat, scl)
    g.parent.worldToLocal(pos)
    g.position.copy(pos)
    g.parent.getWorldQuaternion(parentQ)
    boneQ.copy(parentQ).invert().multiply(quat)
    targetQ.identity().slerp(boneQ, follow)
    g.quaternion.copy(targetQ)
    g.scale.setScalar(1)
  }, 1)
  return <group ref={ref}>{children}</group>
}

function HatFollow({ root, cloak }: { root: Object3D; cloak: string }) {
  const geo = useMemo(() => makeHatGeometry(), [])
  return (
    <BoneFollow root={root} bone={BONE.head} follow={0.92}>
      <mesh geometry={geo} position={[0, 0.1, 0.01]} scale={0.58} rotation={[0.05, 0, 0]} castShadow>
        <meshPhysicalMaterial color={cloak} roughness={0.7} metalness={0.02} sheen={0.4} sheenColor={cloak} />
      </mesh>
    </BoneFollow>
  )
}

function tintClothes(root: Object3D, robe: string, tunic: string, trousers: string) {
  root.traverse((o) => {
    const mesh = o as Mesh
    if (!mesh.isMesh) return
    const mat = mesh.material as MeshStandardMaterial
    if (!mat || Array.isArray(mesh.material)) return
    if (mesh.name === 'Robe') mat.color = new Color(robe)
    if (mesh.name === 'Tunic') mat.color = new Color(tunic)
    if (mesh.name === 'Trousers') mat.color = new Color(trousers)
  })
}

export function WizardRig({ actor, engine }: { actor: Actor; engine: GameEngine }) {
  const arch = ARCHETYPE_BY_ID[actor.archetypeId]
  const team = TEAM_BY_ID[actor.teamId]
  const group = useRef<Group>(null)
  const body = useRef<Group>(null)
  const cloak = actor.isPlayer ? arch.cloak : team.colors.cloth
  const [kit, setKit] = useState<CharacterKit | null>(null)

  useEffect(() => {
    let live = true
    loadCharacterKit()
      .then((next) => {
        if (live) setKit(next)
      })
      .catch((err) => console.error('[wizard-kit]', err))
    return () => {
      live = false
    }
  }, [])

  const rig = useMemo(() => {
    if (!kit) return null
    const cloned = cloneCharacter(kit)
    setClothing(cloned, true, true)
    tintClothes(cloned, cloak, arch.id === 'frost-binder' ? '#f4f6f8' : '#f7f7f4', '#111113')
    cloned.updateMatrixWorld(true)
    const dim = measureStandingHeight(cloned)
    const targetH = arch.id === 'frost-binder' ? 1.68 : 1.78
    const fit = fitHeightScale(dim.height, targetH)
    return { cloned, fit, minY: dim.minY }
  }, [kit, arch.id, cloak])

  const mixer = useMemo(() => (rig && kit ? new AnimationMixer(rig.cloned) : null), [rig, kit])
  const actions = useMemo(
    () => (rig && kit && mixer ? makeActions(mixer, kit, rig.cloned) : null),
    [rig, kit, mixer],
  )
  const current = useRef<PlayerState>({ body: '', spell: null })

  useLayoutEffect(() => {
    current.current = { body: '', spell: null }
    if (mixer && actions) syncCharacter(actions, current.current, 'idle', null, 0)
  }, [mixer, actions])

  useFrame((_, dt) => {
    const g = group.current
    const b = body.current
    if (!g || !rig || !mixer || !actions) return
    g.visible = actor.alive || actor.action === 'dead'
    mixer.update(dt)
    const want = locoClip(actor, engine.time)
    const spell = spellClipFor(actor)
    syncCharacter(actions, current.current, want, spell)
    const stance = actor.ducking ? 'crouch' : actor.speed > 0.6 ? 'walk' : 'stand'
    const spellDur = Math.max(0.05, actor.actionUntil - actor.actionStart)
    const t = spell ? Math.min(1, (engine.time - actor.actionStart) / spellDur) : 0
    applyStudioPose(rig.cloned, want, spell, t, stance)

    const flopX = b?.rotation.x ?? 0
    const flopY = b?.position.y ?? 0
    g.position.set(actor.x, actor.airY, actor.z)
    g.rotation.y = actor.yaw
    if (b) {
      const dead = !actor.alive || actor.action === 'dead' || actor.action === 'hitHeavy'
      const flop = dead ? -Math.PI / 2 : 0
      b.rotation.x = flopX + (flop - flopX) * Math.min(1, dt * 5)
      b.position.y = flopY + ((dead ? 0.12 : 0) - flopY) * Math.min(1, dt * 5)
    }
  }, 0)

  if (!rig) return <group ref={group} dispose={null} />

  return (
    <group ref={group} dispose={null}>
      <group ref={body}>
        <group scale={rig.fit} position={[0, -rig.minY * rig.fit, 0]}>
          <primitive object={rig.cloned} />
        </group>
        {arch.hat && <HatFollow root={rig.cloned} cloak={cloak} />}
      </group>
    </group>
  )
}

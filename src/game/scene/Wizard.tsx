import { useGLTF, useTexture } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import {
  AnimationMixer,
  Color,
  DoubleSide,
  Group,
  LoopOnce,
  LoopRepeat,
  Object3D,
  Quaternion,
  RepeatWrapping,
  Skeleton,
  SkinnedMesh,
  SRGBColorSpace,
  Vector3,
  type Texture,
} from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { ARCHETYPE_BY_ID } from '../../data/archetypes'
import { TEAM_BY_ID } from '../../data/teams'
import { applyCombatPose, type BoneMap } from '../combatPose'
import type { Actor, GameEngine } from '../engine'
import { makeGownGeometry, makeShoulderCloak } from './gown'
import { dressHogwarts, makeHatGeometry } from './hogwartsRobe'

useGLTF.preload('/models/xbot.glb')
useGLTF.preload('/models/mixamo/Remy.glb')
useGLTF.preload('/models/mixamo/Megan.glb')

const BONE = {
  hips: 'Hips',
  spine: 'Spine',
  spine1: 'Spine1',
  spine2: 'Spine2',
  neck: 'Neck',
  head: 'Head',
  leftArm: 'LeftArm',
  rightArm: 'RightArm',
  leftFore: 'LeftForeArm',
  rightFore: 'RightForeArm',
  leftHand: 'LeftHand',
  rightHand: 'RightHand',
  leftUpLeg: 'LeftUpLeg',
  rightUpLeg: 'RightUpLeg',
  leftLeg: 'LeftLeg',
  rightLeg: 'RightLeg',
  leftFoot: 'LeftFoot',
  rightFoot: 'RightFoot',
} as const

function findBone(root: Object3D, key: string) {
  return (
    root.getObjectByName(`mixamorig${key}`) ??
    root.getObjectByName(`mixamorig:${key}`) ??
    root.getObjectByName(key) ??
    null
  )
}

function clipFor(action: Actor['action']) {
  if (action === 'run') return 'run'
  if (action === 'walk') return 'walk'
  if (action === 'dead' || action === 'hitHeavy') return 'sad_pose'
  return 'idle'
}

function bodyUrlFor(id: string) {
  return id === 'frost-binder' ? '/models/mixamo/Megan.glb' : '/models/mixamo/Remy.glb'
}

function skinnedSkeleton(root: Object3D): Skeleton | null {
  let bones = 0
  let skeleton: Skeleton | null = null
  root.traverse((o) => {
    const m = o as SkinnedMesh
    if (!('skeleton' in m) || !m.skeleton) return
    if (m.skeleton.bones.length > bones) {
      bones = m.skeleton.bones.length
      skeleton = m.skeleton
    }
  })
  return skeleton
}

function copyPose(from: Object3D, to: Object3D) {
  const src = skinnedSkeleton(from)
  const dst = skinnedSkeleton(to)
  if (!src || !dst) return
  const byName = new Map(src.bones.map((b) => [b.name.replace(/:/g, ''), b]))
  for (const bone of dst.bones) {
    const match = byName.get(bone.name.replace(/:/g, ''))
    if (match) bone.quaternion.copy(match.quaternion)
  }
}

function BoneFollow({
  root,
  bone,
  children,
  orient = 'bone',
}: {
  root: Object3D
  bone: string
  children: ReactNode
  orient?: 'bone' | 'up'
}) {
  const ref = useRef<Group>(null)
  const pos = useMemo(() => new Vector3(), [])
  const quat = useMemo(() => new Quaternion(), [])
  const scl = useMemo(() => new Vector3(), [])
  const parentQ = useMemo(() => new Quaternion(), [])
  useFrame(() => {
    const b = findBone(root, bone)
    const g = ref.current
    if (!b || !g?.parent) return
    b.updateWorldMatrix(true, false)
    b.matrixWorld.decompose(pos, quat, scl)
    g.parent.worldToLocal(pos)
    g.position.copy(pos)
    if (orient === 'up') {
      g.quaternion.identity()
    } else {
      g.parent.getWorldQuaternion(parentQ)
      g.quaternion.copy(parentQ.invert()).multiply(quat)
    }
    g.scale.setScalar(1)
  })
  return <group ref={ref}>{children}</group>
}

function useGarmentMaps() {
  const maps = useTexture({
    leatherDiff: '/textures/leather_diff.jpg',
    leatherNor: '/textures/leather_nor.jpg',
    fabricNor: '/textures/fabric_nor.jpg',
    fabricRough: '/textures/fabric_rough.jpg',
  })
  useLayoutEffect(() => {
    const tile = (t: Texture | undefined, srgb = false) => {
      if (!t) return
      t.wrapS = t.wrapT = RepeatWrapping
      t.repeat.set(2, 2)
      t.anisotropy = 8
      if (srgb) t.colorSpace = SRGBColorSpace
    }
    tile(maps.leatherDiff, true)
    tile(maps.leatherNor)
    tile(maps.fabricNor)
    tile(maps.fabricRough)
  }, [maps])
  return maps
}

function Cloth({
  color,
  fabricNor,
  fabricRough,
}: {
  color: string
  fabricNor: Texture
  fabricRough: Texture
}) {
  return (
    <meshPhysicalMaterial
      color={color}
      roughness={0.5}
      metalness={0.04}
      sheen={0.55}
      sheenColor={color}
      sheenRoughness={0.38}
      side={DoubleSide}
      normalMap={fabricNor}
      roughnessMap={fabricRough}
      envMapIntensity={0.7}
    />
  )
}

function Wardrobe({
  root,
  cloak,
  trim,
  accent,
  pointed,
  ducking,
  casting,
  leatherDiff,
  leatherNor,
  fabricNor,
  fabricRough,
}: {
  root: Object3D
  cloak: string
  trim: string
  accent: string
  pointed: boolean
  ducking: boolean
  casting: boolean
  leatherDiff: Texture
  leatherNor: Texture
  fabricNor: Texture
  fabricRough: Texture
}) {
  const accentCol = useMemo(() => new Color(accent), [accent])
  const hatGeo = useMemo(() => makeHatGeometry(), [])
  const gownOpen = useMemo(() => makeGownGeometry(true), [])
  const cloakGeo = useMemo(() => makeShoulderCloak(), [])

  return (
    <>
      {pointed && (
        <BoneFollow root={root} bone={BONE.head} orient="up">
          <mesh geometry={hatGeo} position={[0, 0.12, -0.03]} scale={0.82} rotation={[0.08, 0, 0]} castShadow>
            <meshPhysicalMaterial
              color={cloak}
              roughness={0.48}
              metalness={0.04}
              sheen={0.55}
              sheenColor={cloak}
              envMapIntensity={0.65}
            />
          </mesh>
        </BoneFollow>
      )}

      <BoneFollow root={root} bone={BONE.neck} orient="up">
        <mesh position={[0, -0.02, 0.01]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.07, 0.018, 8, 18]} />
          <meshStandardMaterial color="#f2ebe0" roughness={0.55} />
        </mesh>
        <mesh position={[0, -0.05, 0.025]} rotation={[0.2, 0, 0]} castShadow>
          <boxGeometry args={[0.028, 0.14, 0.012]} />
          <meshStandardMaterial color={accent} roughness={0.4} metalness={0.08} />
        </mesh>
      </BoneFollow>

      <BoneFollow root={root} bone={BONE.hips} orient="up">
        <group scale={[1, ducking ? 0.78 : 1, 1]}>
          <mesh geometry={cloakGeo} position={[0, 0.02, -0.03]} castShadow>
            <Cloth color={cloak} fabricNor={fabricNor} fabricRough={fabricRough} />
          </mesh>
          <mesh geometry={gownOpen} castShadow>
            <Cloth color={cloak} fabricNor={fabricNor} fabricRough={fabricRough} />
          </mesh>
          <mesh position={[0, 0.02, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <torusGeometry args={[0.13, 0.022, 10, 24]} />
            <meshStandardMaterial
              map={leatherDiff}
              normalMap={leatherNor}
              color="#3a2416"
              roughness={0.48}
              metalness={0.14}
            />
          </mesh>
          <mesh position={[0, 0.02, 0.13]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.028, 0.01, 8, 16]} />
            <meshStandardMaterial color={trim} metalness={0.85} roughness={0.22} />
          </mesh>
        </group>
      </BoneFollow>

      {([BONE.leftArm, BONE.rightArm] as const).map((bone) => (
        <BoneFollow key={bone} root={root} bone={bone}>
          <mesh position={[0.16, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.06, 0.095, 0.36, 14]} />
            <Cloth color={cloak} fabricNor={fabricNor} fabricRough={fabricRough} />
          </mesh>
        </BoneFollow>
      ))}

      {([BONE.leftFoot, BONE.rightFoot] as const).map((bone) => (
        <BoneFollow key={bone} root={root} bone={bone} orient="up">
          <mesh position={[0, 0.045, 0.055]} castShadow>
            <boxGeometry args={[0.11, 0.1, 0.24]} />
            <meshStandardMaterial
              map={leatherDiff}
              normalMap={leatherNor}
              color="#2a1810"
              roughness={0.42}
              metalness={0.08}
            />
          </mesh>
        </BoneFollow>
      ))}

      <BoneFollow root={root} bone={BONE.rightHand}>
        <group rotation={[Math.PI / 2, 0, 0]} position={[0.08, 0.02, 0]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.01, 0.015, 0.42, 8]} />
            <meshStandardMaterial color="#3a2414" roughness={0.42} metalness={0.08} />
          </mesh>
          <mesh position={[0, 0.22, 0]}>
            <sphereGeometry args={[casting ? 0.038 : 0.022, 10, 10]} />
            <meshStandardMaterial
              color={accentCol}
              emissive={accentCol}
              emissiveIntensity={casting ? 6.5 : 3.2}
              toneMapped={false}
            />
          </mesh>
          {casting && <pointLight color={accent} intensity={7} distance={3.4} position={[0, 0.22, 0]} />}
        </group>
      </BoneFollow>
    </>
  )
}

export function WizardRig({ actor, engine }: { actor: Actor; engine: GameEngine }) {
  const arch = ARCHETYPE_BY_ID[actor.archetypeId]
  const team = TEAM_BY_ID[actor.teamId]
  const url = bodyUrlFor(arch.id)
  const { scene } = useGLTF(url)
  const { scene: xbotScene, animations } = useGLTF('/models/xbot.glb')
  const cloned = useMemo(() => {
    const c = cloneSkinned(scene)
    c.traverse((o) => {
      if (o.name.includes(':')) o.name = o.name.replace(/:/g, '')
    })
    return c
  }, [scene])
  const driver = useMemo(() => cloneSkinned(xbotScene), [xbotScene])
  const group = useRef<Group>(null)
  const body = useRef<Group>(null)
  const mixer = useMemo(() => new AnimationMixer(driver), [driver])
  const actions = useMemo(() => {
    const map: Record<string, ReturnType<AnimationMixer['clipAction']>> = {}
    for (const clip of animations) map[clip.name] = mixer.clipAction(clip)
    return map
  }, [animations, mixer])
  const current = useRef('idle')
  const bones = useRef<BoneMap | null>(null)
  const maps = useGarmentMaps()
  const cloak = actor.isPlayer ? arch.cloak : team.colors.cloth
  const trim = team.colors.secondary
  const bulk = arch.id === 'cinder-warden' ? 1.02 : 0.98

  useLayoutEffect(() => {
    bones.current = {
      hips: findBone(cloned, BONE.hips),
      spine: findBone(cloned, BONE.spine),
      spine1: findBone(cloned, BONE.spine1),
      spine2: findBone(cloned, BONE.spine2),
      neck: findBone(cloned, BONE.neck),
      head: findBone(cloned, BONE.head),
      leftArm: findBone(cloned, BONE.leftArm),
      rightArm: findBone(cloned, BONE.rightArm),
      leftFore: findBone(cloned, BONE.leftFore),
      rightFore: findBone(cloned, BONE.rightFore),
      leftUpLeg: findBone(cloned, BONE.leftUpLeg),
      rightUpLeg: findBone(cloned, BONE.rightUpLeg),
      leftLeg: findBone(cloned, BONE.leftLeg),
      rightLeg: findBone(cloned, BONE.rightLeg),
    }
    dressHogwarts(cloned, {
      hair: arch.hair,
      frost: arch.id === 'frost-binder',
    })
  }, [cloned, arch.hair, arch.id])

  useLayoutEffect(() => {
    const idle = actions.idle
    idle?.reset().setLoop(LoopRepeat, Infinity).fadeIn(0.18).play()
    current.current = 'idle'
    return () => {
      idle?.fadeOut(0.08)
    }
  }, [actions])

  useFrame((_, dt) => {
    const g = group.current
    const b = body.current
    if (!g) return
    g.visible = actor.alive || actor.action === 'dead'
    g.position.set(actor.x, actor.airY, actor.z)
    g.rotation.y = actor.yaw

    mixer.update(dt)
    copyPose(driver, cloned)
    cloned.updateMatrixWorld(true)
    const want = clipFor(actor.action)
    if (want !== current.current) {
      const next = actions[want]
      const prev = actions[current.current]
      if (next) {
        next.reset().setEffectiveTimeScale(actor.action === 'run' ? 1.08 : 1).fadeIn(0.14).play()
        if (actor.action === 'dodge' || actor.action === 'dead') {
          next.setLoop(LoopOnce, 1)
          next.clampWhenFinished = true
        } else {
          next.setLoop(LoopRepeat, Infinity)
        }
      }
      prev?.fadeOut(0.14)
      current.current = want
    }

    if (bones.current) applyCombatPose(bones.current, actor, engine.time)

    if (b) {
      const dead = !actor.alive || actor.action === 'dead' || actor.action === 'hitHeavy'
      const flop = dead ? -Math.PI / 2 : 0
      b.rotation.x += (flop - b.rotation.x) * Math.min(1, dt * 5)
      b.position.y += ((dead ? 0.12 : 0) - b.position.y) * Math.min(1, dt * 5)
    }
  })

  return (
    <group ref={group} dispose={null} scale={bulk}>
      <group ref={body}>
        <primitive object={cloned} />
        <Wardrobe
          root={cloned}
          cloak={cloak}
          trim={trim}
          accent={arch.accent}
          pointed={arch.hat}
          ducking={actor.ducking || actor.action === 'duck'}
          casting={actor.action === 'cast' || actor.action === 'combo'}
          leatherDiff={maps.leatherDiff}
          leatherNor={maps.leatherNor}
          fabricNor={maps.fabricNor}
          fabricRough={maps.fabricRough}
        />
      </group>
    </group>
  )
}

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
  SRGBColorSpace,
  Vector3,
  type Texture,
} from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { ARCHETYPE_BY_ID } from '../../data/archetypes'
import { TEAM_BY_ID } from '../../data/teams'
import { applyCombatPose, type BoneMap } from '../combatPose'
import type { Actor, GameEngine } from '../engine'
import { makeGownGeometry, makeShoulderCloak, makeTunicGeometry, makeYokeGeometry } from './gown'
import { dressHogwarts, makeHatGeometry } from './hogwartsRobe'
import {
  captureWorldBind,
  fitHeightScale,
  measureStandingHeight,
  retargetBindDelta,
  sanitizeMixamoClip,
  stripMixamoNames,
  type BindPose,
} from './mixamoRig'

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
      roughness={0.62}
      metalness={0.04}
      sheen={0.38}
      sheenColor={color}
      sheenRoughness={0.48}
      side={DoubleSide}
      normalMap={fabricNor}
      roughnessMap={fabricRough}
      envMapIntensity={0.55}
    />
  )
}

function Wardrobe({
  root,
  cloak,
  trim,
  accent,
  lining,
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
  lining: string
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
  const gownClosed = useMemo(() => makeGownGeometry(false), [])
  const tunicGeo = useMemo(() => makeTunicGeometry(), [])
  const yokeGeo = useMemo(() => makeYokeGeometry(), [])
  const cloakGeo = useMemo(() => makeShoulderCloak(), [])

  return (
    <>
      {pointed && (
        <BoneFollow root={root} bone={BONE.head}>
          <mesh geometry={hatGeo} position={[0, 0.11, 0.01]} scale={0.62} rotation={[0.06, 0, 0]} castShadow>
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
        <mesh position={[0, -0.015, 0.008]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.05, 0.012, 8, 18]} />
          <meshStandardMaterial color="#efe6d6" roughness={0.55} />
        </mesh>
        <mesh position={[0, -0.04, 0.018]} rotation={[0.15, 0, 0]} castShadow>
          <boxGeometry args={[0.018, 0.09, 0.008]} />
          <meshStandardMaterial color={accent} roughness={0.4} metalness={0.08} />
        </mesh>
      </BoneFollow>

      <BoneFollow root={root} bone={BONE.hips} orient="up">
        <group scale={[1, ducking ? 0.82 : 1, 1]}>
          <mesh geometry={tunicGeo} castShadow>
            <meshPhysicalMaterial color={lining} roughness={0.55} metalness={0.03} sheen={0.25} />
          </mesh>
          <mesh geometry={gownClosed} castShadow>
            <Cloth color={cloak} fabricNor={fabricNor} fabricRough={fabricRough} />
          </mesh>
          <mesh position={[0, 0.02, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <torusGeometry args={[0.13, 0.02, 10, 24]} />
            <meshStandardMaterial
              map={leatherDiff}
              normalMap={leatherNor}
              color="#3a2416"
              roughness={0.48}
              metalness={0.14}
            />
          </mesh>
          <mesh position={[0, 0.02, 0.125]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.026, 0.009, 8, 16]} />
            <meshStandardMaterial color={trim} metalness={0.85} roughness={0.22} />
          </mesh>
        </group>
      </BoneFollow>

      <BoneFollow root={root} bone={BONE.spine2} orient="up">
        <mesh geometry={yokeGeo} position={[0, 0.02, 0]} castShadow>
          <Cloth color={cloak} fabricNor={fabricNor} fabricRough={fabricRough} />
        </mesh>
        <mesh geometry={cloakGeo} position={[0, -0.08, -0.03]} castShadow>
          <Cloth color={cloak} fabricNor={fabricNor} fabricRough={fabricRough} />
        </mesh>
      </BoneFollow>

      {([BONE.leftArm, BONE.rightArm] as const).map((bone) => (
        <BoneFollow key={bone} root={root} bone={bone}>
          <mesh position={[0, 0.02, 0]} castShadow>
            <sphereGeometry args={[0.068, 12, 10]} />
            <Cloth color={cloak} fabricNor={fabricNor} fabricRough={fabricRough} />
          </mesh>
          <mesh position={[0, 0.16, 0]} castShadow>
            <cylinderGeometry args={[0.05, 0.078, 0.34, 14]} />
            <Cloth color={cloak} fabricNor={fabricNor} fabricRough={fabricRough} />
          </mesh>
        </BoneFollow>
      ))}

      {([BONE.leftFoot, BONE.rightFoot] as const).map((bone) => (
        <BoneFollow key={bone} root={root} bone={bone} orient="up">
          <mesh position={[0, 0.04, 0.05]} castShadow>
            <boxGeometry args={[0.1, 0.09, 0.22]} />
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
        <group position={[0, 0.08, 0.015]} rotation={[0.2, 0, 0.15]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.009, 0.013, 0.34, 8]} />
            <meshStandardMaterial color="#3a2414" roughness={0.42} metalness={0.08} />
          </mesh>
          <mesh position={[0, 0.18, 0]}>
            <sphereGeometry args={[casting ? 0.032 : 0.018, 10, 10]} />
            <meshStandardMaterial
              color={accentCol}
              emissive={accentCol}
              emissiveIntensity={casting ? 6.5 : 3.2}
              toneMapped={false}
            />
          </mesh>
          {casting && <pointLight color={accent} intensity={7} distance={3.4} position={[0, 0.18, 0]} />}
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
  const group = useRef<Group>(null)
  const body = useRef<Group>(null)
  const maps = useGarmentMaps()
  const cloak = actor.isPlayer ? arch.cloak : team.colors.cloth
  const trim = team.colors.secondary
  const lining = arch.id === 'frost-binder' ? '#15243a' : '#2a1214'

  const rig = useMemo(() => {
    const cloned = cloneSkinned(scene)
    const driver = cloneSkinned(xbotScene)
    stripMixamoNames(cloned)
    stripMixamoNames(driver)
    const clips = animations.map(sanitizeMixamoClip)
    cloned.updateMatrixWorld(true)
    driver.updateMatrixWorld(true)
    const dstBind = captureWorldBind(cloned)
    const srcBind = captureWorldBind(driver)
    const dim = measureStandingHeight(cloned)
    const targetH = arch.id === 'frost-binder' ? 1.68 : 1.78
    const fit = fitHeightScale(dim.height, targetH)
    return { cloned, driver, clips, dstBind, srcBind, fit, minY: dim.minY }
  }, [scene, xbotScene, animations, arch.id])

  const mixer = useMemo(() => new AnimationMixer(rig.driver), [rig.driver])
  const actions = useMemo(() => {
    const map: Record<string, ReturnType<AnimationMixer['clipAction']>> = {}
    for (const clip of rig.clips) map[clip.name] = mixer.clipAction(clip)
    return map
  }, [rig.clips, mixer])
  const current = useRef('idle')
  const bones = useRef<BoneMap | null>(null)
  const binds = useRef<{ src: BindPose; dst: BindPose } | null>(null)

  useLayoutEffect(() => {
    bones.current = {
      hips: findBone(rig.driver, BONE.hips),
      spine: findBone(rig.driver, BONE.spine),
      spine1: findBone(rig.driver, BONE.spine1),
      spine2: findBone(rig.driver, BONE.spine2),
      neck: findBone(rig.driver, BONE.neck),
      head: findBone(rig.driver, BONE.head),
      leftArm: findBone(rig.driver, BONE.leftArm),
      rightArm: findBone(rig.driver, BONE.rightArm),
      leftFore: findBone(rig.driver, BONE.leftFore),
      rightFore: findBone(rig.driver, BONE.rightFore),
      leftUpLeg: findBone(rig.driver, BONE.leftUpLeg),
      rightUpLeg: findBone(rig.driver, BONE.rightUpLeg),
      leftLeg: findBone(rig.driver, BONE.leftLeg),
      rightLeg: findBone(rig.driver, BONE.rightLeg),
    }
    binds.current = { src: rig.srcBind, dst: rig.dstBind }
    dressHogwarts(rig.cloned, {
      hair: arch.hair,
      frost: arch.id === 'frost-binder',
    })
  }, [rig, arch.hair, arch.id])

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

    mixer.update(dt)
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

    const flopX = b?.rotation.x ?? 0
    const flopY = b?.position.y ?? 0
    g.position.set(0, 0, 0)
    g.rotation.set(0, 0, 0)
    g.scale.set(1, 1, 1)
    if (b) {
      b.rotation.x = 0
      b.position.y = 0
    }
    if (binds.current) retargetBindDelta(rig.driver, rig.cloned, binds.current.src, binds.current.dst)

    g.position.set(actor.x, actor.airY, actor.z)
    g.rotation.y = actor.yaw
    if (b) {
      const dead = !actor.alive || actor.action === 'dead' || actor.action === 'hitHeavy'
      const flop = dead ? -Math.PI / 2 : 0
      b.rotation.x = flopX + (flop - flopX) * Math.min(1, dt * 5)
      b.position.y = flopY + ((dead ? 0.12 : 0) - flopY) * Math.min(1, dt * 5)
    }
  })

  return (
    <group ref={group} dispose={null}>
      <group ref={body}>
        <group scale={rig.fit} position={[0, -rig.minY * rig.fit, 0]}>
          <primitive object={rig.cloned} />
        </group>
        <Wardrobe
          root={rig.cloned}
          cloak={cloak}
          trim={trim}
          accent={arch.accent}
          lining={lining}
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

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
import { applyCombatPose, applyIdleStance, type BoneMap } from '../combatPose'
import type { Actor, GameEngine } from '../engine'
import {
  makeCoatHood,
  makeCoatLining,
  makeCoatShell,
  makeCoatSleeve,
  makeShirtBody,
} from './gown'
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

function clipFor(actor: Actor) {
  if (actor.action === 'dead' || actor.action === 'hitHeavy') return 'sad_pose'
  if (actor.action === 'jump' || actor.action === 'dodge') return 'idle'
  if (actor.action === 'run' || actor.speed > 9.5) return 'run'
  if (actor.action === 'walk' || actor.speed > 0.6) return 'walk'
  return 'idle'
}

function bodyUrlFor(id: string) {
  return id === 'frost-binder' ? '/models/mixamo/Megan.glb' : '/models/mixamo/Remy.glb'
}

function BoneFollow({
  root,
  bone,
  children,
  follow = 1,
  lag = 0,
}: {
  root: Object3D
  bone: string
  children: ReactNode
  follow?: number
  lag?: number
}) {
  const ref = useRef<Group>(null)
  const pos = useMemo(() => new Vector3(), [])
  const quat = useMemo(() => new Quaternion(), [])
  const scl = useMemo(() => new Vector3(), [])
  const parentQ = useMemo(() => new Quaternion(), [])
  const boneQ = useMemo(() => new Quaternion(), [])
  const targetQ = useMemo(() => new Quaternion(), [])
  useFrame((_, dt) => {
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
    if (lag > 0) g.quaternion.slerp(targetQ, 1 - Math.exp(-dt / lag))
    else g.quaternion.copy(targetQ)
    g.scale.setScalar(1)
  }, 1)
  return <group ref={ref}>{children}</group>
}

function useGarmentMaps() {
  const maps = useTexture({
    leatherDiff: '/textures/leather_diff.jpg',
    leatherNor: '/textures/leather_nor.jpg',
    fabricNor: '/textures/fabric_nor.jpg',
    fabricRough: '/textures/fabric_rough.jpg',
    woolDiff: '/textures/wool_diff.jpg',
    cottonDiff: '/textures/cotton_diff.jpg',
  })
  useLayoutEffect(() => {
    const tile = (t: Texture | undefined, srgb = false, rep = 4) => {
      if (!t) return
      t.wrapS = t.wrapT = RepeatWrapping
      t.repeat.set(rep, rep)
      t.anisotropy = 8
      if (srgb) t.colorSpace = SRGBColorSpace
    }
    tile(maps.leatherDiff, true, 2)
    tile(maps.leatherNor, false, 2)
    tile(maps.fabricNor, false, 6)
    tile(maps.fabricRough, false, 6)
    tile(maps.woolDiff, true, 6)
    tile(maps.cottonDiff, true, 8)
  }, [maps])
  return maps
}

function Wool({
  color,
  map,
  fabricNor,
  fabricRough,
  lining = false,
}: {
  color: string
  map: Texture
  fabricNor: Texture
  fabricRough: Texture
  lining?: boolean
}) {
  return (
    <meshPhysicalMaterial
      color={color}
      map={map}
      roughness={lining ? 0.48 : 0.7}
      metalness={0.02}
      sheen={lining ? 0.55 : 0.42}
      sheenColor={color}
      sheenRoughness={lining ? 0.4 : 0.62}
      side={DoubleSide}
      normalMap={fabricNor}
      normalScale={[0.45, 0.45]}
      roughnessMap={fabricRough}
      envMapIntensity={0.38}
    />
  )
}

function Wardrobe({
  root,
  cloak,
  lining,
  shirt,
  accent,
  pointed,
  needsShirt,
  casting,
  leatherDiff,
  leatherNor,
  fabricNor,
  fabricRough,
  woolDiff,
  cottonDiff,
}: {
  root: Object3D
  cloak: string
  lining: string
  shirt: string
  accent: string
  pointed: boolean
  needsShirt: boolean
  casting: boolean
  leatherDiff: Texture
  leatherNor: Texture
  fabricNor: Texture
  fabricRough: Texture
  woolDiff: Texture
  cottonDiff: Texture
}) {
  const accentCol = useMemo(() => new Color(accent), [accent])
  const hatGeo = useMemo(() => makeHatGeometry(), [])
  const coatGeo = useMemo(() => makeCoatShell(), [])
  const liningGeo = useMemo(() => makeCoatLining(), [])
  const sleeveGeo = useMemo(() => makeCoatSleeve(), [])
  const shirtGeo = useMemo(() => makeShirtBody(), [])
  const cowlGeo = useMemo(() => makeCoatHood(), [])

  return (
    <>
      {pointed && (
        <BoneFollow root={root} bone={BONE.head} follow={0.9}>
          <mesh geometry={hatGeo} position={[0, 0.1, 0.01]} scale={0.58} rotation={[0.05, 0, 0]} castShadow>
            <Wool color={cloak} map={woolDiff} fabricNor={fabricNor} fabricRough={fabricRough} />
          </mesh>
        </BoneFollow>
      )}

      {needsShirt && (
        <BoneFollow root={root} bone={BONE.spine2} follow={0.88}>
          <mesh geometry={shirtGeo} castShadow>
            <meshPhysicalMaterial
              color={shirt}
              map={cottonDiff}
              roughness={0.78}
              metalness={0}
              sheen={0.16}
              side={DoubleSide}
              normalMap={fabricNor}
              roughnessMap={fabricRough}
            />
          </mesh>
        </BoneFollow>
      )}

      <BoneFollow root={root} bone={BONE.spine2} follow={0.22} lag={0.1}>
        <mesh geometry={liningGeo} castShadow>
          <Wool color={lining} map={woolDiff} fabricNor={fabricNor} fabricRough={fabricRough} lining />
        </mesh>
        <mesh geometry={coatGeo} castShadow>
          <Wool color={cloak} map={woolDiff} fabricNor={fabricNor} fabricRough={fabricRough} />
        </mesh>
        <mesh geometry={cowlGeo} position={[0, 0.08, -0.06]} rotation={[0.25, 0, 0]} castShadow>
          <Wool color={cloak} map={woolDiff} fabricNor={fabricNor} fabricRough={fabricRough} />
        </mesh>
        <mesh geometry={sleeveGeo} position={[-0.18, 0.05, 0.02]} rotation={[Math.PI, 0, 0.38]} castShadow>
          <Wool color={cloak} map={woolDiff} fabricNor={fabricNor} fabricRough={fabricRough} />
        </mesh>
        <mesh geometry={sleeveGeo} position={[0.18, 0.05, 0.02]} rotation={[Math.PI, 0, -0.38]} castShadow>
          <Wool color={cloak} map={woolDiff} fabricNor={fabricNor} fabricRough={fabricRough} />
        </mesh>
      </BoneFollow>

      {([BONE.leftFoot, BONE.rightFoot] as const).map((bone) => (
        <BoneFollow key={bone} root={root} bone={bone} follow={1}>
          <mesh position={[0, 0.07, 0]} castShadow>
            <cylinderGeometry args={[0.04, 0.046, 0.13, 10]} />
            <meshStandardMaterial
              map={leatherDiff}
              normalMap={leatherNor}
              color="#2a1810"
              roughness={0.42}
              metalness={0.08}
            />
          </mesh>
          <mesh position={[0, 0.03, 0.05]} castShadow>
            <boxGeometry args={[0.08, 0.065, 0.17]} />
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

      <BoneFollow root={root} bone={BONE.rightHand} follow={1}>
        <group position={[0, 0.07, 0.018]} rotation={[0.12, 0.05, 0.08]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.008, 0.012, 0.32, 8]} />
            <meshStandardMaterial color="#3a2414" roughness={0.42} metalness={0.08} />
          </mesh>
          <mesh position={[0, 0.17, 0]}>
            <sphereGeometry args={[casting ? 0.028 : 0.016, 10, 10]} />
            <meshStandardMaterial
              color={accentCol}
              emissive={accentCol}
              emissiveIntensity={casting ? 6.5 : 3.2}
              toneMapped={false}
            />
          </mesh>
          {casting && <pointLight color={accent} intensity={7} distance={3.4} position={[0, 0.17, 0]} />}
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
  const frost = arch.id === 'frost-binder'
  const lining = frost ? '#8eb4d4' : '#c45c48'
  const shirt = frost ? '#d7e2ee' : '#e6d7c4'
  const trousers = frost ? '#1a2436' : '#2c2a32'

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
      frost,
      shirt,
      trousers,
      cottonDiff: maps.cottonDiff,
      woolDiff: maps.woolDiff,
      fabricNor: maps.fabricNor,
      fabricRough: maps.fabricRough,
    })
  }, [rig, arch.hair, frost, shirt, trousers, maps])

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
    const want = clipFor(actor)
    if (want !== current.current) {
      const next = actions[want]
      const prev = actions[current.current]
      if (next) {
        const scale = want === 'idle' ? 0.85 : want === 'run' ? 1.12 : 1
        next.reset().setEffectiveTimeScale(scale).fadeIn(0.16).play()
        if (actor.action === 'dodge' || actor.action === 'dead') {
          next.setLoop(LoopOnce, 1)
          next.clampWhenFinished = true
        } else {
          next.setLoop(LoopRepeat, Infinity)
        }
      }
      prev?.fadeOut(0.16)
      current.current = want
    }

    if (bones.current) {
      const a = actor.action
      if (a === 'idle') applyIdleStance(bones.current, engine.time)
      else if (a !== 'walk' && a !== 'run') applyCombatPose(bones.current, actor, engine.time)
    }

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
  }, 0)

  return (
    <group ref={group} dispose={null}>
      <group ref={body}>
        <group scale={rig.fit} position={[0, -rig.minY * rig.fit, 0]}>
          <primitive object={rig.cloned} />
        </group>
        <Wardrobe
          root={rig.cloned}
          cloak={cloak}
          lining={lining}
          shirt={shirt}
          accent={arch.accent}
          pointed={arch.hat}
          needsShirt={!frost}
          casting={actor.action === 'cast' || actor.action === 'combo'}
          leatherDiff={maps.leatherDiff}
          leatherNor={maps.leatherNor}
          fabricNor={maps.fabricNor}
          fabricRough={maps.fabricRough}
          woolDiff={maps.woolDiff}
          cottonDiff={maps.cottonDiff}
        />
      </group>
    </group>
  )
}

import { useGLTF, useTexture } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  AnimationMixer,
  Color,
  Group,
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
import { makeHatGeometry } from './gown'
import {
  bindBodyToMixamo,
  loadLocoKit,
  playLoco,
  type LocoKit,
  type LocoName,
} from './characterEngine'
import {
  fitHeightScale,
  measureStandingHeight,
  poseHands,
  poseOpenCrouch,
  poseUnhunch,
  uniqueSkinnedGeometry,
  poseWandCarry,
  poseWandGuard,
  stripMixamoNames,
} from './mixamoRig'
import { combatLoadout } from '../../data/wardrobe'
import { loadClothesKit, loadDonorScene, type ClothesKit } from './clothesKit'
import { applyBodyShape, bakeBodyMorphs, blendDeltoidSkin, dressOutfit, graftDonorHeadAndHands } from './outfit'

useGLTF.preload('/models/human/body.glb')
void loadClothesKit()
void loadLocoKit()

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

function clipFor(actor: Actor): LocoName {
  if (actor.action === 'jump') return 'jump'
  if (actor.action === 'dodge') return 'roll'
  if (actor.action === 'duck') return 'crouch'
  if (actor.action === 'run' || actor.speed > 9.5) return 'run'
  if (actor.action === 'walk' || actor.speed > 0.6) return 'walk'
  return 'idle'
}

function bodyUrlFor(_id: string) {
  return '/models/human/body.glb'
}

/** Rigid props only (wand, hat). Clothes must be skinned slots, not BoneFollow. */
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

function Props({
  root,
  cloak,
  accent,
  pointed,
  casting,
}: {
  root: Object3D
  cloak: string
  accent: string
  pointed: boolean
  casting: boolean
}) {
  const accentCol = useMemo(() => new Color(accent), [accent])
  const hatGeo = useMemo(() => makeHatGeometry(), [])
  const maps = useGarmentMaps()

  return (
    <>
      {pointed && (
        <BoneFollow root={root} bone={BONE.head} follow={0.92}>
          <mesh geometry={hatGeo} position={[0, 0.1, 0.01]} scale={0.58} rotation={[0.05, 0, 0]} castShadow>
            <meshPhysicalMaterial
              color={cloak}
              map={maps.woolDiff}
              roughness={0.7}
              metalness={0.02}
              sheen={0.4}
              sheenColor={cloak}
              normalMap={maps.fabricNor}
              roughnessMap={maps.fabricRough}
            />
          </mesh>
        </BoneFollow>
      )}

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
  const group = useRef<Group>(null)
  const body = useRef<Group>(null)
  const maps = useGarmentMaps()
  const cloak = actor.isPlayer ? arch.cloak : team.colors.cloth
  const frost = arch.id === 'frost-binder'
  const shirt = frost ? '#f4f6f8' : '#f7f7f4'
  const trousers = '#111113'
  const [kit, setKit] = useState<ClothesKit | null>(null)
  const [loco, setLoco] = useState<LocoKit | null>(null)
  const [donorScene, setDonorScene] = useState<Object3D | null>(null)
  useEffect(() => {
    let live = true
    loadClothesKit().then((next) => {
      if (live) setKit(next)
    })
    loadLocoKit().then((next) => {
      if (live) setLoco(next)
    })
    loadDonorScene(frost).then((next) => {
      if (live) setDonorScene(next)
    })
    return () => {
      live = false
    }
  }, [frost])

  const rig = useMemo(() => {
    if (!loco || !donorScene) return null
    const cloned = cloneSkinned(scene)
    uniqueSkinnedGeometry(cloned)
    stripMixamoNames(cloned)
    applyBodyShape(
      cloned,
      arch.id === 'frost-binder'
        ? { feminine: 1, masculine: 0 }
        : { masculine: 1, feminine: 0, muscular: 0.1 },
    )
    bakeBodyMorphs(cloned)
    cloned.updateMatrixWorld(true)
    dressOutfit(
      cloned,
      {
        hair: arch.hair,
        skin: arch.skin,
        shirt,
        trousers,
        shoes: '#2a1810',
        robe: cloak,
      },
      maps,
      combatLoadout(arch.hat),
      kit ?? undefined,
    )
    const clips = bindBodyToMixamo(cloned, loco)
    blendDeltoidSkin(cloned)
    const donor = cloneSkinned(donorScene)
    uniqueSkinnedGeometry(donor)
    stripMixamoNames(donor)
    donor.updateMatrixWorld(true)
    graftDonorHeadAndHands(cloned, donor, arch.skin, { hair: true })
    const dim = measureStandingHeight(cloned)
    const targetH = arch.id === 'frost-binder' ? 1.68 : 1.78
    const fit = fitHeightScale(dim.height, targetH)
    return { cloned, clips, fit, minY: dim.minY }
    // Texture wrapper identity changes every R3F frame; do not re-skin on it.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dress on rig/colors, not map wrapper identity
  }, [scene, loco, kit, donorScene, arch.id, arch.hair, arch.skin, arch.hat, shirt, trousers, cloak])

  const mixer = useMemo(() => (rig ? new AnimationMixer(rig.cloned) : null), [rig])
  const actions = useMemo(() => {
    const map: Record<string, ReturnType<AnimationMixer['clipAction']>> = {}
    if (!rig || !mixer) return map
    for (const [name, clip] of Object.entries(rig.clips)) map[name] = mixer.clipAction(clip)
    return map
  }, [rig, mixer])
  const current = useRef({ name: '' })
  const bones = useRef<BoneMap | null>(null)

  useLayoutEffect(() => {
    if (!rig) return
    bones.current = {
      hips: findBone(rig.cloned, BONE.hips),
      spine: findBone(rig.cloned, BONE.spine),
      spine1: findBone(rig.cloned, BONE.spine1),
      spine2: findBone(rig.cloned, BONE.spine2),
      neck: findBone(rig.cloned, BONE.neck),
      head: findBone(rig.cloned, BONE.head),
      leftArm: findBone(rig.cloned, BONE.leftArm),
      rightArm: findBone(rig.cloned, BONE.rightArm),
      leftFore: findBone(rig.cloned, BONE.leftFore),
      rightFore: findBone(rig.cloned, BONE.rightFore),
      leftUpLeg: findBone(rig.cloned, BONE.leftUpLeg),
      rightUpLeg: findBone(rig.cloned, BONE.rightUpLeg),
      leftLeg: findBone(rig.cloned, BONE.leftLeg),
      rightLeg: findBone(rig.cloned, BONE.rightLeg),
    }
    current.current.name = ''
    if (mixer) playLoco(mixer, actions, current.current, 'idle', 0)
  }, [rig, mixer, actions])

  useFrame((_, dt) => {
    const g = group.current
    const b = body.current
    if (!g || !rig || !mixer) return
    g.visible = actor.alive || actor.action === 'dead'

    mixer.update(dt)
    const want = clipFor(actor)
    playLoco(mixer, actions, current.current, want)
    if (want === 'idle' || want === 'walk' || want === 'run') poseUnhunch(rig.cloned)
    if (want === 'crouch') {
      poseOpenCrouch(rig.cloned)
      poseWandGuard(rig.cloned)
    }
    if (want === 'walk') poseWandCarry(rig.cloned)
    poseHands(rig.cloned)

    if (bones.current) {
      const a = actor.action
      if (a === 'cast' || a === 'combo' || a === 'block' || a === 'hitHigh' || a === 'hitLow' || a === 'hitHeavy') {
        applyCombatPose(bones.current, actor, engine.time)
      }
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
        <Props
          root={rig.cloned}
          cloak={cloak}
          accent={arch.accent}
          pointed={arch.hat}
          casting={actor.action === 'cast' || actor.action === 'combo'}
        />
      </group>
    </group>
  )
}

import { useAnimations, useGLTF, useTexture } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import {
  Color,
  DoubleSide,
  Group,
  LoopOnce,
  LoopRepeat,
  Mesh,
  MeshStandardMaterial,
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
import type { Actor } from '../engine'

useGLTF.preload('/models/xbot.glb')

const BONE = {
  hips: 'Hips',
  spine2: 'Spine2',
  neck: 'Neck',
  head: 'Head',
  leftArm: 'LeftArm',
  rightArm: 'RightArm',
  leftFore: 'LeftForeArm',
  rightFore: 'RightForeArm',
  leftHand: 'LeftHand',
  rightHand: 'RightHand',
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
  if (action === 'dodge') return 'sneak_pose'
  if (action === 'dead') return 'sad_pose'
  return 'idle'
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
      sheen={0.5}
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
  leatherDiff: Texture
  leatherNor: Texture
  fabricNor: Texture
  fabricRough: Texture
}) {
  const accentCol = useMemo(() => new Color(accent), [accent])
  return (
    <>
      <BoneFollow root={root} bone={BONE.head} orient="up">
        <mesh position={[0, 0.04, -0.07]} rotation={[0.7, 0, 0]} castShadow>
          <sphereGeometry args={[0.12, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.7]} />
          <Cloth color={cloak} fabricNor={fabricNor} fabricRough={fabricRough} />
        </mesh>
        {pointed && (
          <mesh position={[0, 0.2, -0.08]} rotation={[0.25, 0, 0]} castShadow>
            <coneGeometry args={[0.09, 0.28, 8]} />
            <Cloth color={cloak} fabricNor={fabricNor} fabricRough={fabricRough} />
          </mesh>
        )}
      </BoneFollow>

      <BoneFollow root={root} bone={BONE.spine2} orient="up">
        <mesh position={[0, -0.35, -0.12]} rotation={[0.15, Math.PI / 2, 0]} castShadow>
          <cylinderGeometry args={[0.2, 0.28, 0.95, 12, 1, true, 0, Math.PI]} />
          <Cloth color={cloak} fabricNor={fabricNor} fabricRough={fabricRough} />
        </mesh>
      </BoneFollow>

      <BoneFollow root={root} bone={BONE.hips} orient="up">
        <mesh position={[0, -0.55, 0]} castShadow>
          <cylinderGeometry args={[0.17, 0.36, 0.95, 18]} />
          <Cloth color={cloak} fabricNor={fabricNor} fabricRough={fabricRough} />
        </mesh>
        <mesh position={[0, 0.04, 0]} castShadow>
          <cylinderGeometry args={[0.16, 0.17, 0.08, 14]} />
          <meshStandardMaterial
            map={leatherDiff}
            normalMap={leatherNor}
            color="#4a3020"
            roughness={0.5}
            metalness={0.12}
          />
        </mesh>
        <mesh position={[0, 0.04, 0.16]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.03, 0.012, 8, 14]} />
          <meshStandardMaterial color={trim} metalness={0.82} roughness={0.25} />
        </mesh>
      </BoneFollow>

      {([BONE.leftArm, BONE.rightArm] as const).map((bone) => (
        <BoneFollow key={bone} root={root} bone={bone}>
          <mesh position={[0.12, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.07, 0.055, 0.26, 10]} />
            <Cloth color={cloak} fabricNor={fabricNor} fabricRough={fabricRough} />
          </mesh>
        </BoneFollow>
      ))}

      {([BONE.leftFoot, BONE.rightFoot] as const).map((bone) => (
        <BoneFollow key={bone} root={root} bone={bone} orient="up">
          <mesh position={[0, 0.04, 0.05]} castShadow>
            <boxGeometry args={[0.1, 0.1, 0.22]} />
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
        <group rotation={[Math.PI / 2, 0, 0]} position={[0.03, 0.07, 0]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.01, 0.015, 0.42, 8]} />
            <meshStandardMaterial color="#3a2414" roughness={0.42} metalness={0.08} />
          </mesh>
          <mesh position={[0, 0.22, 0]}>
            <sphereGeometry args={[0.022, 10, 10]} />
            <meshStandardMaterial
              color={accentCol}
              emissive={accentCol}
              emissiveIntensity={3.2}
              toneMapped={false}
            />
          </mesh>
        </group>
      </BoneFollow>
    </>
  )
}

export function WizardRig({ actor }: { actor: Actor }) {
  const arch = ARCHETYPE_BY_ID[actor.archetypeId]
  const team = TEAM_BY_ID[actor.teamId]
  const { scene, animations } = useGLTF('/models/xbot.glb')
  const cloned = useMemo(() => cloneSkinned(scene), [scene])
  const group = useRef<Group>(null)
  const body = useRef<Group>(null)
  const { actions } = useAnimations(animations, group)
  const current = useRef('idle')
  const maps = useGarmentMaps()
  const cloak = actor.isPlayer ? arch.cloak : team.colors.cloth
  const trim = team.colors.secondary
  const bulk = arch.id === 'cinder-warden' ? 1.045 : 0.98

  useLayoutEffect(() => {
    cloned.traverse((o) => {
      const mesh = o as Mesh
      mesh.frustumCulled = false
      if (!mesh.isMesh) return
      mesh.castShadow = true
      mesh.receiveShadow = true
      const src = mesh.material as MeshStandardMaterial
      const mat = src.clone()
      mesh.material = mat
      mat.color.set(cloak).multiplyScalar(0.72)
      mat.metalness = 0.04
      mat.roughness = 0.62
      mat.envMapIntensity = 0.45
    })
  }, [cloned, cloak])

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
    g.position.set(actor.x, 0, actor.z)
    g.rotation.y = actor.yaw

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

    const arm = findBone(cloned, BONE.rightArm)
    const fore = findBone(cloned, BONE.rightFore)
    const cast = actor.action === 'cast' ? 1 : actor.action === 'block' ? 0.45 : 0
    if (arm && cast) {
      arm.rotation.z -= cast * 1.15
      arm.rotation.y += cast * 0.28
    }
    if (fore && cast) {
      fore.rotation.y += cast * 0.55
    }

    if (b) {
      const dead = !actor.alive || actor.action === 'dead'
      b.rotation.x += ((dead ? -Math.PI / 2 : 0) - b.rotation.x) * Math.min(1, dt * 6)
      b.position.y += ((dead ? 0.12 : 0) - b.position.y) * Math.min(1, dt * 6)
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
          leatherDiff={maps.leatherDiff}
          leatherNor={maps.leatherNor}
          fabricNor={maps.fabricNor}
          fabricRough={maps.fabricRough}
        />
      </group>
    </group>
  )
}

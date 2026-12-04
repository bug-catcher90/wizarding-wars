import {
  AnimationClip,
  Box3,
  BufferAttribute,
  BufferGeometry,
  Matrix4,
  Object3D,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  Vector3,
} from 'three'

export type BindPose = {
  worldQ: Map<string, Quaternion>
  worldP: Map<string, Vector3>
}

const _srcCur = new Quaternion()
const _srcBindInv = new Quaternion()
const _delta = new Quaternion()
const _desired = new Quaternion()
const _parent = new Quaternion()
const _box = new Box3()
const _size = new Vector3()

export function normalizeBoneName(name: string) {
  return name.replace(/:/g, '')
}

export function stripMixamoNames(root: Object3D) {
  root.traverse((o) => {
    if (o.name.includes(':')) o.name = o.name.replace(/:/g, '')
  })
}

function cloneAttr(attr: { itemSize: number; count: number; normalized: boolean; array: ArrayLike<number>; getComponent: (i: number, k: number) => number }) {
  const ArrayType = (attr.array as Float32Array).constructor as { new (n: number): Float32Array }
  const arr = new ArrayType(attr.count * attr.itemSize)
  for (let i = 0; i < attr.count; i++) {
    for (let k = 0; k < attr.itemSize; k++) arr[i * attr.itemSize + k] = attr.getComponent(i, k)
  }
  return new BufferAttribute(arr, attr.itemSize, attr.normalized)
}

/** SkeletonUtils.clone shares geometry. MakeHuman GLBs are interleaved; a shallow clone corrupts the source. */
export function uniqueSkinnedGeometry(root: Object3D) {
  root.traverse((o) => {
    const mesh = o as SkinnedMesh
    if (!mesh.isMesh || !mesh.geometry) return
    const src = mesh.geometry
    const g = new BufferGeometry()
    for (const name of Object.keys(src.attributes)) g.setAttribute(name, cloneAttr(src.attributes[name]))
    if (src.index) {
      const idx = src.index
      const ArrayType = (idx.array as Uint16Array).constructor as { new (a: ArrayLike<number>): Uint16Array }
      g.setIndex(new BufferAttribute(new ArrayType(idx.array), 1))
    }
    if (src.morphAttributes.position) {
      g.morphAttributes.position = src.morphAttributes.position.map((a) => cloneAttr(a))
      g.morphTargetsRelative = src.morphTargetsRelative
    }
    mesh.geometry = g
  })
}

export function sanitizeMixamoClip(clip: AnimationClip) {
  const c = clip.clone()
  c.tracks = c.tracks.filter((track) => {
    track.name = track.name.replace(/:/g, '')
    if (track.name.endsWith('.scale')) return false
    return true
  })
  return c
}

export function skinnedSkeleton(root: Object3D): Skeleton | null {
  let bones = 0
  let skeleton: Skeleton | null = null
  root.traverse((o) => {
    const mesh = o as SkinnedMesh
    if (!mesh.isSkinnedMesh || !mesh.skeleton) return
    if (mesh.skeleton.bones.length > bones) {
      bones = mesh.skeleton.bones.length
      skeleton = mesh.skeleton
    }
  })
  return skeleton
}

function namedNode(root: Object3D, name: string) {
  return (
    root.getObjectByName(`mixamorig${name}`) ??
    root.getObjectByName(`mixamorig:${name}`) ??
    root.getObjectByName(name) ??
    null
  )
}

function worldChildDir(from: Object3D, to: Object3D, out: Vector3) {
  const a = from.getWorldPosition(new Vector3())
  const b = to.getWorldPosition(new Vector3())
  return out.copy(b).sub(a).normalize()
}

function rotateBoneToAimChild(bone: Object3D, child: Object3D, worldTarget: Vector3) {
  bone.updateWorldMatrix(true, false)
  child.updateWorldMatrix(true, false)
  const current = worldChildDir(bone, child, new Vector3())
  const target = worldTarget.clone().normalize()
  if (current.dot(target) > 0.9995) return
  const q = new Quaternion().setFromUnitVectors(current, target)
  const worldQ = bone.getWorldQuaternion(new Quaternion())
  worldQ.premultiply(q)
  if (bone.parent) {
    const parentQ = bone.parent.getWorldQuaternion(new Quaternion())
    bone.quaternion.copy(parentQ.invert().multiply(worldQ))
  } else {
    bone.quaternion.copy(worldQ)
  }
  bone.updateMatrix()
  bone.updateWorldMatrix(true, true)
}

function templateChildDir(template: Object3D, a: string, c: string) {
  const bone = namedNode(template, a)
  const child = namedNode(template, c)
  if (!bone || !child) return null
  template.updateMatrixWorld(true)
  return worldChildDir(bone, child, new Vector3())
}

/**
 * MakeHuman's Mixamo bind is an A-pose stored as identity quats + hanging
 * child offsets. Mixamo FBX clips assume a T-pose whose bones still point
 * along local +Y, with rest quats swinging them into world T-pose.
 * Rotate the live pose so world limb axes match that T-pose.
 * Fingers stay MakeHuman length — Mixamo T-pose stretch turns them into claws.
 * Mesh length is shortened in `reshapeHands` (A-pose, tips only).
 */
export function poseMixamoTPose(root: Object3D, template: Object3D) {
  root.updateMatrixWorld(true)
  template.updateMatrixWorld(true)
  const pairs: [string, string][] = [
    ['Spine', 'Spine1'],
    ['Spine1', 'Spine2'],
    ['Spine2', 'Neck'],
    ['Neck', 'Head'],
    ['LeftArm', 'LeftForeArm'],
    ['LeftForeArm', 'LeftHand'],
    ['RightArm', 'RightForeArm'],
    ['RightForeArm', 'RightHand'],
    ['LeftUpLeg', 'LeftLeg'],
    ['LeftLeg', 'LeftFoot'],
    ['RightUpLeg', 'RightLeg'],
    ['RightLeg', 'RightFoot'],
  ]
  for (const [a, c] of pairs) {
    const dir = templateChildDir(template, a, c)
    const bone = namedNode(root, a)
    const child = namedNode(root, c)
    if (dir && bone && child) rotateBoneToAimChild(bone, child, dir)
  }
  root.updateMatrixWorld(true)
}

function bakeSkinnedPositions(mesh: SkinnedMesh) {
  mesh.updateMatrixWorld(true)
  mesh.skeleton.update()
  const geo = mesh.geometry
  const pos = geo.attributes.position.clone()
  const skinIndex = geo.attributes.skinIndex as BufferAttribute
  const skinWeight = geo.attributes.skinWeight as BufferAttribute
  const bindMatrix = mesh.bindMatrix
  const bindMatrixInverse = mesh.bindMatrixInverse
  const bones = mesh.skeleton.bones
  const inverses = mesh.skeleton.boneInverses
  const vertex = new Vector3()
  const skinned = new Vector3()
  const temp = new Vector3()
  const boneMat = new Matrix4()
  for (let i = 0; i < pos.count; i++) {
    vertex.fromBufferAttribute(pos, i)
    vertex.applyMatrix4(bindMatrix)
    skinned.set(0, 0, 0)
    for (let k = 0; k < 4; k++) {
      const weight = skinWeight.getComponent(i, k)
      if (!weight) continue
      const idx = skinIndex.getComponent(i, k)
      boneMat.multiplyMatrices(bones[idx].matrixWorld, inverses[idx])
      temp.copy(vertex).applyMatrix4(boneMat).multiplyScalar(weight)
      skinned.add(temp)
    }
    skinned.applyMatrix4(bindMatrixInverse)
    pos.setXYZ(i, skinned.x, skinned.y, skinned.z)
  }
  geo.setAttribute('position', pos)
  pos.needsUpdate = true
  geo.computeVertexNormals()
}

/**
 * Bake the current (T-pose) skin into the meshes, then replace the rest pose
 * with a Mixamo FBX template: local +Y bone axes and the template's rest quats.
 * After this, deevid/FBX2glTF Mixamo clips play as local copies — no retarget.
 */
export function rebindToMixamoTemplate(body: Object3D, template: Object3D) {
  poseMixamoTPose(body, template)
  body.updateMatrixWorld(true)
  template.updateMatrixWorld(true)

  const meshes: SkinnedMesh[] = []
  const bones: Object3D[] = []
  body.traverse((o) => {
    const mesh = o as SkinnedMesh
    if (mesh.isSkinnedMesh) meshes.push(mesh)
    if ((o as { isBone?: boolean }).isBone) bones.push(o)
  })
  for (const mesh of meshes) bakeSkinnedPositions(mesh)

  const worldP = new Map(bones.map((b) => [b, b.getWorldPosition(new Vector3())]))
  const mxBy = new Map<string, Object3D>()
  template.traverse((o) => {
    if (o.name.startsWith('mixamorig')) mxBy.set(normalizeBoneName(o.name), o)
  })

  const hips = bones.find((b) => /Hips$/.test(normalizeBoneName(b.name))) ?? bones[0]
  const walk = (bone: Object3D) => {
    const name = normalizeBoneName(bone.name)
    const mx = mxBy.get(name)
    if (mx) bone.quaternion.copy(mx.quaternion)
    else bone.quaternion.identity()
    bone.rotation.setFromQuaternion(bone.quaternion)
    bone.scale.set(1, 1, 1)
    const target = worldP.get(bone)
    if (target) {
      if (bone.parent) {
        bone.position.copy(target)
        bone.parent.worldToLocal(bone.position)
      } else {
        bone.position.copy(target)
      }
    }
    bone.updateMatrix()
    bone.updateWorldMatrix(false, false)
    for (const child of bone.children) {
      if ((child as { isBone?: boolean }).isBone) walk(child)
    }
  }
  if (hips) walk(hips)
  body.updateMatrixWorld(true)

  for (const mesh of meshes) {
    mesh.bindMatrix.copy(mesh.matrixWorld)
    mesh.bindMatrixInverse.copy(mesh.bindMatrix).invert()
    mesh.skeleton.calculateInverses()
    mesh.bind(mesh.skeleton, mesh.bindMatrix)
  }
}

export function captureWorldBind(root: Object3D): BindPose {
  root.updateMatrixWorld(true)
  const skel = skinnedSkeleton(root)
  const worldQ = new Map<string, Quaternion>()
  const worldP = new Map<string, Vector3>()
  if (!skel) return { worldQ, worldP }
  for (const bone of skel.bones) {
    const name = normalizeBoneName(bone.name)
    worldQ.set(name, bone.getWorldQuaternion(new Quaternion()))
    worldP.set(name, bone.getWorldPosition(new Vector3()))
  }
  return { worldQ, worldP }
}

/**
 * Copy X Bot's world-space motion onto Remy/Megan without destroying their rest pose.
 *
 * X Bot bones point along local +X with identity rest quats. Blender-exported Mixamo
 * characters point along local +Y with compensating rest rotations. Copying quaternions
 * directly puts them in T-pose with twisted limbs. Applying the *delta from bind* in
 * world space keeps their authored proportions and still plays the clip.
 */
/** 1 = full clip, 0 = rest pose. Head/neck stay mostly still so the figure does not bob. */
export const RETARGET_WEIGHT: Record<string, number> = {
  mixamorigHead: 0.18,
  mixamorigNeck: 0.28,
  mixamorigHeadTop_End: 0.1,
  mixamorigLeftEye: 0,
  mixamorigRightEye: 0,
  mixamorigSpine: 0.78,
  mixamorigSpine1: 0.86,
  mixamorigSpine2: 0.9,
}

const _damped = new Quaternion()
const _srcP = new Vector3()
const _deltaP = new Vector3()
const _desiredP = new Vector3()

export function retargetBindDelta(
  source: Object3D,
  target: Object3D,
  srcBind: BindPose,
  dstBind: BindPose,
  weights: Record<string, number> = RETARGET_WEIGHT,
) {
  const srcSkel = skinnedSkeleton(source)
  const dstSkel = skinnedSkeleton(target)
  if (!srcSkel || !dstSkel) return

  const srcBy = new Map(srcSkel.bones.map((b) => [normalizeBoneName(b.name), b]))
  source.updateMatrixWorld(true)
  target.updateMatrixWorld(true)

  for (const dst of dstSkel.bones) {
    const name = normalizeBoneName(dst.name)
    const src = srcBy.get(name)
    const srcBW = srcBind.worldQ.get(name)
    const dstBW = dstBind.worldQ.get(name)
    if (!src || !srcBW || !dstBW) continue

    src.getWorldQuaternion(_srcCur)
    _delta.copy(_srcCur).multiply(_srcBindInv.copy(srcBW).invert())
    _desired.copy(_delta).multiply(dstBW)
    const w = weights[name]
    if (w !== undefined && w < 0.999) {
      _damped.slerpQuaternions(dstBW, _desired, w)
      _desired.copy(_damped)
    }

    if (dst.parent) {
      dst.parent.getWorldQuaternion(_parent)
      dst.quaternion.copy(_parent).invert().multiply(_desired)
    } else {
      dst.quaternion.copy(_desired)
    }

    if (name.endsWith('Hips')) {
      const srcBP = srcBind.worldP.get(name)
      const dstBP = dstBind.worldP.get(name)
      if (srcBP && dstBP) {
        src.getWorldPosition(_srcP)
        _deltaP.copy(_srcP).sub(srcBP)
        const hipScale = dstBP.y / Math.max(0.01, srcBP.y)
        // Vertical hip motion must be fully scaled or bent-knee walk clips float.
        // Drop forward root motion (Z) so the mesh stays on the gameplay body.
        _desiredP.copy(dstBP)
        _desiredP.x += _deltaP.x * hipScale * 0.55
        _desiredP.y += _deltaP.y * hipScale
        if (dst.parent) dst.parent.worldToLocal(_desiredP)
        dst.position.copy(_desiredP)
      }
    }

    dst.updateMatrix()
    if (dst.parent) {
      dst.matrixWorld.multiplyMatrices(dst.parent.matrixWorld, dst.matrix)
    } else {
      dst.matrixWorld.copy(dst.matrix)
    }
  }
}

function isArmChain(name: string) {
  return /Shoulder|Arm|Hand|ForeArm|Thumb|Index|Middle|Ring|Pinky/i.test(name)
}

/**
 * Copy local rotations for matching Mixamo names. Skip the arm chain: this
 * MakeHuman bind is an A-pose (forearm already down) while X Bot is T-pose,
 * so clip arm quats twist the palms up. Legs/spine share a -Y/+Y rest.
 */
export function retargetLocalCopy(
  source: Object3D,
  target: Object3D,
  srcBind: BindPose,
  dstBind: BindPose,
) {
  const srcSkel = skinnedSkeleton(source)
  const dstSkel = skinnedSkeleton(target)
  if (!srcSkel || !dstSkel) return
  const srcBy = new Map(srcSkel.bones.map((b) => [normalizeBoneName(b.name), b]))
  source.updateMatrixWorld(true)
  target.updateMatrixWorld(true)
  for (const dst of dstSkel.bones) {
    const name = normalizeBoneName(dst.name)
    const src = srcBy.get(name)
    if (!src) continue
    if (isArmChain(name)) continue
    dst.quaternion.copy(src.quaternion)
    if (name.endsWith('Hips')) {
      const srcBP = srcBind.worldP.get(name)
      const dstBP = dstBind.worldP.get(name)
      if (srcBP && dstBP) {
        src.getWorldPosition(_srcP)
        _deltaP.copy(_srcP).sub(srcBP)
        const hipScale = dstBP.y / Math.max(0.01, srcBP.y)
        _desiredP.copy(dstBP)
        _desiredP.x += _deltaP.x * hipScale * 0.55
        _desiredP.y += _deltaP.y * hipScale
        if (dst.parent) dst.parent.worldToLocal(_desiredP)
        dst.position.copy(_desiredP)
      }
    }
    dst.updateMatrix()
    if (dst.parent) dst.matrixWorld.multiplyMatrices(dst.parent.matrixWorld, dst.matrix)
    else dst.matrixWorld.copy(dst.matrix)
  }
}

function mixamoBone(root: Object3D, name: string) {
  return root.getObjectByName(`mixamorig${name}`)
}

function setQuat(root: Object3D, name: string, x: number, y: number, z: number, w: number) {
  const bone = mixamoBone(root, name)
  if (!bone) return
  bone.quaternion.set(x, y, z, w)
  bone.rotation.setFromQuaternion(bone.quaternion)
}

/**
 * After a Mixamo crouch clip: keep the squat. Right arm is Mixamo's torch hold
 * (one-handed, elbow bent) lifted into a wand point. Left hangs for balance.
 */
export function poseWandGuard(root: Object3D) {
  setQuat(root, 'RightArm', 0.364, -0.15, -0.486, 0.78)
  setQuat(root, 'RightForeArm', -0.045, 0.055, -0.808, 0.584)
  setQuat(root, 'RightHand', -0.196, 0.328, 0.312, 0.87)
  setQuat(root, 'LeftArm', 0.55, 0.03, 0.208, 0.808)
  setQuat(root, 'LeftForeArm', 0.069, 0.081, 0.106, 0.989)
  setQuat(root, 'LeftHand', -0.144, -0.004, 0.014, 0.99)
}

/**
 * Mixamo Crouch_Idle is ~50° of Spine +X flexion (a collapsed C). Local +X
 * is chin-to-chest, so we subtract pitch to open the chest and restore neck
 * length. Legs stay Mixamo’s squat.
 */
export function poseOpenCrouch(root: Object3D) {
  addLocalPitch(root, 'Spine', -0.58)
  addLocalPitch(root, 'Spine1', -0.12)
  addLocalPitch(root, 'Spine2', -0.22)
  addLocalPitch(root, 'Neck', 0.28)
  addLocalPitch(root, 'Head', 0.32)
}

/** Upright walk: wand in the right hand at the hip, left arm still free to swing. */
export function poseWandCarry(root: Object3D) {
  setQuat(root, 'RightArm', 0.545, 0.161, -0.121, 0.814)
  setQuat(root, 'RightForeArm', 0, 0, -0.199, 0.98)
}

function addLocalPitch(root: Object3D, name: string, radians: number) {
  addLocalAxis(root, name, new Vector3(1, 0, 0), radians)
}

function addLocalAxis(root: Object3D, name: string, axis: Vector3, radians: number) {
  const bone = mixamoBone(root, name)
  if (!bone) return
  bone.quaternion.multiply(new Quaternion().setFromAxisAngle(axis, radians))
  bone.rotation.setFromQuaternion(bone.quaternion)
}

/**
 * Cast from the open crouch. `sweep` is left-to-right; `thrust` opens both
 * arms and drives the wand straight out. t is 0..1 over the flourish.
 */
export function poseCrouchCast(root: Object3D, kind: 'sweep' | 'thrust', t: number) {
  poseWandGuard(root)
  const wind = Math.min(1, t / 0.3)
  const strike = t < 0.3 ? 0 : Math.min(1, (t - 0.3) / 0.5)
  const recover = t < 0.8 ? 0 : (t - 0.8) / 0.2
  if (kind === 'sweep') {
    const yaw = -0.7 * wind + 1.45 * strike - 0.35 * recover
    addLocalAxis(root, 'RightArm', new Vector3(0, 1, 0), yaw)
    addLocalAxis(root, 'RightForeArm', new Vector3(0, 0, 1), -0.28 * strike)
    addLocalAxis(root, 'Spine2', new Vector3(0, 1, 0), yaw * 0.22)
    addLocalAxis(root, 'LeftArm', new Vector3(0, 1, 0), -0.18 * strike)
    return
  }
  const open = Math.sin(Math.min(1, Math.max(0, t)) * Math.PI)
  addLocalAxis(root, 'RightArm', new Vector3(1, 0, 0), -0.5 * open)
  addLocalAxis(root, 'RightForeArm', new Vector3(0, 0, 1), 0.35 * open)
  addLocalAxis(root, 'LeftArm', new Vector3(1, 0, 0), -0.38 * open)
  addLocalAxis(root, 'LeftForeArm', new Vector3(0, 0, 1), 0.2 * open)
  addLocalAxis(root, 'Spine2', new Vector3(1, 0, 0), -0.1 * open)
}

/** Open the chest slightly without throwing the head back. */
export function poseUnhunch(root: Object3D) {
  addLocalPitch(root, 'Spine', 0.012)
  addLocalPitch(root, 'Spine1', 0.008)
}

function setEuler(root: Object3D, name: string, x: number, y: number, z: number) {
  const bone = mixamoBone(root, name)
  if (bone) bone.rotation.set(x, y, z)
}

/** Arms close to the ribs. This body's bind is already an A-pose. */
export function poseHangArms(root: Object3D, inward = 0.84) {
  setEuler(root, 'LeftShoulder', 0.02, 0, 0.02)
  setEuler(root, 'RightShoulder', 0.02, 0, -0.02)
  setEuler(root, 'LeftArm', 0.06, 0.05, -inward)
  setEuler(root, 'RightArm', 0.06, -0.05, inward)
  setEuler(root, 'LeftForeArm', 0.14, -0.06, 0.04)
  setEuler(root, 'RightForeArm', 0.14, 0.06, -0.04)
  setEuler(root, 'LeftHand', 0.04, 0.02, -0.03)
  setEuler(root, 'RightHand', 0.04, -0.02, 0.03)
}

/** Standing: feet under the hips, arms at the sides. Ignores Mixamo idle spread. */
export function poseIdleNarrow(root: Object3D) {
  setEuler(root, 'Spine', 0.02, 0, 0)
  setEuler(root, 'Spine1', 0.01, 0, 0)
  setEuler(root, 'LeftUpLeg', -0.04, 0.018, 0.02)
  setEuler(root, 'RightUpLeg', -0.04, -0.018, -0.02)
  setEuler(root, 'LeftLeg', 0.1, 0, 0)
  setEuler(root, 'RightLeg', 0.1, 0, 0)
  setEuler(root, 'LeftFoot', 0.02, 0, 0)
  setEuler(root, 'RightFoot', 0.02, 0, 0)
  poseHangArms(root, 0.86)
}

export function poseNaturalStand(root: Object3D) {
  poseIdleNarrow(root)
  root.updateMatrixWorld(true)
}

/** Shrink Mixamo's wide hip/thigh spread after a clip copy. */
export function tightenStance(root: Object3D, scale: number) {
  for (const name of ['LeftUpLeg', 'RightUpLeg']) {
    const bone = mixamoBone(root, name)
    if (!bone) continue
    bone.rotation.y *= scale
    bone.rotation.z *= scale
  }
}

/** Opposite-arm swing driven by the walk/run clip's left thigh. */
export function poseWalkArms(target: Object3D, source: Object3D, swing = 1, inward = 0.72) {
  const srcLeg = mixamoBone(source, 'LeftUpLeg')
  const phase = (srcLeg?.rotation.x ?? 0) * swing
  setEuler(target, 'LeftShoulder', 0.02, 0, 0.02)
  setEuler(target, 'RightShoulder', 0.02, 0, -0.02)
  setEuler(target, 'LeftArm', 0.05 + phase * 0.9, 0.04, -inward)
  setEuler(target, 'RightArm', 0.05 - phase * 0.9, -0.04, inward)
  setEuler(target, 'LeftForeArm', 0.12 + Math.max(0, -phase) * 0.28, -0.06, 0.03)
  setEuler(target, 'RightForeArm', 0.12 + Math.max(0, phase) * 0.28, 0.06, -0.03)
  setEuler(target, 'LeftHand', 0.04, 0.02, -0.03)
  setEuler(target, 'RightHand', 0.04, -0.02, 0.03)
}

/** Held squat. Caller should drop the holder so the feet stay on the floor. */
export function poseCrouch(root: Object3D) {
  setEuler(root, 'Spine', 0.4, 0, 0)
  setEuler(root, 'Spine1', 0.22, 0, 0)
  setEuler(root, 'Spine2', 0.1, 0, 0)
  setEuler(root, 'LeftUpLeg', -1.18, 0.025, 0.03)
  setEuler(root, 'RightUpLeg', -1.18, -0.025, -0.03)
  setEuler(root, 'LeftLeg', 1.48, 0, 0)
  setEuler(root, 'RightLeg', 1.48, 0, 0)
  setEuler(root, 'LeftFoot', 0.32, 0, 0)
  setEuler(root, 'RightFoot', 0.32, 0, 0)
  poseHangArms(root, 0.52)
  setEuler(root, 'LeftArm', 0.38, 0.1, -0.52)
  setEuler(root, 'RightArm', 0.38, -0.1, 0.52)
}

/** Looping jump. Returns extra holder Y so the figure leaves the floor. */
export function poseJump(root: Object3D, time: number) {
  const t = (time % 0.92) / 0.92
  let up = 0
  let tuck = 0
  if (t < 0.18) tuck = t / 0.18
  else if (t < 0.36) {
    tuck = 1 - (t - 0.18) / 0.18
    up = (t - 0.18) / 0.18
  } else if (t < 0.72) {
    up = 1 - ((t - 0.36) / 0.36) * 0.12
    tuck = 0.12
  } else {
    const k = (t - 0.72) / 0.28
    up = 0.88 * (1 - k)
    tuck = k * 0.4
  }
  setEuler(root, 'Spine', 0.16 * tuck - 0.1 * up, 0, 0)
  setEuler(root, 'Spine1', 0.08 * tuck, 0, 0)
  setEuler(root, 'LeftUpLeg', -0.12 - 0.85 * tuck - 0.32 * up, 0.03, 0.03)
  setEuler(root, 'RightUpLeg', -0.12 - 0.85 * tuck - 0.3 * up, -0.03, -0.03)
  setEuler(root, 'LeftLeg', 0.18 + 1.05 * tuck + 0.38 * up, 0, 0)
  setEuler(root, 'RightLeg', 0.18 + 1.05 * tuck + 0.36 * up, 0, 0)
  setEuler(root, 'LeftFoot', 0.1 * tuck, 0, 0)
  setEuler(root, 'RightFoot', 0.1 * tuck, 0, 0)
  poseHangArms(root, 0.62)
  setEuler(root, 'LeftArm', -0.58 * up + 0.22 * tuck, 0.08, -0.55)
  setEuler(root, 'RightArm', -0.58 * up + 0.22 * tuck, -0.08, 0.55)
  return 0.72 * Math.max(0, up)
}

/** Looping tucked barrel roll. Returns extra holder Y. */
export function poseRoll(root: Object3D, time: number) {
  const t = (time % 1.12) / 1.12
  poseCrouch(root)
  setEuler(root, 'LeftUpLeg', -1.38, 0.04, 0.08)
  setEuler(root, 'RightUpLeg', -1.38, -0.04, -0.08)
  setEuler(root, 'LeftLeg', 1.62, 0, 0)
  setEuler(root, 'RightLeg', 1.62, 0, 0)
  setEuler(root, 'Spine', 0.55, 0, 0)
  const hips = mixamoBone(root, 'Hips')
  if (hips) hips.rotation.x = t * Math.PI * 2
  return 0.1 + 0.2 * Math.sin(t * Math.PI)
}

export function measureStandingHeight(root: Object3D) {
  root.updateMatrixWorld(true)
  _box.setFromObject(root)
  _box.getSize(_size)
  return { height: _size.y, minY: _box.min.y, maxY: _box.max.y }
}

export function fitHeightScale(height: number, target: number) {
  if (height < 0.25) return 1
  return Math.min(1.2, Math.max(0.42, target / height))
}

const SHOES = /(shoes?|sneakers?)/i
const HOODIE = /^(tops|hoodie|jacket)$/i
const SHIRT = /(shirt|tops)/i
const TROUSERS = /(bottom|pants|trouser)/i
const KEEP = /(body|hair|eye|lash|skin|head)/i

export function isShoeMesh(meshName: string, materialName = '') {
  return SHOES.test(`${meshName} ${materialName}`)
}

export function isHoodieMesh(meshName: string) {
  return HOODIE.test(meshName.trim())
}

export function isShirtMesh(meshName: string) {
  if (isHoodieMesh(meshName) || isShoeMesh(meshName)) return false
  return SHIRT.test(meshName)
}

export function isTrouserMesh(meshName: string) {
  return TROUSERS.test(meshName)
}

export function isBodyKeep(meshName: string, materialName = '') {
  const blob = `${meshName} ${materialName}`
  return KEEP.test(blob) && !SHOES.test(blob) && !SHIRT.test(blob) && !TROUSERS.test(blob)
}

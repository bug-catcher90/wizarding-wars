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

const _fwd = new Vector3()
const _right = new Vector3()
const _aim = new Vector3()
const _up = new Vector3(0, 1, 0)
const _palm = new Vector3()
const _along = new Vector3()
const _cur = new Vector3()
const _tgt = new Vector3()
const _twistQ = new Quaternion()
const _worldQ = new Quaternion()

/** Facing from the figure root so a crouch hip tilt does not aim the wand at the floor. */
function characterAxes(root: Object3D) {
  root.updateWorldMatrix(true, false)
  _fwd.set(0, 0, 1).transformDirection(root.matrixWorld)
  _fwd.y = 0
  if (_fwd.lengthSq() < 1e-6) _fwd.set(0, 0, 1)
  else _fwd.normalize()
  _right.crossVectors(_up, _fwd)
  if (_right.lengthSq() < 1e-6) _right.set(1, 0, 0)
  else _right.normalize()
}

function localToWorldDir(x: number, y: number, z: number, out: Vector3) {
  return out.copy(_right).multiplyScalar(x).addScaledVector(_up, y).addScaledVector(_fwd, z).normalize()
}

/** Roll the bone so a local axis lines up with a world direction, keeping the aim. */
function twistBone(bone: Object3D, localAxis: Vector3, worldTarget: Vector3) {
  bone.updateWorldMatrix(true, false)
  _along.set(0, 1, 0).transformDirection(bone.matrixWorld).normalize()
  _cur.copy(localAxis).transformDirection(bone.matrixWorld)
  _cur.addScaledVector(_along, -_cur.dot(_along))
  _tgt.copy(worldTarget).addScaledVector(_along, -worldTarget.dot(_along))
  if (_cur.lengthSq() < 1e-6 || _tgt.lengthSq() < 1e-6) return
  _cur.normalize()
  _tgt.normalize()
  _twistQ.setFromUnitVectors(_cur, _tgt)
  _worldQ.copy(bone.getWorldQuaternion(new Quaternion())).premultiply(_twistQ)
  if (bone.parent) {
    bone.quaternion.copy(bone.parent.getWorldQuaternion(new Quaternion()).invert().multiply(_worldQ))
  } else {
    bone.quaternion.copy(_worldQ)
  }
  bone.updateMatrix()
  bone.updateWorldMatrix(true, true)
}

export type WandAim = {
  /** Radians, + sweeps the wand toward the figure's left. */
  yaw?: number
  /** Extra lift of the wand tip. */
  lift?: number
  /** Reach the left arm forward too (thrust / two-hand). */
  twoHand?: boolean
}

/**
 * Point the wand at a world-space aim, on top of whatever clip just ran.
 * Legs, spine, neck, head stay on the clip — same overlay a studio uses for
 * a weapon. Elbow stays bent so it is not a straight rod.
 */
export function poseWandGuard(root: Object3D, aim: WandAim = {}) {
  const yaw = aim.yaw ?? 0
  const lift = aim.lift ?? 0
  characterAxes(root)
  const sy = Math.sin(yaw)
  const cy = Math.cos(yaw)

  const arm = mixamoBone(root, 'RightArm')
  const fore = mixamoBone(root, 'RightForeArm')
  const hand = mixamoBone(root, 'RightHand')
  const index = mixamoBone(root, 'RightHandIndex1')
  const extend = aim.twoHand ? 1 : 0
  if (arm && fore) {
    localToWorldDir(0.34 + sy * 0.2 - extend * 0.08, -0.5 + extend * 0.12, 0.42 * cy + 0.28 + extend * 0.22, _aim)
    rotateBoneToAimChild(arm, fore, _aim)
  }
  if (fore && hand) {
    localToWorldDir(0.06 + sy * 0.85, 0.22 + lift - extend * 0.12, 0.82 * cy + extend * 0.12, _aim)
    rotateBoneToAimChild(fore, hand, _aim)
  }
  if (hand && index) {
    localToWorldDir(sy * 0.92, 0.06 + lift * 0.3, 0.92 * cy, _aim)
    rotateBoneToAimChild(hand, index, _aim)
  }
  if (hand) {
    localToWorldDir(-0.55, -0.2, 0.15, _palm)
    twistBone(hand, new Vector3(0, 0, 1), _palm)
  }

  const lArm = mixamoBone(root, 'LeftArm')
  const lFore = mixamoBone(root, 'LeftForeArm')
  const lHand = mixamoBone(root, 'LeftHand')
  const lIndex = mixamoBone(root, 'LeftHandIndex1')
  if (lArm && lFore) {
    if (aim.twoHand) localToWorldDir(-0.28, -0.42, 0.78, _aim)
    else localToWorldDir(-0.28, -0.84, 0.24, _aim)
    rotateBoneToAimChild(lArm, lFore, _aim)
  }
  if (aim.twoHand && lFore && lHand) {
    localToWorldDir(-0.06, 0.1, 0.94, _aim)
    rotateBoneToAimChild(lFore, lHand, _aim)
    if (lIndex) rotateBoneToAimChild(lHand, lIndex, _aim)
    localToWorldDir(0.55, -0.2, 0.15, _palm)
    twistBone(lHand, new Vector3(0, 0, 1), _palm)
  }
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

function pulse(t: number) {
  const u = Math.min(1, Math.max(0, t))
  return Math.sin(u * Math.PI)
}

/**
 * Wand casts on the standing idle. The clip keeps the legs/spine/neck; the
 * wand arm aims at a target that travels. Same overlay as in-game combat.
 */
export function poseStandCast(root: Object3D, kind: 'ltr' | 'rtl' | 'thrust', t: number) {
  const p = pulse(t)
  if (kind === 'thrust') {
    poseWandGuard(root, { lift: 0.04 * p, twoHand: true })
    addLocalPitch(root, 'Spine2', -0.06 * p)
    return
  }
  const dir = kind === 'ltr' ? 1 : -1
  const yaw = (-0.85 + 1.7 * t) * dir
  poseWandGuard(root, { yaw, lift: 0.06 * p })
  addLocalAxis(root, 'Spine2', new Vector3(0, 1, 0), yaw * 0.2)
}

/**
 * Cast from the open crouch. Same kneel, same neck; only the wand aim moves.
 */
export function poseCrouchCast(root: Object3D, kind: 'sweep' | 'thrust', t: number) {
  const p = pulse(t)
  if (kind === 'sweep') {
    const yaw = -0.8 + 1.6 * t
    poseWandGuard(root, { yaw, lift: 0.04 * p })
    addLocalAxis(root, 'Spine2', new Vector3(0, 1, 0), yaw * 0.16)
    return
  }
  poseWandGuard(root, { lift: 0.06 * p, twoHand: true })
}

/**
 * Walk while staying in our open crouch. Mixamo crouch is a kneel (rear
 * knee down). Step that rear knee forward and rock the hips — do not hike
 * the already-high front thigh or touch Neck/Head.
 */
export function poseCrouchWalk(root: Object3D, time: number) {
  poseOpenCrouch(root)
  poseWandGuard(root)
  const w = time * 5.2
  const a = Math.sin(w)
  addLocalAxis(root, 'Hips', new Vector3(0, 1, 0), a * 0.1)
  addLocalAxis(root, 'Hips', new Vector3(0, 0, 1), a * 0.06)
  addLocalPitch(root, 'RightUpLeg', a * 0.38)
  addLocalPitch(root, 'RightLeg', Math.max(0, a) * 0.42)
  addLocalPitch(root, 'RightFoot', -a * 0.14)
  addLocalPitch(root, 'LeftUpLeg', -a * 0.16)
  addLocalPitch(root, 'LeftLeg', Math.max(0, -a) * 0.22)
  addLocalPitch(root, 'LeftFoot', a * 0.08)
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

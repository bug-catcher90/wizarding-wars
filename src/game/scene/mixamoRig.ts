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

function addEuler(root: Object3D, name: string, x: number, y: number, z: number) {
  const bone = mixamoBone(root, name)
  if (!bone) return
  bone.rotation.x += x
  bone.rotation.y += y
  bone.rotation.z += z
}

const _ikP0 = new Vector3()
const _ikP1 = new Vector3()
const _ikP2 = new Vector3()
const _ikTarget = new Vector3()
const _ikPole = new Vector3()
const _ikTo = new Vector3()
const _ikN = new Vector3()
const _ikBend = new Vector3()
const _ikMid = new Vector3()
const _ikEnd = new Vector3()
const _ikLeft = new Vector3()
const _ikUp = new Vector3()
const _ikFwd = new Vector3()
const _ikChest = new Vector3()
const _ikWand = new Vector3()
const _ikCur = new Vector3()
const _ikQ = new Quaternion()
const _ikWorldQ = new Quaternion()
const _ikParentQ = new Quaternion()
const _ikPoleDir = new Vector3()
const _ikAim = new Vector3()

function aimLocalY(bone: Object3D, worldDir: Vector3) {
  bone.updateWorldMatrix(true, false)
  _ikCur.set(0, 1, 0).transformDirection(bone.matrixWorld).normalize()
  _ikAim.copy(worldDir).normalize()
  if (_ikCur.dot(_ikAim) > 0.9995) return
  _ikQ.setFromUnitVectors(_ikCur, _ikAim)
  bone.getWorldQuaternion(_ikWorldQ).premultiply(_ikQ)
  if (bone.parent) {
    bone.parent.getWorldQuaternion(_ikParentQ)
    bone.quaternion.copy(_ikParentQ.invert().multiply(_ikWorldQ))
  } else {
    bone.quaternion.copy(_ikWorldQ)
  }
  bone.rotation.setFromQuaternion(bone.quaternion)
  bone.updateMatrix()
  bone.updateWorldMatrix(true, true)
}

/** After +Y points along the wand, roll so `localAxis` matches worldTarget (thumb up). */
function rollLocalAxisToward(bone: Object3D, localAxis: Vector3, worldTarget: Vector3) {
  bone.updateWorldMatrix(true, false)
  _ikCur.set(0, 1, 0).transformDirection(bone.matrixWorld).normalize()
  _ikAim.copy(localAxis).transformDirection(bone.matrixWorld)
  _ikAim.addScaledVector(_ikCur, -_ikAim.dot(_ikCur))
  _ikWand.copy(worldTarget).addScaledVector(_ikCur, -worldTarget.dot(_ikCur))
  if (_ikAim.lengthSq() < 1e-6 || _ikWand.lengthSq() < 1e-6) return
  _ikAim.normalize()
  _ikWand.normalize()
  let angle = Math.acos(Math.min(1, Math.max(-1, _ikAim.dot(_ikWand))))
  _ikN.crossVectors(_ikAim, _ikWand)
  if (_ikN.dot(_ikCur) < 0) angle = -angle
  bone.quaternion.multiply(_ikQ.setFromAxisAngle(_ikPoleDir.set(0, 1, 0), angle))
  bone.rotation.setFromQuaternion(bone.quaternion)
  bone.updateMatrix()
  bone.updateWorldMatrix(true, true)
}

/**
 * Facing comes from the holder (looking-glass yaw), not Mixamo Spine2.
 * Crouch_Idle twists the torso; using that as forward aimed the wand
 * off-camera and showed the palm.
 */
function characterBasis(root: Object3D) {
  const space = root.parent ?? root
  space.updateWorldMatrix(true, false)
  const e = space.matrixWorld.elements
  _ikFwd.set(e[8], 0, e[10])
  if (_ikFwd.lengthSq() < 0.04) _ikFwd.set(0, 0, 1)
  else _ikFwd.normalize()
  _ikUp.set(0, 1, 0)
  _ikLeft.crossVectors(_ikUp, _ikFwd).normalize()
  _ikFwd.crossVectors(_ikLeft, _ikUp).normalize()
  return { left: _ikLeft, up: _ikUp, fwd: _ikFwd }
}

/**
 * Wand grip after fingers (+Y) follow the blade: Mixamo's palm is local +Z.
 * Palm faces down and a little to the character's right so a camera on the
 * left sees the back of the hand. −X-toward-up was a karate chop (thumb
 * down). Rolling the palm toward `left` faced the side camera. +X-toward-up
 * is the waiter tray — do not restore it.
 */
function gripWandPalm(wrist: Object3D, up: Vector3, left: Vector3, fwd: Vector3) {
  wrist.updateWorldMatrix(true, false)
  _ikCur.set(0, 1, 0).transformDirection(wrist.matrixWorld).normalize()
  // Palm to the character's right (back of the hand toward a camera on the left).
  _ikTo.copy(left).negate().addScaledVector(fwd, -0.25)
  // Horizontal wand: also fold the palm toward the floor. A vertical wand
  // cannot use world-down (it is along the blade and shows the palm).
  if (Math.abs(_ikCur.dot(up)) < 0.62) _ikTo.addScaledVector(up, -0.95)
  rollLocalAxisToward(wrist, _ikPoleDir.set(0, 0, 1), _ikTo)
}

/** Re-aim the wand and lock the palm. Call after any forearm overlay. */
function finishWand(root: Object3D, aimY: number, aimX = 0) {
  const basis = characterBasis(root)
  const wrist = mixamoBone(root, 'RightHand')
  if (!wrist) return
  _ikWand.copy(basis.fwd)
    .addScaledVector(basis.up, 0.18 + aimY)
    .addScaledVector(basis.left, -0.1 + aimX)
  aimLocalY(wrist, _ikWand)
  gripWandPalm(wrist, basis.up, basis.left, basis.fwd)
}

function twoBoneIK(upper: Object3D, mid: Object3D, end: Object3D, target: Vector3, pole: Vector3) {
  upper.updateWorldMatrix(true, true)
  const p0 = upper.getWorldPosition(_ikP0)
  const p1 = mid.getWorldPosition(_ikP1)
  const p2 = end.getWorldPosition(_ikP2)
  const len1 = p0.distanceTo(p1)
  const len2 = p1.distanceTo(p2)
  if (len1 < 0.01 || len2 < 0.01) return

  _ikTo.copy(target).sub(p0)
  let dist = _ikTo.length()
  dist = Math.min(len1 + len2 - 0.004, Math.max(Math.abs(len1 - len2) + 0.004, dist))
  _ikTo.normalize()

  _ikN.crossVectors(_ikTo, _ikPoleDir.copy(pole).sub(p0))
  if (_ikN.lengthSq() < 1e-8) _ikN.set(0, 1, 0).cross(_ikTo)
  _ikN.normalize()
  _ikBend.crossVectors(_ikN, _ikTo).normalize()

  const cosA = (len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist)
  const a = Math.acos(Math.min(1, Math.max(-1, cosA)))
  _ikMid.copy(p0).addScaledVector(_ikTo, Math.cos(a) * len1).addScaledVector(_ikBend, Math.sin(a) * len1)
  _ikEnd.copy(p0).addScaledVector(_ikTo, dist)

  rotateBoneToAimChild(upper, mid, _ikAim.copy(_ikMid).sub(p0))
  mid.updateWorldMatrix(true, true)
  rotateBoneToAimChild(mid, end, _ikAim.copy(_ikEnd).sub(mid.getWorldPosition(_ikP1)))
}

/**
 * Neutral_Idle left chain on this Mixamo rebind. A-pose setEuler values
 * (LeftArm z=-0.82) replace the shoulder rest and send the arm overhead.
 */
function hangLeftArm(root: Object3D) {
  setQuat(root, 'LeftShoulder', -0.487, -0.564, 0.571, -0.344)
  setQuat(root, 'LeftArm', 0.579, 0.166, 0.068, 0.795)
  setQuat(root, 'LeftForeArm', 0, 0, 0.176, 0.984)
  setQuat(root, 'LeftHand', 0.048, -0.039, 0.037, 0.997)
}

export type WandHandOffset = {
  x?: number
  y?: number
  z?: number
  /** Extra wand pitch: + aims up, − aims down. */
  aimY?: number
}

/**
 * Hogwarts Legacy combat ready: wand at the navel, elbow on the ribs, left
 * hanging. Two-bone IK on the right arm — never A-pose eulers, never a far
 * aim that turns the arm into a waiter.
 *
 * Offset is metres in character space (x = left, y = up, z = forward).
 */
export function poseWandGuard(root: Object3D, hand: WandHandOffset = {}) {
  hangLeftArm(root)
  const basis = characterBasis(root)
  const spine2 = mixamoBone(root, 'Spine2')
  const arm = mixamoBone(root, 'RightArm')
  const fore = mixamoBone(root, 'RightForeArm')
  const wrist = mixamoBone(root, 'RightHand')
  if (!basis || !spine2 || !arm || !fore || !wrist) return

  const hx = hand.x ?? 0
  const hy = hand.y ?? 0
  const hz = hand.z ?? 0
  const aimY = hand.aimY ?? 0

  spine2.getWorldPosition(_ikChest)
  _ikTarget.copy(_ikChest)
    .addScaledVector(basis.left, -0.08 + hx)
    .addScaledVector(basis.up, -0.12 + hy)
    .addScaledVector(basis.fwd, 0.22 + hz)
  _ikPole.copy(_ikChest)
    .addScaledVector(basis.left, -0.2)
    .addScaledVector(basis.up, -0.12 + hy * 0.8)
    .addScaledVector(basis.fwd, 0.12)
  twoBoneIK(arm, fore, wrist, _ikTarget, _ikPole)

  finishWand(root, aimY)
}

const AXIS_X = new Vector3(1, 0, 0)
const AXIS_Y = new Vector3(0, 1, 0)
const AXIS_Z = new Vector3(0, 0, 1)

function clamp01(t: number) {
  return Math.min(1, Math.max(0, t))
}

/** HL basic-cast envelope: snap out in ~16%, slight overshoot, whip back. */
function whip(t: number) {
  const u = clamp01(t)
  if (u < 0.16) return (u / 0.16) ** 0.38
  if (u < 0.26) return 1 + 0.12 * (1 - (u - 0.16) / 0.1)
  return Math.max(0, 1 - (u - 0.26) / 0.74) ** 1.85
}

/**
 * Descendo: tiny up-windup (negative), then crack down past ready (positive),
 * recover. Not a held overhead pose.
 */
function crack(t: number) {
  const u = clamp01(t)
  if (u < 0.1) return -(u / 0.1) * 0.35
  if (u < 0.26) return -0.35 + 1.45 * ((u - 0.1) / 0.16) ** 0.32
  return Math.max(0, 1 - ((u - 0.26) / 0.74) ** 1.15)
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
  addLocalAxis(root, name, AXIS_X, radians)
}

function addLocalAxis(root: Object3D, name: string, axis: Vector3, radians: number) {
  const bone = mixamoBone(root, name)
  if (!bone) return
  bone.quaternion.multiply(new Quaternion().setFromAxisAngle(axis, radians))
  bone.rotation.setFromQuaternion(bone.quaternion)
}

export type StandCastKind = 'ltr' | 'rtl' | 'point' | 'lift' | 'slam'

function poseCast(root: Object3D, kind: StandCastKind, t: number, scale: number) {
  if (kind === 'point') {
    const p = whip(t)
    poseWandGuard(root, { x: -0.02 * p * scale, y: 0.02 * p * scale, z: 0.2 * p * scale, aimY: -0.08 * p })
    addLocalAxis(root, 'RightForeArm', AXIS_Z, 0.28 * p)
    finishWand(root, -0.1 * p)
    addLocalPitch(root, 'Spine2', -0.07 * p)
    return
  }
  if (kind === 'lift') {
    const p = whip(t)
    poseWandGuard(root, { x: -0.03 * p * scale, y: 0.06 * p * scale, z: 0.03 * p * scale, aimY: 0.45 * p })
    addLocalAxis(root, 'RightForeArm', AXIS_X, -0.18 * p)
    finishWand(root, 0.55 * p)
    addLocalPitch(root, 'Spine2', -0.08 * p)
    return
  }
  if (kind === 'slam') {
    const d = crack(t)
    const up = Math.max(0, -d)
    const down = Math.max(0, d)
    poseWandGuard(root, {
      x: -0.02 * scale,
      y: (0.04 + 0.1 * up - 0.16 * down) * scale,
      z: 0.04 * scale,
      aimY: 0.28 * up - 0.9 * down,
    })
    addLocalAxis(root, 'RightForeArm', AXIS_X, 0.18 * down - 0.12 * up)
    finishWand(root, 0.3 * up - 0.95 * down)
    addLocalPitch(root, 'Spine2', 0.1 * down)
    return
  }
  const p = whip(t)
  const a = Math.max(0, Math.min(1, p))
  const arc = a * (1 - a) * 4
  const dir = kind === 'ltr' ? -1 : 1
  const across = dir * 0.16 * p * scale
  poseWandGuard(root, { x: across, y: 0.03 * arc * scale, z: 0.03 + 0.04 * arc * scale, aimY: 0.04 })
  addLocalAxis(root, 'RightForeArm', AXIS_Y, dir * 0.2 * p)
  finishWand(root, 0.05, dir * 0.28 * p)
  addLocalAxis(root, 'Spine2', AXIS_Y, across * 0.7)
}

/**
 * Hogwarts Legacy-style casts on the standing idle.
 * Spell 1 Diffindo L→R, Spell 2 Accio R→L, Spell 3 snap-point,
 * Spell 4 Levioso lift, Spell 5 Descendo slam. Neck/Head stay on the clip.
 */
export function poseStandCast(root: Object3D, kind: StandCastKind, t: number) {
  poseCast(root, kind, t, 1)
}

/** Same five flicks from the open crouch. Slightly smaller so the wand clears the face. */
export function poseCrouchCast(root: Object3D, kind: StandCastKind, t: number) {
  poseCast(root, kind, t, 0.82)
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

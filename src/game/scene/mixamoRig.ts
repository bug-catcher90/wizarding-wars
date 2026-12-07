import {
  AnimationClip,
  Bone,
  Box3,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  SphereGeometry,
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

/**
 * SkeletonUtils.clone keeps the source `boneInverses` array. Rebind then
 * overwrites that bind pose, so the next copy bakes with the wrong inverses
 * and the GPU draws extra limbs. One skeleton, copied inverses, this tree's bones.
 */
export function unifySkeleton(root: Object3D) {
  const meshes: SkinnedMesh[] = []
  const bones: Bone[] = []
  root.traverse((o) => {
    if ((o as Bone).isBone) bones.push(o as Bone)
    if ((o as SkinnedMesh).isSkinnedMesh) meshes.push(o as SkinnedMesh)
  })
  if (!meshes.length) return
  const byName = new Map(bones.map((b) => [normalizeBoneName(b.name), b]))
  const src = meshes[0].skeleton
  const order = src.bones.map((b) => byName.get(normalizeBoneName(b.name)) ?? b)
  const inverses = src.boneInverses.map((m) => m.clone())
  const skeleton = new Skeleton(order, inverses)
  for (const mesh of meshes) {
    mesh.bind(skeleton, mesh.bindMatrix.clone())
  }
}

const frozenInverses = new WeakMap<object, Matrix4[]>()

/** Snapshot the GLB bind inverses so a clone that rebinds cannot poison the kit. */
export function freezeBindInverses(root: Object3D) {
  root.traverse((o) => {
    const mesh = o as SkinnedMesh
    if (!mesh.isSkinnedMesh || frozenInverses.has(mesh.skeleton)) return
    frozenInverses.set(
      mesh.skeleton,
      mesh.skeleton.boneInverses.map((m) => m.clone()),
    )
  })
}

export function restoreBindInverses(root: Object3D) {
  root.traverse((o) => {
    const mesh = o as SkinnedMesh
    if (!mesh.isSkinnedMesh) return
    const frozen = frozenInverses.get(mesh.skeleton)
    if (!frozen) return
    for (let i = 0; i < frozen.length; i++) mesh.skeleton.boneInverses[i].copy(frozen[i])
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
  const mats = new Map<number, Matrix4>()
  const matOf = (idx: number) => {
    let m = mats.get(idx)
    if (!m) {
      m = new Matrix4().multiplyMatrices(bones[idx].matrixWorld, inverses[idx])
      mats.set(idx, m)
    }
    return m
  }
  const skin = (i: number, x: number, y: number, z: number) => {
    vertex.set(x, y, z).applyMatrix4(bindMatrix)
    skinned.set(0, 0, 0)
    for (let k = 0; k < 4; k++) {
      const weight = skinWeight.getComponent(i, k)
      if (!weight) continue
      boneMat.copy(matOf(skinIndex.getComponent(i, k)))
      temp.copy(vertex).applyMatrix4(boneMat).multiplyScalar(weight)
      skinned.add(temp)
    }
    return skinned.applyMatrix4(bindMatrixInverse)
  }
  // Body shapes (see characterPlayer.stashShapes) are stored as offsets from
  // the neutral figure, so they are carried through the same skinning.
  const shapes = geo.userData.wwShapes as { base: Float32Array; deltas: Record<string, Float32Array>; current: string | null } | undefined
  const base = shapes?.base
  for (let i = 0; i < pos.count; i++) {
    const x = base ? base[i * 3] : pos.getX(i)
    const y = base ? base[i * 3 + 1] : pos.getY(i)
    const z = base ? base[i * 3 + 2] : pos.getZ(i)
    const p = skin(i, x, y, z)
    const px = p.x
    const py = p.y
    const pz = p.z
    if (shapes) {
      for (const delta of Object.values(shapes.deltas)) {
        const q = skin(i, x + delta[i * 3], y + delta[i * 3 + 1], z + delta[i * 3 + 2])
        delta[i * 3] = q.x - px
        delta[i * 3 + 1] = q.y - py
        delta[i * 3 + 2] = q.z - pz
      }
      shapes.base[i * 3] = px
      shapes.base[i * 3 + 1] = py
      shapes.base[i * 3 + 2] = pz
    }
    pos.setXYZ(i, px, py, pz)
  }
  if (shapes?.current) {
    const delta = shapes.deltas[shapes.current]
    if (delta) for (let i = 0; i < pos.count; i++) pos.setXYZ(i, pos.getX(i) + delta[i * 3], pos.getY(i) + delta[i * 3 + 1], pos.getZ(i) + delta[i * 3 + 2])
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

const AXIS_X = new Vector3(1, 0, 0)
const AXIS_Y = new Vector3(0, 1, 0)
const AXIS_Z = new Vector3(0, 0, 1)

function clamp01(t: number) {
  return Math.min(1, Math.max(0, t))
}

function smoothstep(t: number) {
  const u = clamp01(t)
  return u * u * (3 - 2 * u)
}

type EaseKind = 'in' | 'out' | 'inout' | 'strike'

function easeAt(kind: EaseKind | undefined, s: number) {
  const u = clamp01(s)
  if (kind === 'in') return u * u * u
  if (kind === 'out') return 1 - (1 - u) ** 3
  if (kind === 'strike') return u ** 2.7
  return smoothstep(u)
}

type Vec3 = [number, number, number]
const Z3: Vec3 = [0, 0, 0]

function lerp(a: number, b: number, s: number) {
  return a + (b - a) * s
}

function lerp3(a: Vec3 | undefined, b: Vec3 | undefined, s: number): Vec3 {
  const p = a ?? Z3
  const q = b ?? Z3
  return [lerp(p[0], q[0], s), lerp(p[1], q[1], s), lerp(p[2], q[2], s)]
}

function addXyz(root: Object3D, name: string, v: Vec3, scale: number) {
  if (!v[0] && !v[1] && !v[2]) return
  addLocalAxis(root, name, AXIS_X, v[0] * scale)
  addLocalAxis(root, name, AXIS_Y, v[1] * scale)
  addLocalAxis(root, name, AXIS_Z, v[2] * scale)
}

/**
 * Wand-ready on top of the playing clip — do not setQuat-replace RightArm.
 * Idle/walk/jump look human because Mixamo owns that chain; swapping in the
 * walk-carry arm while the clavicle stays on idle collapsed the deltoid.
 *
 * Mixamo RightShoulder local +X is forward. +X rotation swings the clavicle
 * down (depress). Raises use −X so the shoulder cap stays on the torso.
 * Arm raise is shared ~1:2 clavicle:humerus (scapulohumeral rhythm).
 */
const FINGERS = ['Index', 'Middle', 'Ring', 'Pinky'] as const

/** Mixamo fingers hinge on local Z (bone is +Y). Same sign on both sides — rest quats already mirror. */
function poseFingerCurl(root: Object3D, side: 'Left' | 'Right', curl: number, profile = [1, 1.04, 1.12, 1.22]) {
  for (let f = 0; f < FINGERS.length; f++) {
    const k = curl * profile[f]
    addLocalAxis(root, `${side}Hand${FINGERS[f]}1`, AXIS_Z, k * 0.55)
    addLocalAxis(root, `${side}Hand${FINGERS[f]}2`, AXIS_Z, k * 0.78)
    addLocalAxis(root, `${side}Hand${FINGERS[f]}3`, AXIS_Z, k * 0.48)
  }
}

/**
 * Hogwarts pinch: thumb pad and index hold the shaft in the web of the hand.
 * Middle / ring / pinky curl toward the palm but do not wrap the wand.
 */
function poseThumbPinch(root: Object3D, tightness = 1) {
  const t = tightness
  addLocalAxis(root, 'RightHandThumb1', AXIS_Y, 0.72 * t)
  addLocalAxis(root, 'RightHandThumb1', AXIS_X, 0.42 * t)
  addLocalAxis(root, 'RightHandThumb1', AXIS_Z, 0.28 * t)
  addLocalAxis(root, 'RightHandThumb2', AXIS_Z, 0.5 * t)
  addLocalAxis(root, 'RightHandThumb3', AXIS_Z, 0.28 * t)
}

function poseWandGrip(root: Object3D, tightness = 1) {
  const t = Math.max(0.5, tightness)
  poseFingerCurl(root, 'Right', 0.68 * t, [0.78, 0.28, 0.5, 0.64])
  poseThumbPinch(root, t)
  addLocalAxis(root, 'RightHand', AXIS_X, 0.08 * t)
  addLocalAxis(root, 'RightHand', AXIS_Y, 0.1 * t)
  addLocalAxis(root, 'RightHand', AXIS_Z, -0.06 * t)
}

/**
 * Right: wand grip. Left stays Mixamo idle — this is a 1H wand game, so the
 * empty hand is a hanging rest, not a rifle brace or a curl.
 */
export function poseHands(root: Object3D) {
  poseWandGrip(root, 1)
}

/**
 * Rebind replaces RightHand's rest quat, so the GLB bone-parented wand
 * no longer sits in Mixamo finger space. Seat it in the thumb–index web.
 */
export function seatWandInPinch(root: Object3D) {
  const hand = mixamoBone(root, 'RightHand')
  const wand = root.getObjectByName('Wand')
  if (!hand || !wand) return
  root.updateMatrixWorld(true)
  if (wand.parent !== hand) hand.attach(wand)
  // Mixamo RightHand after rebind: +Y fingers, thumb at ~(0.028, 0.028, 0.015),
  // index at ~(0.034, 0.093, 0.015). Sit the shaft in that web.
  wand.position.set(0.02, 0.046, 0.02)
  wand.rotation.set(Math.PI / 2, 0.28, 0.08)
}

/** Thin placeholder wand on the Mixamo right hand so the grip is readable. */
export function attachPreviewWand(root: Object3D) {
  const hand = mixamoBone(root, 'RightHand')
  if (!hand || hand.getObjectByName('previewWand')) return
  const wand = new Mesh(
    new CylinderGeometry(0.007, 0.011, 0.3, 8),
    new MeshStandardMaterial({ color: '#3a2414', roughness: 0.42, metalness: 0.08 }),
  )
  wand.name = 'previewWand'
  wand.castShadow = true
  // Local +Y is wrist → fingers. Sit the shaft in the thumb–index web.
  wand.position.set(0.026, 0.068, 0.008)
  wand.rotation.set(0.1, 0.48, 0.22)
  const tip = new Mesh(
    new SphereGeometry(0.014, 10, 10),
    new MeshStandardMaterial({ color: '#c9a44a', emissive: '#6a4a18', emissiveIntensity: 0.45, roughness: 0.35 }),
  )
  tip.position.set(0, 0.155, 0)
  wand.add(tip)
  hand.add(wand)
}

/**
 * Hogwarts combat ready: wand stays at the front hip. Idle hang already
 * puts the hand there — only cock the wrist and a little elbow so the
 * shaft points forward-up. Arm −Z raises; past ~−0.35 the hand climbs to
 * the ear (punch / phone pose). ForeArm −Z past ~−0.35 folds behind the back.
 */
export function poseWandReady(root: Object3D, k = 1, side: 'Left' | 'Right' = 'Right') {
  const s = Math.max(0.2, k)
  const sx = side === 'Left' ? -1 : 1
  addLocalAxis(root, `${side}Shoulder`, AXIS_X, -0.05 * s)
  addLocalAxis(root, `${side}Arm`, AXIS_Z, -0.1 * s)
  addLocalAxis(root, `${side}Arm`, AXIS_Y, 0.08 * s * sx)
  addLocalAxis(root, `${side}ForeArm`, AXIS_Z, -0.12 * s)
  addLocalAxis(root, `${side}ForeArm`, AXIS_Y, -0.22 * s * sx)
  addLocalAxis(root, `${side}Hand`, AXIS_X, 0.28 * s)
  addLocalAxis(root, `${side}Hand`, AXIS_Y, 0.16 * s * sx)
  addLocalAxis(root, `${side}Hand`, AXIS_Z, -0.06 * s)
}

export function poseWandGuard(root: Object3D, lift = 1, freezeLeft = false) {
  if (freezeLeft) hangLeftArm(root)
  poseWandReady(root, lift)
}

/** Crouch squat, empty left (idle overlay), wand-ready in the right. */
export function poseCrouchWandReady(root: Object3D) {
  poseOpenCrouch(root)
  poseWandReady(root, 0.55)
}

type WaveKey = {
  t: number
  ease?: EaseKind
  arm: Vec3
  fore: Vec3
  sh?: Vec3
  spine?: Vec3
  s1?: Vec3
  s2?: Vec3
  hips?: Vec3
  left?: Vec3
  leftFore?: Vec3
  leftSh?: Vec3
  hand?: Vec3
}

function applyWave(root: Object3D, t: number, keys: WaveKey[], scale: number) {
  const u = clamp01(t)
  let i = 0
  while (i < keys.length - 2 && keys[i + 1].t < u) i++
  const a = keys[i]
  const b = keys[i + 1]
  const s = easeAt(a.ease, (u - a.t) / Math.max(1e-4, b.t - a.t))
  addXyz(root, 'RightArm', lerp3(a.arm, b.arm, s), scale)
  addXyz(root, 'RightForeArm', lerp3(a.fore, b.fore, s), scale)
  addXyz(root, 'RightShoulder', lerp3(a.sh, b.sh, s), scale)
  addXyz(root, 'RightHand', lerp3(a.hand, b.hand, s), scale)
  // Hogwarts follow-through is a torso *twist* and a weight shift, not a
  // fold. Spine/hips local +X is flexion and previously folded the idle bind.
  addXyz(root, 'Hips', lerp3(a.hips, b.hips, s), scale)
  addXyz(root, 'Spine', lerp3(a.spine, b.spine, s), scale)
  addXyz(root, 'Spine1', lerp3(a.s1, b.s1, s), scale)
  addXyz(root, 'Spine2', lerp3(a.s2, b.s2, s), scale)
  addXyz(root, 'LeftShoulder', lerp3(a.leftSh, b.leftSh, s), scale)
  addXyz(root, 'LeftArm', lerp3(a.left, b.left, s), scale)
  addXyz(root, 'LeftForeArm', lerp3(a.leftFore, b.leftFore, s), scale)
}

/**
 * Mixamo Crouch_Idle is ~50° of Spine +X flexion (a collapsed C). Local +X
 * is chin-to-chest, so we subtract pitch to open the chest and restore neck
 * length. Legs stay Mixamo’s squat.
 */
export function poseOpenCrouch(root: Object3D) {
  addLocalPitch(root, 'Spine', -0.32)
  addLocalPitch(root, 'Spine1', -0.06)
  addLocalPitch(root, 'Spine2', -0.1)
  addLocalPitch(root, 'Neck', 0.14)
  addLocalPitch(root, 'Head', 0.16)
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

const READY: WaveKey = { t: 0, ease: 'in', arm: Z3, fore: Z3, sh: Z3, hand: Z3 }
const REST: WaveKey = { t: 1, ease: 'inout', arm: Z3, fore: Z3, sh: Z3, hand: Z3 }

/**
 * Hogwarts Legacy combat: fencing from range. The wand traces a readable
 * path; the torso yaws with it; the empty left arm counters. Arm Z past
 * ~−0.28 puts the hand at the ear; ForeArm Z past ~−0.3 folds the wand
 * behind the back; spine/hips +X folds the idle bind — those stay small.
 */

/** Spell 1 — basic fencing slash: coil the torso, then flick the wand across. */
const WAVE_LTR: WaveKey[] = [
  READY,
  {
    t: 0.16, ease: 'in',
    arm: [0, 0.32, 0.1],
    fore: [0, 0.22, -0.08],
    sh: [-0.04, 0.08, 0.04],
    hand: [0.18, 0.28, -0.22],
    hips: [0, 0.1, 0],
    spine: [0, 0.16, 0],
    s1: [0, 0.08, 0],
    s2: [0, 0.04, 0],
    left: [0.06, -0.1, -0.16],
    leftFore: [0.04, 0.04, 0.08],
  },
  {
    t: 0.4, ease: 'strike',
    arm: [0, -0.2, -0.48],
    fore: [0, -0.12, 0.08],
    sh: [-0.1, -0.04, -0.04],
    hand: [0.22, -0.22, 0.18],
    hips: [0, -0.1, 0],
    spine: [0, -0.16, 0],
    s1: [0, -0.08, 0],
    s2: [0, -0.04, 0],
    left: [0.08, 0.12, 0.1],
    leftFore: [0.05, -0.04, -0.04],
  },
  {
    t: 0.62, ease: 'out',
    arm: [0, -0.1, -0.16],
    fore: [0, -0.06, 0.04],
    sh: [-0.04, -0.02, -0.02],
    hand: [0.1, -0.1, 0.08],
    hips: [0, -0.08, 0],
    spine: [0, -0.12, 0],
    s1: [0, -0.06, 0],
    left: [0.03, 0.04, 0.04],
  },
  REST,
]

/** Spell 2 — Accio: present the wand at the target, then yank it back. */
const WAVE_RTL: WaveKey[] = [
  READY,
  {
    t: 0.2, ease: 'out',
    arm: [0, -0.12, -0.48],
    fore: [0, -0.1, 0.08],
    sh: [-0.1, -0.04, -0.04],
    hand: [0.18, -0.12, 0.16],
    hips: [0, -0.08, 0],
    spine: [0, -0.12, 0],
    s1: [0, -0.06, 0],
    left: [0.08, 0.04, -0.14],
    leftFore: [0.05, 0, 0.08],
  },
  {
    t: 0.44, ease: 'strike',
    arm: [0, 0.34, 0.06],
    fore: [0, 0.28, -0.12],
    sh: [-0.03, 0.08, 0.04],
    hand: [0.1, 0.3, -0.22],
    hips: [0, 0.1, 0],
    spine: [0, 0.14, 0],
    s1: [0, 0.08, 0],
    left: [0.04, -0.08, 0.08],
    leftFore: [0.06, 0.06, -0.04],
  },
  {
    t: 0.66, ease: 'in',
    arm: [0, 0.12, 0.02],
    fore: [0, 0.1, -0.04],
    hand: [0.04, 0.1, -0.08],
    hips: [0, 0.06, 0],
    spine: [0, 0.08, 0],
    left: [0.02, -0.02, 0.03],
  },
  REST,
]

/** Spell 3 — point / thrust: coil, then stab the wand at the target. */
const WAVE_POINT: WaveKey[] = [
  READY,
  {
    t: 0.18, ease: 'in',
    arm: [0, 0.22, 0.08],
    fore: [0, 0.16, -0.08],
    sh: [-0.04, 0.05, 0.03],
    hand: [0.16, 0.18, -0.16],
    hips: [0, 0.12, 0],
    spine: [0, 0.18, 0],
    s1: [0, 0.1, 0],
    left: [0.04, -0.06, -0.1],
  },
  {
    t: 0.38, ease: 'strike',
    arm: [0, -0.1, -0.52],
    fore: [0, -0.08, 0.1],
    sh: [-0.12, -0.04, -0.04],
    hand: [0.28, -0.2, 0.2],
    hips: [0, -0.08, 0],
    spine: [0, -0.12, 0],
    s1: [0, -0.06, 0],
    left: [0.08, 0.08, -0.12],
    leftFore: [0.05, 0, 0.08],
  },
  {
    t: 0.58, ease: 'out',
    arm: [0, -0.04, -0.22],
    fore: [0, -0.04, 0.04],
    sh: [-0.06, 0, -0.02],
    hand: [0.12, -0.08, 0.08],
    hips: [0, -0.06, 0],
    spine: [0, -0.08, 0],
    left: [0.04, 0.03, -0.05],
  },
  REST,
]

/** Levioso: scoop, flick right, rise, then a left semicircle. */
const WAVE_LIFT: WaveKey[] = [
  READY,
  {
    t: 0.14, ease: 'in',
    arm: [0, 0.28, 0.12],
    fore: [0, 0.18, -0.1],
    sh: [-0.03, 0.06, 0.03],
    hand: [0.14, 0.24, -0.18],
    hips: [0, 0.1, 0],
    spine: [0, 0.16, 0],
    s1: [0, 0.08, 0],
    left: [0.04, -0.06, -0.1],
  },
  {
    t: 0.34, ease: 'out',
    arm: [0, 0.12, -0.38],
    fore: [0, 0.14, -0.04],
    sh: [-0.1, 0.04, -0.02],
    hand: [0.12, 0.12, -0.08],
    hips: [0, 0.04, 0],
    spine: [0, 0.08, 0],
    s1: [0, 0.04, 0],
    left: [0.06, 0, -0.14],
    leftFore: [0.04, 0.04, 0.06],
  },
  {
    t: 0.54, ease: 'strike',
    arm: [0, 0.04, -0.56],
    fore: [0, 0.1, 0.06],
    sh: [-0.12, -0.04, -0.04],
    hand: [0.18, -0.12, 0.14],
    hips: [0, -0.08, 0],
    spine: [0, -0.14, 0],
    s1: [0, -0.08, 0],
    left: [0.08, 0.1, 0.08],
    leftFore: [0.04, -0.04, -0.04],
  },
  {
    t: 0.74, ease: 'in',
    arm: [0, -0.1, -0.28],
    fore: [0, 0.04, 0.04],
    sh: [-0.08, -0.02, -0.02],
    hand: [0.1, -0.08, 0.08],
    hips: [0, -0.04, 0],
    spine: [0, -0.1, 0],
    left: [0.04, 0.04, 0.03],
  },
  REST,
]

/** Descendo: raise the wand, then chop down with the torso. */
const WAVE_SLAM: WaveKey[] = [
  READY,
  {
    t: 0.24, ease: 'out',
    arm: [0, 0.1, -0.5],
    fore: [0, 0.12, -0.04],
    sh: [-0.12, 0.02, -0.04],
    hand: [0.14, 0.12, -0.08],
    hips: [0, 0.08, 0],
    spine: [0, 0.12, 0],
    s1: [0, 0.06, 0],
    left: [0.07, 0, -0.14],
    leftFore: [0.04, 0.04, 0.08],
  },
  {
    t: 0.4, ease: 'in',
    arm: [0, 0.06, -0.52],
    fore: [0, 0.08, 0],
    sh: [-0.14, 0, -0.04],
    hand: [0.16, 0.08, -0.04],
    hips: [0, 0.06, 0],
    spine: [0, 0.1, 0],
    left: [0.08, 0.02, -0.16],
  },
  {
    t: 0.54, ease: 'strike',
    arm: [0, -0.12, -0.1],
    fore: [0, -0.16, 0.06],
    sh: [0.04, -0.06, 0.04],
    hand: [0.24, -0.28, 0.16],
    hips: [0, -0.1, 0],
    spine: [0, -0.14, 0],
    s1: [0, -0.08, 0],
    left: [0.1, 0.1, 0.1],
    leftFore: [0.06, -0.04, -0.06],
  },
  {
    t: 0.74, ease: 'out',
    arm: [0, -0.06, 0.04],
    fore: [0, -0.08, 0.04],
    hand: [0.1, -0.1, 0.06],
    hips: [0, -0.06, 0],
    spine: [0, -0.08, 0],
    left: [0.04, 0.04, 0.04],
  },
  REST,
]

function poseCast(root: Object3D, kind: StandCastKind, t: number, scale: number, ready: number) {
  poseWandReady(root, ready)
  const keys =
    kind === 'point' ? WAVE_POINT :
    kind === 'lift' ? WAVE_LIFT :
    kind === 'slam' ? WAVE_SLAM :
    kind === 'rtl' ? WAVE_RTL :
    WAVE_LTR
  applyWave(root, t, keys, scale)
}

/**
 * 1H wand casts on standing idle. Left hangs. Neck/Head stay on the clip.
 * Spell 1 flick, Spell 2 Accio pull, Point, Levioso lift, Descendo chop.
 */
export function poseStandCast(root: Object3D, kind: StandCastKind, t: number) {
  poseCast(root, kind, t, 1, 1)
}

/** Same 1H wand waves from the crouch squat. Left stays empty. */
export function poseCrouchCast(root: Object3D, kind: StandCastKind, t: number) {
  poseCrouchWandReady(root)
  poseCast(root, kind, t, 0.62, 0.45)
}

/**
 * Walk while staying in our open crouch. Mixamo crouch is a kneel (rear
 * knee down). Step that rear knee forward and rock the hips — do not hike
 * the already-high front thigh or touch Neck/Head.
 */
export function poseCrouchWalk(root: Object3D, time: number) {
  poseOpenCrouch(root)
  poseWandReady(root, 0.55)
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

type ClimbKind = 'high' | 'vault'
type Euler3 = [number, number, number]

function blendEuler(root: Object3D, name: string, from: Euler3, to: Euler3, s: number) {
  const k = Math.max(0, Math.min(1, s))
  setEuler(root, name, from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k, from[2] + (to[2] - from[2]) * k)
}

const ARM_HANG_R: Euler3 = [0.06, -0.05, 0.84]
const ARM_HANG_L: Euler3 = [0.06, 0.05, -0.84]
const FORE_HANG_R: Euler3 = [0.14, 0.06, -0.04]
const FORE_HANG_L: Euler3 = [0.14, -0.06, 0.04]

/**
 * Tall ledge: both hands go above the head and onto the lip, then the elbows
 * pull and one knee comes up. Values were checked against this skeleton so
 * the hands finish above the head and in front of the chest.
 */
function poseHighClimb(root: Object3D, u: number) {
  const reach = Math.min(1, u / 0.4)
  const pull = u < 0.4 ? 0 : Math.min(1, (u - 0.4) / 0.34)
  const done = u < 0.74 ? 0 : (u - 0.74) / 0.26
  const reachR: Euler3 = [1, 0, -2.6]
  const reachL: Euler3 = [1, 0, 2.6]
  const pullForeR: Euler3 = [0.15, 0, -1.05]
  const pullForeL: Euler3 = [0.15, 0, 1.05]
  blendEuler(root, 'RightShoulder', [0.02, 0, -0.02], [-0.45, 0, 0], reach * (1 - done))
  blendEuler(root, 'LeftShoulder', [0.02, 0, 0.02], [-0.45, 0, 0], reach * (1 - done))
  blendEuler(root, 'RightArm', ARM_HANG_R, reachR, reach)
  blendEuler(root, 'LeftArm', ARM_HANG_L, reachL, reach)
  blendEuler(root, 'RightForeArm', [0, 0, -0.15], pullForeR, pull)
  blendEuler(root, 'LeftForeArm', [0, 0, 0.15], pullForeL, pull)
  if (done > 0) {
    blendEuler(root, 'RightArm', reachR, ARM_HANG_R, done)
    blendEuler(root, 'LeftArm', reachL, ARM_HANG_L, done)
    blendEuler(root, 'RightForeArm', pullForeR, FORE_HANG_R, done)
    blendEuler(root, 'LeftForeArm', pullForeL, FORE_HANG_L, done)
  }
  blendEuler(root, 'Spine', [0, 0, 0], [-0.2, 0, 0], reach * (1 - pull))
  blendEuler(root, 'Spine', [-0.2, 0, 0], [0.28, 0, 0], pull * (1 - done))
  blendEuler(root, 'LeftUpLeg', [-0.15, 0.02, 0.02], [-1.35, 0.08, 0.06], pull * (1 - done * 0.5))
  blendEuler(root, 'LeftLeg', [0.25, 0, 0], [1.55, 0, 0], pull * (1 - done * 0.5))
  blendEuler(root, 'RightUpLeg', [-0.15, -0.02, -0.02], [-0.5, -0.04, -0.03], pull)
  blendEuler(root, 'RightLeg', [0.25, 0, 0], [0.85, 0, 0], pull)
  if (done > 0) {
    blendEuler(root, 'Spine', [0.28, 0, 0], [0.02, 0, 0], done)
    blendEuler(root, 'LeftUpLeg', [-1.35, 0.08, 0.06], [-0.04, 0.02, 0.02], done)
    blendEuler(root, 'LeftLeg', [1.55, 0, 0], [0.06, 0, 0], done)
    blendEuler(root, 'RightUpLeg', [-0.5, -0.04, -0.03], [-0.04, -0.02, -0.02], done)
    blendEuler(root, 'RightLeg', [0.85, 0, 0], [0.06, 0, 0], done)
  }
}

/** Waist-high obstacle: hands on the top, then the legs push the body up. */
function poseVault(root: Object3D, u: number) {
  const plant = Math.min(1, u / 0.3)
  const push = u < 0.3 ? 0 : Math.min(1, (u - 0.3) / 0.4)
  const done = u < 0.7 ? 0 : (u - 0.7) / 0.3
  const armR: Euler3 = [-1.4, 0, 1.5]
  const armL: Euler3 = [-1.4, 0, -1.5]
  blendEuler(root, 'Spine', [0, 0, 0], [0.8, 0, 0], plant * (1 - done))
  blendEuler(root, 'RightShoulder', [0.02, 0, -0.02], [0.2, 0, 0], plant * (1 - done))
  blendEuler(root, 'LeftShoulder', [0.02, 0, 0.02], [0.2, 0, 0], plant * (1 - done))
  blendEuler(root, 'RightArm', ARM_HANG_R, armR, plant)
  blendEuler(root, 'LeftArm', ARM_HANG_L, armL, plant)
  blendEuler(root, 'RightForeArm', FORE_HANG_R, [0, 0, -0.7], plant * (1 - done))
  blendEuler(root, 'LeftForeArm', FORE_HANG_L, [0, 0, 0.7], plant * (1 - done))
  const crouch = plant * (1 - push)
  blendEuler(root, 'LeftUpLeg', [-0.08, 0.02, 0.02], [-1.2, 0.04, 0.04], crouch + push * 0.25)
  blendEuler(root, 'RightUpLeg', [-0.08, -0.02, -0.02], [-1.2, -0.04, -0.04], crouch + push * 0.25)
  blendEuler(root, 'LeftLeg', [0.1, 0, 0], [1.5, 0, 0], crouch)
  blendEuler(root, 'RightLeg', [0.1, 0, 0], [1.5, 0, 0], crouch)
  if (push > 0) {
    blendEuler(root, 'LeftLeg', [1.5, 0, 0], [0.35, 0, 0], push)
    blendEuler(root, 'RightLeg', [1.5, 0, 0], [0.35, 0, 0], push)
  }
  if (done > 0) {
    blendEuler(root, 'RightArm', armR, ARM_HANG_R, done)
    blendEuler(root, 'LeftArm', armL, ARM_HANG_L, done)
    blendEuler(root, 'Spine', [0.8, 0, 0], [0.02, 0, 0], done)
    blendEuler(root, 'LeftUpLeg', [-1.2, 0.04, 0.04], [-0.04, 0.02, 0.02], done)
    blendEuler(root, 'RightUpLeg', [-1.2, -0.04, -0.04], [-0.04, -0.02, -0.02], done)
    blendEuler(root, 'LeftLeg', [0.35, 0, 0], [0.06, 0, 0], done)
    blendEuler(root, 'RightLeg', [0.35, 0, 0], [0.06, 0, 0], done)
  }
}

export function poseClimb(root: Object3D, kind: ClimbKind, t: number) {
  const u = Math.max(0, Math.min(1, t))
  if (kind === 'vault') poseVault(root, u)
  else poseHighClimb(root, u)
}

/**
 * Arms only, laid over the jump clip. A tall lip reaches both hands up and then
 * bends the elbows. A waist block plants one hand on the top and leaves the
 * legs on the hop. There is no climb clip in the character set.
 */
export function poseClimbArms(root: Object3D, kind: ClimbKind, t: number) {
  const u = Math.max(0, Math.min(1, t))
  if (kind === 'vault') {
    if (u < 0.12 || u > 0.78) return
    const plant = Math.min(1, (u - 0.12) / 0.22)
    const hold = u < 0.7 ? 1 : 1 - (u - 0.7) / 0.08
    const s = plant * hold
    blendEuler(root, 'RightShoulder', [0.02, 0, -0.02], [0.2, 0, 0], s)
    blendEuler(root, 'RightArm', ARM_HANG_R, [-1.4, 0, 1.5], s)
    blendEuler(root, 'RightForeArm', FORE_HANG_R, [0, 0, -0.7], s)
    return
  }
  if (u > 0.84) return
  const reach = Math.min(1, u / 0.42)
  const pull = u < 0.42 ? 0 : Math.min(1, (u - 0.42) / 0.28)
  const fade = u < 0.74 ? 1 : 1 - (u - 0.74) / 0.1
  blendEuler(root, 'RightShoulder', [0.02, 0, -0.02], [-0.45, 0, 0], reach * fade)
  blendEuler(root, 'LeftShoulder', [0.02, 0, 0.02], [-0.45, 0, 0], reach * fade)
  blendEuler(root, 'RightArm', ARM_HANG_R, [1, 0, -2.6], reach * fade)
  blendEuler(root, 'LeftArm', ARM_HANG_L, [1, 0, 2.6], reach * fade)
  blendEuler(root, 'RightForeArm', [0, 0, -0.15], [0.15, 0, -1.05], pull * fade)
  blendEuler(root, 'LeftForeArm', [0, 0, 0.15], [0.15, 0, 1.05], pull * fade)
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

/** Height of the body itself: hats, boot soles and hidden gear do not change the scale. */
export function measureStandingHeight(root: Object3D) {
  root.updateMatrixWorld(true)
  _box.makeEmpty()
  root.traverse((o) => {
    if ((o as Mesh).isMesh && (o.name === 'Body' || o.name.startsWith('Body_'))) _box.expandByObject(o)
  })
  if (_box.isEmpty()) _box.setFromObject(root)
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

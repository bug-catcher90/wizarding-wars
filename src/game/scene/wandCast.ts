import { Euler, Matrix4, Object3D, Quaternion, SkinnedMesh, Vector3 } from 'three'

/**
 * Full-body wand casts solved in character space (root-local: +Z forward,
 * +Y up, +X the character's left). Clips own locomotion; this layer owns the
 * wand seat, the fingers, and — during a cast — torso, arms and planted legs.
 */

export type CastKind = 'ltr' | 'rtl' | 'point' | 'lift' | 'slam'
export type CastStance = 'stand' | 'walk' | 'crouch'

type V3 = readonly [number, number, number]

type Limb = {
  upper: Object3D
  lower: Object3D
  end: Object3D
  l1: number
  l2: number
  upperPre: Quaternion
  lowerPre: Quaternion
  lowerAxis: Vector3
  endRest: Quaternion
  home: Vector3
}

type Finger = {
  joints: Object3D[]
  rest: Quaternion[]
  axis: Vector3
  tip: Vector3
}

type JointPose = { bone: Object3D; q: Quaternion }
type Tracked = { bone: Object3D; clip: Quaternion; written: Quaternion; bind: Quaternion }

type HandSide = 'Left' | 'Right'

type Rig = {
  root: Object3D
  side: HandSide
  hips: Object3D
  spine: Object3D[]
  neck: Object3D
  head: Object3D
  rShoulder: Object3D
  lShoulder: Object3D
  rArm: Limb
  lArm: Limb
  rLeg: Limb
  lLeg: Limb
  rToe: Object3D | null
  lToe: Object3D | null
  armLen: number
  wandDir: Vector3
  fingerDir: Vector3
  handBasisInv: Quaternion
  grip: JointPose[]
  leftRelaxed: JointPose[]
  leftOpen: JointPose[]
  tracked: Tracked[]
  hipsClip: Vector3
  hipsWritten: Vector3
  hipsBind: Vector3
  solved: Object3D[]
  base: Quaternion[]
}

const X = new Vector3(1, 0, 0)
const Y = new Vector3(0, 1, 0)
const Z = new Vector3(0, 0, 1)
const WAND_RADIUS = 0.008
const FINGER_RADIUS = 0.0085
/** Wand shaft leaves the fist this far toward the thumb side of the finger line. */
const WAND_TILT = 0.85

const rigs = new WeakMap<Object3D, Rig>()

const _rootQ = new Quaternion()
const _rootQInv = new Quaternion()
const _rootInv = new Matrix4()
const _rootP = new Vector3()
const _rootS = new Vector3()
const _pq = new Quaternion()
const _m = new Matrix4()

function begin(root: Object3D) {
  root.updateWorldMatrix(true, false)
  root.matrixWorld.decompose(_rootP, _rootQ, _rootS)
  _rootQInv.copy(_rootQ).invert()
  _rootInv.copy(root.matrixWorld).invert()
}

function charQ(bone: Object3D, out: Quaternion) {
  bone.getWorldQuaternion(out)
  return out.premultiply(_rootQInv)
}

function charP(bone: Object3D, out: Vector3) {
  bone.getWorldPosition(out)
  return out.applyMatrix4(_rootInv)
}

function setCharQ(bone: Object3D, q: Quaternion) {
  if (bone.parent) {
    charQ(bone.parent, _pq)
    bone.quaternion.copy(_pq.invert().multiply(q))
  } else {
    bone.quaternion.copy(q)
  }
}

function rotChar(bone: Object3D, r: Quaternion) {
  const q = charQ(bone, new Quaternion())
  setCharQ(bone, q.premultiply(r))
}

function basisQ(x: Vector3, yHint: Vector3, out = new Quaternion()) {
  const y = yHint.clone().addScaledVector(x, -yHint.dot(x))
  if (y.lengthSq() < 1e-8) y.copy(Math.abs(x.y) < 0.9 ? Y : Z).addScaledVector(x, -(Math.abs(x.y) < 0.9 ? x.y : x.z))
  y.normalize()
  const z = new Vector3().crossVectors(x, y)
  _m.makeBasis(x, y, z)
  return out.setFromRotationMatrix(_m)
}

function bone(root: Object3D, name: string) {
  const b = root.getObjectByName(`mixamorig${name}`)
  if (!b) throw new Error(`wand rig: missing bone ${name}`)
  return b
}

function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v))
}

function smooth(t: number) {
  const u = clamp(t, 0, 1)
  return u * u * (3 - 2 * u)
}

function vec(v: V3) {
  return new Vector3(v[0], v[1], v[2])
}

function makeLimb(upper: Object3D, lower: Object3D, end: Object3D, hingeRef: Vector3, anchor: Object3D): Limb {
  const a = charP(upper, new Vector3())
  const b = charP(lower, new Vector3())
  const c = charP(end, new Vector3())
  const e1 = b.clone().sub(a)
  const l1 = e1.length()
  e1.normalize()
  const e2 = c.clone().sub(b)
  const l2 = e2.length()
  e2.normalize()
  const lowerQ = charQ(lower, new Quaternion())
  return {
    upper,
    lower,
    end,
    l1,
    l2,
    upperPre: basisQ(e1, new Vector3().crossVectors(e1, hingeRef)).invert().multiply(charQ(upper, new Quaternion())),
    lowerPre: basisQ(e2, new Vector3().crossVectors(e2, hingeRef)).invert().multiply(lowerQ),
    lowerAxis: e2.clone().applyQuaternion(lowerQ.clone().invert()),
    endRest: end.quaternion.clone(),
    home: a.sub(charP(anchor, new Vector3())),
  }
}

type HandFrame = { hand: Object3D; F: Vector3; K: Vector3; P: Vector3; index: Vector3; pinky: Vector3 }

function handLocal(hand: Object3D, b: Object3D, out = new Vector3()) {
  b.updateWorldMatrix(true, false)
  return hand.worldToLocal(out.setFromMatrixPosition(b.matrixWorld))
}

/** Finger line F, knuckle line K (toward the index/thumb side), palmar normal P — all hand-local. */
function handFrame(root: Object3D, side: 'Left' | 'Right'): HandFrame {
  const hand = bone(root, `${side}Hand`)
  const index = handLocal(hand, bone(root, `${side}HandIndex1`))
  const middle = handLocal(hand, bone(root, `${side}HandMiddle1`))
  const pinky = handLocal(hand, bone(root, `${side}HandPinky1`))
  const F = middle.clone().normalize()
  const K = index.clone().sub(pinky)
  K.addScaledVector(F, -K.dot(F)).normalize()
  const P = new Vector3().crossVectors(F, K)
  // T-pose palms face the floor.
  const down = new Vector3(0, -1, 0).applyQuaternion(_rootQ)
  down.applyQuaternion(hand.getWorldQuaternion(new Quaternion()).invert())
  if (P.dot(down) < 0) P.negate()
  return { hand, F, K, P, index, pinky }
}

function fingerPoints(hand: Object3D, f: Finger) {
  const p2 = handLocal(hand, f.joints[1])
  const p3 = handLocal(hand, f.joints[2])
  const tip = hand.worldToLocal(f.tip.clone().applyMatrix4(f.joints[2].matrixWorld))
  return [p2, p3, tip] as const
}

function curlFinger(f: Finger, curl: number, ratios: V3) {
  for (let i = 0; i < 3; i++) {
    f.joints[i].quaternion.copy(f.rest[i]).multiply(new Quaternion().setFromAxisAngle(f.axis, curl * ratios[i]))
  }
}

function makeFinger(root: Object3D, side: 'Left' | 'Right', name: string, frame: HandFrame): Finger {
  const joints = [1, 2, 3].map((i) => bone(root, `${side}Hand${name}${i}`))
  const rest = joints.map((j) => j.quaternion.clone())
  const reach = joints[2].position.length() * 0.8
  const tip = joints[2].position.clone().normalize().applyQuaternion(rest[2].clone().invert()).multiplyScalar(reach)
  const f: Finger = { joints, rest, axis: Z.clone(), tip }
  const tip0 = fingerPoints(frame.hand, f)[2].clone()
  let best = -Infinity
  for (const cand of [X, X.clone().negate(), Z, Z.clone().negate()]) {
    joints[0].quaternion.copy(rest[0]).multiply(new Quaternion().setFromAxisAngle(cand, 0.4))
    const score = fingerPoints(frame.hand, f)[2].sub(tip0).dot(frame.P)
    if (score > best) {
      best = score
      f.axis = cand.clone()
    }
  }
  joints[0].quaternion.copy(rest[0])
  return f
}

function segmentDistance(p: Vector3, a: Vector3, dir: Vector3, s0: number, s1: number) {
  const s = clamp(p.clone().sub(a).dot(dir), s0, s1)
  return p.distanceTo(a.clone().addScaledVector(dir, s))
}

/** How far the palm skin sits from the hand bone along the palmar normal. */
function palmSurface(root: Object3D, frame: HandFrame) {
  // The skin is split into pieces so gear can hide what it covers; the palm
  // is measured over all of them, worn gear or not.
  const skins: SkinnedMesh[] = []
  root.traverse((o) => {
    const mesh = o as SkinnedMesh
    if (mesh.isSkinnedMesh && (mesh.name === 'Body' || mesh.name.startsWith('Body_'))) skins.push(mesh)
  })
  const v = new Vector3()
  const heights: number[] = []
  for (const mesh of skins) {
    const handIndex = mesh.skeleton.bones.indexOf(frame.hand as never)
    if (handIndex < 0) continue
    mesh.updateWorldMatrix(true, false)
    const pos = mesh.geometry.attributes.position
    const si = mesh.geometry.attributes.skinIndex
    const sw = mesh.geometry.attributes.skinWeight
    for (let i = 0; i < pos.count; i++) {
      let w = 0
      for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === handIndex) w += sw.getComponent(i, k)
      if (w < 0.5) continue
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld)
      frame.hand.worldToLocal(v)
      const f = v.dot(frame.F)
      const k = v.dot(frame.K)
      if (f < 0.025 || f > 0.085 || Math.abs(k) > 0.03) continue
      heights.push(v.dot(frame.P))
    }
  }
  if (heights.length < 4) return 0.012
  heights.sort((a, b) => a - b)
  return heights[Math.floor(heights.length * 0.85)]
}

/**
 * Seat the wand like a foil: the handle lies across the palm from the heel
 * to the base of the index finger, the shaft leaves the fist between thumb
 * and index. Fingers are then closed numerically onto that shaft.
 */
function solveGrip(root: Object3D, rig: Rig) {
  const frame = handFrame(root, rig.side)
  const { hand, F, K, P } = frame
  const palm = palmSurface(root, frame)
  const dir = F.clone().multiplyScalar(Math.cos(WAND_TILT)).addScaledVector(K, Math.sin(WAND_TILT)).normalize()
  const knuckle = frame.index.dot(F)
  const centre = F.clone().multiplyScalar(knuckle * 0.8).addScaledVector(P, palm + WAND_RADIUS)

  const wand = root.getObjectByName('Wand')
  if (wand) {
    root.updateMatrixWorld(true)
    if (wand.parent !== hand) hand.attach(wand)
    wand.quaternion.setFromUnitVectors(Y, dir)
    wand.position.copy(centre).addScaledVector(dir, 0.17 - 0.075)
  }

  rig.wandDir.copy(dir)
  rig.fingerDir.copy(F)
  const side = K.clone().addScaledVector(dir, -K.dot(dir)).normalize()
  rig.handBasisInv.copy(basisQ(dir, side)).invert()

  const contact = WAND_RADIUS + FINGER_RADIUS
  const info: Record<string, number> = { palm }
  const ratios: V3 = [0.74, 1, 0.62]
  const clearance = (f: Finger, c: number) => {
    curlFinger(f, c, ratios)
    const [p2, p3, tip] = fingerPoints(hand, f)
    const samples = [p3, tip, p2.clone().lerp(p3, 0.5), p3.clone().lerp(tip, 0.5)]
    let d = Infinity
    for (const s of samples) d = Math.min(d, segmentDistance(s, centre, dir, -0.09, 0.2))
    return d
  }
  for (const name of ['Index', 'Middle', 'Ring', 'Pinky']) {
    const f = makeFinger(root, rig.side, name, frame)
    let curl = 1.72
    if (name === 'Index') {
      // The index lies over the shaft and stops where it touches: the pinch.
      for (let c = 0; c <= 1.72; c += 0.03) {
        if (clearance(f, c) <= contact) {
          curl = c
          break
        }
      }
    } else {
      // The other three close past the handle: tightest curl that clears it.
      for (let c = 1.72; c >= 0.9; c -= 0.03) {
        if (clearance(f, c) >= contact * 0.72) {
          curl = c
          break
        }
      }
    }
    curlFinger(f, curl, ratios)
    info[name] = curl
    for (let i = 0; i < 3; i++) {
      rig.grip.push({ bone: f.joints[i], q: f.joints[i].quaternion.clone() })
      f.joints[i].quaternion.copy(f.rest[i])
    }
  }

  // Thumb pad presses the shaft against the index finger.
  const t = [1, 2, 3].map((i) => bone(root, `${rig.side}HandThumb${i}`))
  const rest = t.map((j) => j.quaternion.clone())
  const reach = t[2].position.length() * 0.8
  const tipLocal = t[2].position.clone().normalize().applyQuaternion(rest[2].clone().invert()).multiplyScalar(reach)
  const base = handLocal(hand, t[0]).clone()
  const mcp = handLocal(hand, t[1]).clone()
  const span = t[1].position.length() + t[2].position.length() + reach
  const indexMid = handLocal(hand, bone(root, `${rig.side}HandIndex1`))
    .clone()
    .lerp(handLocal(hand, bone(root, `${rig.side}HandIndex2`)), 0.5)
  let s = indexMid.sub(centre).dot(dir) + 0.012
  const target = new Vector3()
  for (let i = 0; i < 12; i++) {
    const on = centre.clone().addScaledVector(dir, s)
    const away = mcp.clone().sub(on)
    away.addScaledVector(dir, -away.dot(dir)).normalize()
    target.copy(on).addScaledVector(away, contact - 0.002)
    if (target.distanceTo(base) <= span * 0.93) break
    s -= 0.006
  }
  const params = [0, 0, 0, 0, 0, 0, 0]
  const limit = [1.1, 1.1, 1.1, 0.9, 0.9, 0.7, 0.7]
  const e = new Euler()
  const q = new Quaternion()
  const cost = () => {
    t[0].quaternion.copy(rest[0]).multiply(q.setFromEuler(e.set(params[0], params[1], params[2])))
    t[1].quaternion.copy(rest[1]).multiply(q.setFromEuler(e.set(params[3], 0, params[4])))
    t[2].quaternion.copy(rest[2]).multiply(q.setFromEuler(e.set(params[5], 0, params[6])))
    const ip = handLocal(hand, t[2]).clone()
    const tip = hand.worldToLocal(tipLocal.clone().applyMatrix4(t[2].matrixWorld))
    let c = tip.distanceToSquared(target)
    const clear = contact - 0.003
    const dIp = segmentDistance(ip, centre, dir, -0.09, 0.2)
    if (dIp < clear) c += 4 * (clear - dIp) ** 2
    const dMid = segmentDistance(ip.lerp(tip, 0.5), centre, dir, -0.09, 0.2)
    if (dMid < clear) c += 4 * (clear - dMid) ** 2
    for (const p of params) c += 0.00012 * p * p
    return c
  }
  let bestCost = cost()
  for (const step of [0.24, 0.12, 0.06, 0.03, 0.015]) {
    for (let sweep = 0; sweep < 6; sweep++) {
      for (let i = 0; i < params.length; i++) {
        for (const d of [step, -step]) {
          const prev = params[i]
          params[i] = clamp(prev + d, -limit[i], limit[i])
          const c = cost()
          if (c < bestCost) bestCost = c
          else params[i] = prev
        }
      }
    }
  }
  cost()
  info.thumb = Math.sqrt(bestCost)
  for (const j of t) rig.grip.push({ bone: j, q: j.quaternion.clone() })
  t.forEach((j, i) => j.quaternion.copy(rest[i]))
  ;(globalThis as { __WW_GRIP__?: unknown }).__WW_GRIP__ = info
}

function solveOffHand(root: Object3D, rig: Rig) {
  const off: HandSide = rig.side === 'Left' ? 'Right' : 'Left'
  const frame = handFrame(root, off)
  const profile = [1, 1.08, 1.18, 1.3]
  ;['Index', 'Middle', 'Ring', 'Pinky'].forEach((name, n) => {
    const f = makeFinger(root, off, name, frame)
    curlFinger(f, 0.42 * profile[n], [0.7, 1, 0.6])
    for (let i = 0; i < 3; i++) rig.leftRelaxed.push({ bone: f.joints[i], q: f.joints[i].quaternion.clone() })
    curlFinger(f, 0.16 * profile[n], [0.7, 1, 0.6])
    for (let i = 0; i < 3; i++) rig.leftOpen.push({ bone: f.joints[i], q: f.joints[i].quaternion.clone() })
    for (let i = 0; i < 3; i++) f.joints[i].quaternion.copy(f.rest[i])
  })
  for (let i = 1; i <= 3; i++) {
    const b = bone(root, `${off}HandThumb${i}`)
    rig.leftRelaxed.push({ bone: b, q: b.quaternion.clone() })
    rig.leftOpen.push({ bone: b, q: b.quaternion.clone() })
  }
}

/** Call once, in T-pose, right after the skeleton is rebound. */
export function setupWandRig(root: Object3D) {
  root.updateMatrixWorld(true)
  begin(root)
  const hips = bone(root, 'Hips')
  const chest = bone(root, 'Spine2')
  const back = new Vector3(0, 0, -1)
  const rig: Rig = {
    root,
    side: 'Right',
    hips,
    spine: [bone(root, 'Spine'), bone(root, 'Spine1'), chest],
    neck: bone(root, 'Neck'),
    head: bone(root, 'Head'),
    rShoulder: bone(root, 'RightShoulder'),
    lShoulder: bone(root, 'LeftShoulder'),
    rArm: makeLimb(bone(root, 'RightArm'), bone(root, 'RightForeArm'), bone(root, 'RightHand'), Z, chest),
    lArm: makeLimb(bone(root, 'LeftArm'), bone(root, 'LeftForeArm'), bone(root, 'LeftHand'), Z, chest),
    rLeg: makeLimb(bone(root, 'RightUpLeg'), bone(root, 'RightLeg'), bone(root, 'RightFoot'), back, hips),
    lLeg: makeLimb(bone(root, 'LeftUpLeg'), bone(root, 'LeftLeg'), bone(root, 'LeftFoot'), back, hips),
    rToe: root.getObjectByName('mixamorigRightToeBase') ?? null,
    lToe: root.getObjectByName('mixamorigLeftToeBase') ?? null,
    armLen: 0,
    wandDir: new Vector3(0, 1, 0),
    fingerDir: new Vector3(0, 1, 0),
    handBasisInv: new Quaternion(),
    grip: [],
    leftRelaxed: [],
    leftOpen: [],
    tracked: [],
    hipsClip: hips.position.clone(),
    hipsWritten: new Vector3(NaN, NaN, NaN),
    hipsBind: hips.position.clone(),
    solved: [],
    base: [],
  }
  rig.armLen = rig.rArm.l1 + rig.rArm.l2
  root.traverse((o) => {
    if ((o as { isBone?: boolean }).isBone) {
      rig.tracked.push({
        bone: o,
        clip: o.quaternion.clone(),
        written: new Quaternion(NaN, NaN, NaN, NaN),
        bind: o.quaternion.clone(),
      })
    }
  })
  solveGrip(root, rig)
  solveOffHand(root, rig)
  rig.solved = [
    hips,
    ...rig.spine,
    rig.neck,
    rig.head,
    rig.rShoulder,
    rig.rArm.upper,
    rig.rArm.lower,
    rig.rArm.end,
    rig.lShoulder,
    rig.lArm.upper,
    rig.lArm.lower,
    rig.lArm.end,
    rig.rLeg.upper,
    rig.rLeg.lower,
    rig.rLeg.end,
    rig.lLeg.upper,
    rig.lLeg.lower,
    rig.lLeg.end,
  ]
  if (rig.rToe) rig.solved.push(rig.rToe)
  if (rig.lToe) rig.solved.push(rig.lToe)
  rig.base = rig.solved.map(() => new Quaternion())
  rigs.set(root, rig)
  return rig
}

/** Re-seat the wand after a left/right hand change. Always solved in bind pose. */
export function retuneWand(root: Object3D, hand: 'left' | 'right' = 'right') {
  const rig = rigs.get(root)
  if (!rig) return
  const next: HandSide = hand === 'left' ? 'Left' : 'Right'
  if (rig.side === next && rig.grip.length) return
  rig.side = next
  rig.grip = []
  rig.leftRelaxed = []
  rig.leftOpen = []
  for (const t of rig.tracked) t.bone.quaternion.copy(t.bind)
  rig.hips.position.copy(rig.hipsBind)
  root.updateMatrixWorld(true)
  begin(root)
  solveGrip(root, rig)
  solveOffHand(root, rig)
}

/**
 * The mixer only writes a bone when its blended value changed, so a pose
 * layered onto a static track would otherwise stack up frame after frame.
 * Put back the clip value on every bone the mixer left alone.
 */
export function beginWandPose(root: Object3D) {
  const rig = rigs.get(root)
  if (!rig) return null
  for (const t of rig.tracked) {
    if (t.bone.quaternion.equals(t.written)) t.bone.quaternion.copy(t.clip)
    else t.clip.copy(t.bone.quaternion)
  }
  if (rig.hips.position.equals(rig.hipsWritten)) rig.hips.position.copy(rig.hipsClip)
  else rig.hipsClip.copy(rig.hips.position)
  return rig
}

export function endWandPose(root: Object3D) {
  const rig = rigs.get(root)
  if (!rig) return
  for (const t of rig.tracked) t.written.copy(t.bone.quaternion)
  rig.hipsWritten.copy(rig.hips.position)
}

function applyJoints(list: JointPose[], weight = 1) {
  if (weight >= 0.999) for (const j of list) j.bone.quaternion.copy(j.q)
  else if (weight > 0.001) for (const j of list) j.bone.quaternion.slerp(j.q, weight)
}

/** Right hand always holds the wand; never layered on the clip's fingers. */
export function applyWandGrip(root: Object3D) {
  const rig = rigs.get(root)
  if (rig) applyJoints(rig.grip)
}

export function relaxLeftHand(root: Object3D, weight = 1) {
  const rig = rigs.get(root)
  if (rig) applyJoints(rig.leftRelaxed, weight)
}

type ArmSolve = { f: Vector3; n: Vector3 }

function solveLimb(limb: Limb, target: Vector3, pole: Vector3): ArmSolve {
  const s = charP(limb.upper, new Vector3())
  const dir = target.clone().sub(s)
  const full = limb.l1 + limb.l2
  const d = clamp(dir.length(), full * 0.22, full * 0.992)
  dir.normalize()
  const cosA = clamp((limb.l1 * limb.l1 + d * d - limb.l2 * limb.l2) / (2 * limb.l1 * d), -1, 1)
  const sinA = Math.sqrt(1 - cosA * cosA)
  const perp = pole.clone().addScaledVector(dir, -pole.dot(dir))
  if (perp.lengthSq() < 1e-6) perp.copy(Math.abs(dir.y) < 0.9 ? Y : Z).addScaledVector(dir, -(Math.abs(dir.y) < 0.9 ? dir.y : dir.z))
  perp.normalize()
  const elbow = s.clone().addScaledVector(dir, limb.l1 * cosA).addScaledVector(perp, limb.l1 * sinA)
  const end = s.clone().addScaledVector(dir, d)
  const du = elbow.clone().sub(s).normalize()
  const df = end.sub(elbow).normalize()
  const n = new Vector3().crossVectors(perp, dir).normalize()
  setCharQ(limb.upper, basisQ(du, n).multiply(limb.upperPre))
  setCharQ(limb.lower, basisQ(df, n).multiply(limb.lowerPre))
  return { f: df, n }
}

/** Point the wand along `aim`, thumb side kept on the forearm's neutral rotation. */
function aimWand(rig: Rig, arm: Limb, solve: ArmSolve, aim: Vector3) {
  const w = aim.clone().normalize()
  const thumb = new Vector3().crossVectors(solve.n, solve.f).normalize()
  const hq = basisQ(w, thumb).multiply(rig.handBasisInv)
  const fingers = rig.fingerDir.clone().applyQuaternion(hq)
  const bend = fingers.angleTo(solve.f)
  const limit = 0.9
  if (bend > limit) {
    const axis = new Vector3().crossVectors(fingers, solve.f)
    if (axis.lengthSq() > 1e-8) hq.premultiply(new Quaternion().setFromAxisAngle(axis.normalize(), bend - limit))
  }
  // Share the wrist roll with the forearm so the wrist skin does not wring.
  const fq = charQ(arm.lower, new Quaternion())
  const r = fq.clone().invert().multiply(hq).multiply(arm.endRest.clone().invert())
  const proj = r.x * arm.lowerAxis.x + r.y * arm.lowerAxis.y + r.z * arm.lowerAxis.z
  let twist = 2 * Math.atan2(proj, r.w)
  if (twist > Math.PI) twist -= 2 * Math.PI
  if (twist < -Math.PI) twist += 2 * Math.PI
  arm.lower.quaternion.multiply(new Quaternion().setFromAxisAngle(arm.lowerAxis, clamp(twist, -1.6, 1.6) * 0.5))
  setCharQ(arm.end, hq)
}

/** Scapula follows a high or forward reach so the deltoid stays seated. */
function liftClavicle(rig: Rig, clavicle: Object3D, arm: Limb, target: Vector3, side: 1 | -1) {
  const s = charP(arm.upper, new Vector3())
  const t = target.clone().sub(s)
  const reach = clamp(t.length() / (arm.l1 + arm.l2), 0, 1)
  t.normalize()
  const chest = charQ(rig.spine[2], new Quaternion())
  const up = Y.clone().applyQuaternion(chest)
  const fwd = Z.clone().applyQuaternion(chest)
  const across = new Vector3().crossVectors(up, fwd)
  const elev = clamp(t.dot(up), 0, 1) * reach
  const prot = clamp(t.dot(fwd), 0, 1) * 0.16 + clamp(t.dot(across) * side * -1, 0, 1) * 0.2
  const r = new Quaternion().setFromAxisAngle(up, -side * prot * reach)
  r.multiply(new Quaternion().setFromAxisAngle(fwd, side * elev * 0.34))
  rotChar(clavicle, r)
}

type FootBase = { ankle: Vector3; toe: Vector3; footQ: Quaternion; toeQ: Quaternion | null; pole: Vector3 }

function footBase(leg: Limb, toe: Object3D | null, side: 1 | -1): FootBase {
  const hip = charP(leg.upper, new Vector3())
  const knee = charP(leg.lower, new Vector3())
  const ankle = charP(leg.end, new Vector3())
  const line = ankle.clone().sub(hip).normalize()
  const pole = knee.sub(hip)
  pole.addScaledVector(line, -pole.dot(line))
  if (pole.length() < 0.015) pole.set(side * 0.12, 0, 1)
  pole.normalize().addScaledVector(Z, 0.45).normalize()
  const footQ = charQ(leg.end, new Quaternion())
  const toePos = toe ? charP(toe, new Vector3()) : ankle.clone().add(new Vector3(0, -0.06, 0.13))
  return { ankle, toe: toePos, footQ, toeQ: toe ? charQ(toe, new Quaternion()) : null, pole }
}

function plantLeg(leg: Limb, toe: Object3D | null, base: FootBase, step: Vector3) {
  const hip = charP(leg.upper, new Vector3())
  const ankle = base.ankle.clone().add(step)
  const ball = base.toe.clone().add(step)
  const max = (leg.l1 + leg.l2) * 0.992
  const footQ = base.footQ.clone()
  if (ankle.distanceTo(hip) > max) {
    // Leg ran out of length: roll onto the ball of the foot instead of sliding.
    const fwd = ball.clone().sub(ankle).setY(0)
    if (fwd.lengthSq() > 1e-6) {
      const axis = new Vector3().crossVectors(Y, fwd.normalize()).normalize()
      const arm = ankle.clone().sub(ball)
      const r = new Quaternion()
      for (let phi = 0.05; phi <= 1.15; phi += 0.05) {
        r.setFromAxisAngle(axis, phi)
        ankle.copy(arm).applyQuaternion(r).add(ball)
        if (ankle.distanceTo(hip) <= max) break
      }
      footQ.premultiply(r)
    }
  }
  solveLimb(leg, ankle, base.pole)
  setCharQ(leg.end, footQ)
  if (toe && base.toeQ) setCharQ(toe, base.toeQ)
}

type Key = {
  t: number
  /** Pose extreme: motion stops here, so the next move accelerates out of it. */
  hold?: boolean
  /** Wand hand, in arm lengths from the resting right shoulder. */
  hand?: V3
  /** Where the wand points. */
  aim?: V3
  /** Which way the elbow leans. */
  pole?: V3
  /** Empty hand, in arm lengths from the resting left shoulder. */
  off?: V3
  offPole?: V3
  /** Chest yaw (left +), pitch (forward +), roll (toward the right +). */
  torso?: V3
  /** Pelvis shift in metres: left, up, forward. */
  hips?: V3
  rFoot?: V3
  lFoot?: V3
}

const BASE0: Key = { t: 0 }
const BASE1: Key = { t: 1 }
/** On the way home the wand passes through a low forward guard, not past the hip. */
const GUARD: Key = { t: 0.84, hand: [-0.1, -0.58, 0.38], aim: [0, -0.12, 0.99], pole: [-0.25, -0.6, -0.8] }
const ELBOW_DOWN: V3 = [-0.55, -0.8, 0.05]
const OFF_POLE: V3 = [0.55, -0.7, -0.45]

/**
 * Timing follows the Hogwarts Legacy basic cast: about a third of the move
 * is a coiled wind-up, the strike crosses in a tenth of a second, then the
 * arm overshoots and settles back while the body recovers.
 */
const CASTS: Record<CastKind, Key[]> = {
  /** Backhand slash: wand drawn up to the left shoulder, cut across to the right. */
  ltr: [
    BASE0,
    { t: 0.15, hand: [0.1, -0.42, 0.5], aim: [0.2, 0.3, 0.92], pole: [-0.5, -0.7, 0.2] },
    {
      t: 0.3, hold: true,
      hand: [0.72, 0.26, 0.24], aim: [0.45, 0.62, -0.64], pole: [-0.15, -0.75, 0.65],
      off: [0.28, -0.72, -0.18],
      torso: [0.74, 0.06, -0.06], hips: [0.05, -0.05, 0.08],
    },
    {
      t: 0.44,
      hand: [-0.05, 0.1, 1.08], aim: [-0.12, 0.05, 1], pole: [-0.6, -0.75, 0.1],
      off: [0.45, -0.48, -0.45],
      torso: [-0.1, 0.1, 0], hips: [-0.02, -0.05, 0.1], rFoot: [-0.1, 0, -0.02],
    },
    {
      t: 0.57, hold: true,
      hand: [-0.8, -0.02, 0.6], aim: [-0.82, -0.05, 0.56], pole: [-0.6, -0.7, -0.4],
      off: [0.5, -0.42, -0.52],
      torso: [-0.6, 0.1, 0.05], hips: [-0.06, -0.05, 0.07], rFoot: [-0.16, 0, -0.04],
    },
    {
      t: 0.71,
      hand: [-0.52, -0.28, 0.62], aim: [-0.4, 0.12, 0.9], pole: [-0.6, -0.6, -0.5],
      off: [0.36, -0.62, -0.3],
      torso: [-0.28, 0.06, 0], hips: [-0.04, -0.04, 0.02], rFoot: [-0.16, 0, -0.04],
    },
    GUARD,
    BASE1,
  ],
  /** Forehand slash: wand cocked out to the right, whipped across to the left. */
  rtl: [
    BASE0,
    { t: 0.15, hand: [-0.42, -0.35, 0.3], aim: [-0.15, 0.35, 0.9], pole: [-0.6, -0.5, -0.6] },
    {
      t: 0.3, hold: true,
      hand: [-0.72, 0.3, -0.1], aim: [-0.5, 0.74, -0.45], pole: [-0.7, -0.45, -0.55],
      off: [-0.2, -0.15, 0.72], offPole: [0.5, -0.8, 0],
      torso: [-0.62, -0.04, 0.05], hips: [-0.03, -0.04, -0.05],
    },
    {
      t: 0.44,
      hand: [0.05, 0.12, 1.08], aim: [0.12, 0.05, 1], pole: [-0.6, -0.75, 0.1],
      off: [0.4, -0.5, -0.3],
      torso: [0.15, 0.12, 0], hips: [0.02, -0.08, 0.16], lFoot: [0.03, 0, 0.16],
    },
    {
      t: 0.57, hold: true,
      hand: [0.66, -0.5, 0.46], aim: [0.74, -0.46, 0.5], pole: [-0.5, -0.5, 0.6],
      off: [0.46, -0.45, -0.56],
      torso: [0.72, 0.24, -0.05], hips: [0.04, -0.09, 0.2], lFoot: [0.03, 0, 0.18],
    },
    {
      t: 0.71,
      hand: [0.4, -0.5, 0.55], aim: [0.4, 0, 0.92], pole: [-0.5, -0.6, 0.2],
      off: [0.3, -0.66, -0.3],
      torso: [0.34, 0.08, 0], hips: [0.03, -0.05, 0.12], lFoot: [0.03, 0, 0.18],
    },
    GUARD,
    BASE1,
  ],
  /** Thrust: wand cocked by the ear, then a lunge straight at the target. */
  point: [
    BASE0,
    { t: 0.15, hand: [-0.3, -0.22, 0.3], aim: [0, 0.45, 0.88], pole: [-0.7, -0.5, -0.5] },
    {
      t: 0.3, hold: true,
      hand: [-0.22, 0.34, -0.12], aim: [-0.1, 0.92, -0.36], pole: [-0.9, -0.1, -0.4],
      off: [-0.2, -0.05, 0.76], offPole: [0.5, -0.8, 0],
      torso: [-0.5, -0.1, 0.04], hips: [0, -0.03, -0.05],
    },
    {
      t: 0.43,
      hand: [0.12, 0.06, 1.2], aim: [0, 0, 1], pole: [-0.5, -0.85, 0],
      off: [0.3, -0.1, -0.9], offPole: [0.6, -0.6, -0.5],
      torso: [0.65, 0.2, 0], hips: [0.03, -0.09, 0.27], lFoot: [0.02, 0, 0.22],
    },
    {
      t: 0.57, hold: true,
      hand: [0.1, 0.12, 1.1], aim: [0, 0.2, 0.98], pole: [-0.5, -0.85, 0],
      off: [0.32, -0.15, -0.85], offPole: [0.6, -0.6, -0.5],
      torso: [0.6, 0.17, 0], hips: [0.03, -0.08, 0.24], lFoot: [0.02, 0, 0.22],
    },
    {
      t: 0.71,
      hand: [0, -0.1, 0.8], aim: [0, 0.25, 0.95], pole: [-0.5, -0.8, -0.2],
      off: [0.3, -0.5, -0.4],
      torso: [0.3, 0.08, 0], hips: [0.02, -0.05, 0.14], lFoot: [0.02, 0, 0.22],
    },
    GUARD,
    BASE1,
  ],
  /** Levioso: dip, scoop the wand up through the target line, finish overhead. */
  lift: [
    BASE0,
    {
      t: 0.32, hold: true,
      hand: [0.02, -0.82, 0.68], aim: [0, -0.62, 0.78], pole: [-0.5, -0.1, -0.85],
      off: [0.3, -0.62, 0.3],
      torso: [-0.22, 0.42, 0.05], hips: [0.02, -0.23, 0.08],
    },
    {
      t: 0.45,
      hand: [0, 0.1, 1.04], aim: [0, 0.45, 0.9], pole: [-0.6, -0.75, 0],
      off: [0.45, -0.6, -0.1],
      torso: [0, 0.05, 0], hips: [0.02, -0.05, 0.1],
    },
    {
      t: 0.56, hold: true,
      hand: [-0.12, 0.92, 0.3], aim: [0, 0.97, 0.25], pole: [-0.9, -0.1, 0.35],
      off: [0.55, -0.5, -0.3],
      torso: [0.12, -0.16, 0], hips: [0.02, 0.05, 0.1],
    },
    {
      t: 0.68,
      hand: [-0.1, 0.8, 0.38], aim: [0, 0.92, 0.4], pole: [-0.88, -0.2, 0.28],
      off: [0.48, -0.58, -0.22],
      torso: [0.08, -0.1, 0], hips: [0.01, 0.02, 0.07],
    },
    {
      t: 0.78,
      hand: [-0.1, 0.08, 0.62], aim: [0, 0.5, 0.87], pole: [-0.7, -0.6, -0.2],
      off: [0.36, -0.68, -0.1],
      torso: [0.02, 0.02, 0], hips: [0, -0.01, 0.03],
    },
    { ...GUARD, t: 0.87 },
    BASE1,
  ],
  /** Descendo: wand raised overhead, then chopped down with the whole trunk. */
  slam: [
    BASE0,
    { t: 0.17, hand: [-0.2, -0.16, 0.46], aim: [0, 0.5, 0.86], pole: [-0.7, -0.6, -0.2] },
    {
      t: 0.34, hold: true,
      hand: [-0.12, 0.95, 0], aim: [0, 0.85, -0.5], pole: [-0.9, -0.05, 0.3],
      off: [0, 0, 0.7], offPole: [0.5, -0.8, 0],
      torso: [-0.15, -0.18, 0], hips: [0, 0.045, -0.04],
    },
    {
      t: 0.48,
      hand: [0, 0.25, 1.06], aim: [0, -0.15, 1], pole: [-0.6, -0.75, 0],
      off: [0.4, -0.4, -0.4],
      torso: [0.15, 0.25, 0], hips: [0.02, -0.1, 0.16], lFoot: [0.02, 0, 0.16],
    },
    {
      t: 0.6, hold: true,
      hand: [0.08, -0.62, 0.72], aim: [0, -0.72, 0.7], pole: [-0.6, -0.3, -0.75],
      off: [0.45, -0.3, -0.6],
      torso: [0.3, 0.62, 0], hips: [0.03, -0.2, 0.24], lFoot: [0.02, 0, 0.18],
    },
    {
      t: 0.73,
      hand: [0, -0.6, 0.55], aim: [0, -0.3, 0.95], pole: [-0.55, -0.4, -0.7],
      off: [0.35, -0.6, -0.3],
      torso: [0.15, 0.25, 0], hips: [0.02, -0.1, 0.14], lFoot: [0.02, 0, 0.18],
    },
    GUARD,
    BASE1,
  ],
}

const ZERO: V3 = [0, 0, 0]

type Pick = (k: Key) => V3 | undefined

/** Hermite through the keys: Catmull-Rom tangents, zero at holds and at both ends. */
function sample(all: Key[], pick: Pick, base: V3, u: number, out: Vector3) {
  // A key only steers the channels it names; the rest pass straight through it.
  const keys = all.filter((k, n) => n === 0 || n === all.length - 1 || pick(k) !== undefined)
  const t = clamp(u, 0, 1)
  let i = 0
  while (i < keys.length - 2 && keys[i + 1].t <= t) i++
  const val = (n: number) => pick(keys[n]) ?? base
  const tangent = (n: number, axis: number) => {
    if (n === 0 || n === keys.length - 1 || keys[n].hold) return 0
    return (val(n + 1)[axis] - val(n - 1)[axis]) / (keys[n + 1].t - keys[n - 1].t)
  }
  const dt = keys[i + 1].t - keys[i].t
  const s = clamp((t - keys[i].t) / Math.max(1e-5, dt), 0, 1)
  const s2 = s * s
  const s3 = s2 * s
  const h00 = 2 * s3 - 3 * s2 + 1
  const h10 = s3 - 2 * s2 + s
  const h01 = -2 * s3 + 3 * s2
  const h11 = s3 - s2
  const a = val(i)
  const b = val(i + 1)
  const c = [0, 0, 0]
  for (let k = 0; k < 3; k++) {
    c[k] = h00 * a[k] + h10 * dt * tangent(i, k) + h01 * b[k] + h11 * dt * tangent(i + 1, k)
  }
  return out.set(c[0], c[1], c[2])
}

function basePole(limb: Limb, fallback: V3) {
  const s = charP(limb.upper, new Vector3())
  const e = charP(limb.lower, new Vector3())
  const h = charP(limb.end, new Vector3())
  const line = h.sub(s).normalize()
  const pole = e.sub(s)
  pole.addScaledVector(line, -pole.dot(line))
  if (pole.length() < 0.02) return fallback
  pole.normalize()
  return [pole.x, pole.y, pole.z] as V3
}

const pickHand: Pick = (k) => k.hand
const pickAim: Pick = (k) => k.aim
const pickPole: Pick = (k) => k.pole ?? (k.hand ? ELBOW_DOWN : undefined)
const pickOff: Pick = (k) => k.off
const pickOffPole: Pick = (k) => k.offPole ?? (k.off ? OFF_POLE : undefined)
const pickTorso: Pick = (k) => k.torso
const pickHips: Pick = (k) => k.hips
const pickRFoot: Pick = (k) => k.rFoot
const pickLFoot: Pick = (k) => k.lFoot

function stepLift(keys: Key[], pick: Pick, u: number, step: Vector3) {
  const before = sample(keys, pick, ZERO, u - 0.02, new Vector3())
  const speed = Math.hypot(step.x - before.x, step.z - before.z) / 0.02
  step.y += Math.min(0.07, speed * 0.03)
}

/**
 * Pose one cast at normalised time `u`. The clip pose already on the bones
 * is the start and end of every channel, so entering and leaving are seamless
 * from idle, from a walk cycle and from the crouch alike.
 */
export function poseWandCast(root: Object3D, kind: CastKind, u: number, stance: CastStance, plantLegs: boolean) {
  const rig = rigs.get(root)
  if (!rig) return
  begin(root)
  const keys = CASTS[kind]
  const L = rig.armLen
  const legs = stance === 'stand' && plantLegs
  for (let i = 0; i < rig.solved.length; i++) rig.base[i].copy(rig.solved[i].quaternion)
  const hipsBasePos = rig.hips.position.clone()

  const chest = charP(rig.spine[2], new Vector3())
  const sx: -1 | 1 = rig.side === 'Left' ? -1 : 1
  const wandArm = sx < 0 ? rig.lArm : rig.rArm
  const offArm = sx < 0 ? rig.rArm : rig.lArm
  const wandSh = sx < 0 ? rig.lShoulder : rig.rShoulder
  const offSh = sx < 0 ? rig.rShoulder : rig.lShoulder
  const rHome = chest.clone().add(wandArm.home)
  const lHome = chest.clone().add(offArm.home)
  const toUnits = (p: Vector3, home: Vector3): V3 => [(p.x - home.x) / L, (p.y - home.y) / L, (p.z - home.z) / L]
  const handBase = toUnits(charP(wandArm.end, new Vector3()), rHome)
  const offBase = toUnits(charP(offArm.end, new Vector3()), lHome)
  const aimV = rig.wandDir.clone().applyQuaternion(charQ(wandArm.end, new Quaternion()))
  const aimBase: V3 = [aimV.x, aimV.y, aimV.z]
  const poleBase = basePole(wandArm, ELBOW_DOWN)
  const offPoleBase = basePole(offArm, OFF_POLE)
  const neckBase = charQ(rig.neck, new Quaternion())
  const headBase = charQ(rig.head, new Quaternion())
  const rFootBase = legs ? footBase(rig.rLeg, rig.rToe, -1) : null
  const lFootBase = legs ? footBase(rig.lLeg, rig.lToe, 1) : null

  // The body leads, the hand follows, the wand tip arrives last.
  const torso = sample(keys, pickTorso, ZERO, u + 0.03, new Vector3())
  const hipsOff = sample(keys, pickHips, ZERO, u + 0.04, new Vector3())
  const hand = sample(keys, pickHand, handBase, u, new Vector3())
  const aim = sample(keys, pickAim, aimBase, u - 0.018, new Vector3())
  const pole = sample(keys, pickPole, poleBase, u, new Vector3())
  const off = sample(keys, pickOff, offBase, u + 0.012, new Vector3())
  const offPole = sample(keys, pickOffPole, offPoleBase, u + 0.012, new Vector3())

  if (stance === 'walk') torso.multiplyScalar(0.85)
  if (stance === 'crouch') {
    torso.set(torso.x * 0.75, torso.y * 0.4, torso.z * 0.75)
    // Kneeling: the floor is close and the trunk is already folded forward.
    const fold = (base: V3, v: Vector3) => {
      const dy = v.y - base[1]
      v.y = base[1] + (dy < 0 ? dy * 0.35 : dy * 0.9)
    }
    fold(handBase, hand)
    fold(offBase, off)
  }

  const hipShare = legs ? 0.25 : 0
  const e = new Euler()
  const part = (share: number) =>
    new Quaternion().setFromEuler(e.set(torso.y * share, torso.x * share, torso.z * share, 'YXZ'))

  if (legs && rFootBase && lFootBase) {
    const p = charP(rig.hips, new Vector3()).add(hipsOff)
    p.applyMatrix4(root.matrixWorld)
    if (rig.hips.parent) rig.hips.parent.worldToLocal(p)
    rig.hips.position.copy(p)
    rotChar(rig.hips, part(hipShare))
    const rStep = sample(keys, pickRFoot, ZERO, u + 0.05, new Vector3())
    const lStep = sample(keys, pickLFoot, ZERO, u + 0.05, new Vector3())
    stepLift(keys, pickRFoot, u + 0.05, rStep)
    stepLift(keys, pickLFoot, u + 0.05, lStep)
    plantLeg(rig.rLeg, rig.rToe, rFootBase, rStep)
    plantLeg(rig.lLeg, rig.lToe, lFootBase, lStep)
  } else {
    hipsOff.set(0, 0, 0)
  }

  const spineShare = (1 - hipShare) / 3
  for (const s of rig.spine) rotChar(s, part(spineShare))

  // Eyes stay on the target while the shoulders turn under them.
  setCharQ(rig.neck, charQ(rig.neck, new Quaternion()).slerp(neckBase, 0.45))
  setCharQ(rig.head, charQ(rig.head, new Quaternion()).slerp(headBase, 0.78))

  if (sx < 0) {
    hand.x *= -1
    aim.x *= -1
    pole.x *= -1
    off.x *= -1
    offPole.x *= -1
    torso.x *= -1
    hipsOff.x *= -1
  }

  const handTarget = rHome.clone().add(hipsOff).addScaledVector(hand, L)
  liftClavicle(rig, wandSh, wandArm, handTarget, sx < 0 ? 1 : -1)
  const rSolve = solveLimb(wandArm, handTarget, pole)
  aimWand(rig, wandArm, rSolve, aim)

  const offTarget = lHome.clone().add(hipsOff).addScaledVector(off, L)
  liftClavicle(rig, offSh, offArm, offTarget, sx)
  solveLimb(offArm, offTarget, offPole)
  offArm.end.quaternion.copy(offArm.endRest)

  const w = smooth(u / 0.1) * smooth((1 - u) / 0.14)
  if (w < 0.999) {
    for (let i = 0; i < rig.solved.length; i++) {
      const b = rig.solved[i]
      const solved = b.quaternion.clone()
      b.quaternion.copy(rig.base[i]).slerp(solved, w)
    }
    rig.hips.position.lerpVectors(hipsBasePos, rig.hips.position, w)
  }
  applyJoints(rig.leftOpen, w)
}

/**
 * Crouch ready: wand held forward over the lead knee, empty hand resting
 * low. Replaces the clip's two-handed carry outright.
 */
export function poseCrouchArms(root: Object3D) {
  const rig = rigs.get(root)
  if (!rig) return
  begin(root)
  const L = rig.armLen
  const sx: -1 | 1 = rig.side === 'Left' ? -1 : 1
  const wandArm = sx < 0 ? rig.lArm : rig.rArm
  const offArm = sx < 0 ? rig.rArm : rig.lArm
  const chest = charP(rig.spine[2], new Vector3())
  const handTarget = chest.clone().add(wandArm.home).addScaledVector(vec([0.02 * sx, -0.5, 0.62]), L)
  const rSolve = solveLimb(wandArm, handTarget, vec([-0.55 * sx, -0.45, -0.7]))
  aimWand(rig, wandArm, rSolve, vec([0.05 * sx, 0.3, 0.95]))
  const offTarget = chest.clone().add(offArm.home).addScaledVector(vec([0.2 * sx, -0.86, 0.2]), L)
  solveLimb(offArm, offTarget, vec([0.5 * sx, -0.2, -0.85]))
  offArm.end.quaternion.copy(offArm.endRest)
  applyJoints(rig.leftRelaxed)
}

const _capA = new Vector3()
const _capB = new Vector3()
const _capC = new Vector3()
const _capD = new Vector3()
const _sample = new Vector3()
const _push = new Vector3()
const _axis = new Vector3()
const _turn = new Quaternion()

function segmentClosest(p: Vector3, a: Vector3, b: Vector3, out: Vector3) {
  _capD.subVectors(b, a)
  const len2 = Math.max(1e-8, _capD.lengthSq())
  const t = clamp(_capC.copy(p).sub(a).dot(_capD) / len2, 0, 1)
  return out.copy(a).addScaledVector(_capD, t)
}

/** How far `p` sits inside a capsule, and the way back out. */
function capsulePush(p: Vector3, a: Vector3, b: Vector3, radius: number, best: { depth: number }) {
  segmentClosest(p, a, b, _capC)
  const depth = radius - p.distanceTo(_capC)
  if (depth <= best.depth) return
  _push.subVectors(p, _capC)
  if (_push.lengthSq() < 1e-8) _push.set(0, 0, 1)
  else _push.normalize()
  best.depth = depth
}

/**
 * The shaft is parented to the fist, so a walk swing or a wide cast can
 * spear the coat and the trunk. Nudge the arm until every sample along
 * the shaft is outside the body.
 */
export function keepWandClear(root: Object3D) {
  const rig = rigs.get(root)
  const wand = root.getObjectByName('Wand')
  if (!rig || !wand) return
  const worn = (root.userData.wwWorn ?? {}) as { robes?: boolean; outfit?: boolean }
  const bulk = worn.robes ? 0.12 : worn.outfit ? 0.06 : 0.015
  const torsoR = 0.15 + bulk
  const legR = 0.09 + bulk * 0.65
  const outward = rig.side === 'Left' ? 1 : -1
  const arm = rig.side === 'Left' ? rig.lArm : rig.rArm
  const offLeg = rig.side === 'Left' ? rig.rLeg : rig.lLeg
  const nearLeg = rig.side === 'Left' ? rig.lLeg : rig.rLeg
  const best = { depth: 0 }

  const hit = (p: Vector3, ax: number, ay: number, az: number, bx: number, by: number, bz: number, radius: number) => {
    capsulePush(p, _capA.set(ax, ay, az), _capB.set(bx, by, bz), radius, best)
  }

  for (let step = 0; step < 6; step++) {
    root.updateMatrixWorld(true)
    begin(root)
    const hips = charP(rig.hips, _capA)
    const hx = hips.x
    const hy = hips.y
    const hz = hips.z
    const chest = charP(rig.spine[2], _capA)
    const cx = chest.x
    const cy = chest.y
    const cz = chest.z
    const head = charP(rig.head, _capA)
    const headX = head.x
    const headY = head.y
    const headZ = head.z
    const nearHip = charP(nearLeg.upper, _capA)
    const nax = nearHip.x
    const nay = nearHip.y
    const naz = nearHip.z
    const nearKnee = charP(nearLeg.lower, _capA)
    const nkx = nearKnee.x
    const nky = nearKnee.y
    const nkz = nearKnee.z
    const offHip = charP(offLeg.upper, _capA)
    const oax = offHip.x
    const oay = offHip.y
    const oaz = offHip.z
    const offKnee = charP(offLeg.lower, _capA)
    const okx = offKnee.x
    const oky = offKnee.y
    const okz = offKnee.z
    const grip = charP(arm.end, _capA)
    const gx = grip.x
    const gy = grip.y
    const gz = grip.z
    best.depth = 0
    let tipX = gx
    let tipY = gy
    let tipZ = gz

    // Shaft is a 0.30 cylinder on local +Y, tip just past 0.16. Stay on the stick.
    for (const s of [-0.1, -0.02, 0.05, 0.1, 0.14, 0.17]) {
      _sample.set(0, s, 0).applyMatrix4(wand.matrixWorld).applyMatrix4(_rootInv)
      const dx = _sample.x - gx
      const dy = _sample.y - gy
      const dz = _sample.z - gz
      if (dx * dx + dy * dy + dz * dz < 0.07 * 0.07) continue
      tipX = _sample.x
      tipY = _sample.y
      tipZ = _sample.z
      hit(_sample, hx, hy - 0.48, hz, cx, cy + 0.06, cz, torsoR)
      hit(_sample, headX, headY, headZ, headX, headY, headZ, 0.12)
      hit(_sample, nax, nay, naz, nkx, nky, nkz, legR)
      hit(_sample, oax, oay, oaz, okx, oky, okz, legR)
    }
    if (best.depth < 0.016) return

    if (_push.z < 0 && tipZ < hz) _push.z = Math.min(_push.z, -0.35)
    else _push.z = Math.max(_push.z, 0.35)
    if (_push.x * outward < 0) _push.x = outward * 0.2
    _push.normalize()
    _capD.set(tipX - gx, tipY - gy, tipZ - gz)
    _axis.crossVectors(_capD, _push)
    if (_axis.lengthSq() < 1e-8) _axis.set(0, 1, 0)
    else _axis.normalize()
    const turn = Math.min(0.22, best.depth * 3.2)
    rotChar(arm.end, _turn.setFromAxisAngle(_axis, turn))
    if (best.depth > 0.02) rotChar(arm.lower, _turn.setFromAxisAngle(_axis, turn * 0.75))
    if (best.depth > 0.045) rotChar(arm.upper, _turn.setFromAxisAngle(_axis, turn * 0.45))
  }
}

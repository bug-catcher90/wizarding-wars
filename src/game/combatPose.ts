import type { Object3D } from 'three'
import type { Actor } from './engine'

export type BoneMap = {
  hips: Object3D | null
  spine: Object3D | null
  spine1: Object3D | null
  spine2: Object3D | null
  neck: Object3D | null
  head: Object3D | null
  leftArm: Object3D | null
  rightArm: Object3D | null
  leftFore: Object3D | null
  rightFore: Object3D | null
  leftUpLeg: Object3D | null
  rightUpLeg: Object3D | null
  leftLeg: Object3D | null
  rightLeg: Object3D | null
}

function add(o: Object3D | null, x: number, y: number, z: number) {
  if (!o) return
  o.rotation.x += x
  o.rotation.y += y
  o.rotation.z += z
}

function pulse(t: number) {
  return Math.sin(Math.min(1, Math.max(0, t)) * Math.PI)
}

/** Quiet standing: chest breath only. Legs stay on the clip. */
export function applyIdleStance(bones: BoneMap, time: number) {
  const breath = Math.sin(time * 1.15) * 0.018
  add(bones.spine, breath * 0.3, 0, 0)
  add(bones.spine2, breath * 0.18, 0, 0)
}

/** Overlay after the clip mixer. Walk/run should not call this. */
export function applyCombatPose(bones: BoneMap, actor: Actor, now: number) {
  const dur = Math.max(0.08, actor.actionUntil - actor.actionStart)
  const t = actor.actionUntil > now ? Math.min(1, (now - actor.actionStart) / dur) : 1
  const p = pulse(t)
  const style = actor.castStyle

  switch (actor.action) {
    case 'cast':
    case 'combo':
      poseCast(bones, style, t, p)
      break
    case 'block':
      poseBlock(bones)
      break
    case 'duck':
      poseDuck(bones)
      break
    case 'jump':
      poseJump(bones, t)
      break
    case 'dodge':
      poseDodge(bones, t)
      break
    case 'hitHigh':
      poseHitHigh(bones, p)
      break
    case 'hitLow':
      poseHitLow(bones, p)
      break
    case 'hitHeavy':
    case 'dead':
      poseHitHeavy(bones, actor.action === 'dead' ? 1 : t)
      break
    default:
      break
  }
}

/** Arms and a little spine only — never hips or legs. */
function poseCast(bones: BoneMap, style: number, t: number, p: number) {
  const wind = Math.min(1, t / 0.32)
  const release = t < 0.32 ? 0 : Math.min(1, (t - 0.32) / 0.68)

  if (style === 0) {
    add(bones.rightArm, -0.32 * wind, 0.18 * wind, -1.35 * wind - 0.28 * release)
    add(bones.rightFore, 0.08 * wind, 0.28 * wind, -0.35 * release)
    add(bones.leftArm, 0.08 * p, -0.08 * p, 0.28 * p)
    add(bones.spine2, -0.06 * p, 0, 0)
  } else if (style === 1) {
    const sweep = -0.55 + 1.1 * t
    add(bones.rightArm, 0.18, sweep, -0.85)
    add(bones.rightFore, 0.06, 0.45 * p, 0.18)
    add(bones.spine1, 0, sweep * 0.12, 0)
    add(bones.leftArm, 0.06, -0.35 * p, 0.22)
  } else {
    add(bones.rightArm, -0.7 * wind - 0.22 * release, 0.18 * wind, -0.32 * wind)
    add(bones.rightFore, 0.04, 0.12, 0.45 * release)
    add(bones.spine2, 0.16 * release, 0, 0)
    add(bones.leftArm, 0.08, -0.1, 0.28 * p)
  }
}

function poseBlock(bones: BoneMap) {
  add(bones.rightArm, 0.22, 0.55, -1.05)
  add(bones.rightFore, 0.08, 0.65, 0.32)
  add(bones.leftArm, 0.16, -0.55, 0.85)
  add(bones.leftFore, 0, -0.28, 0.18)
  add(bones.spine2, 0.12, 0, 0)
}

function poseDuck(bones: BoneMap) {
  add(bones.spine, 0.28, 0, 0)
  add(bones.spine2, 0.18, 0, 0)
  add(bones.leftUpLeg, -0.55, 0, 0.1)
  add(bones.rightUpLeg, -0.55, 0, -0.1)
  add(bones.leftLeg, 0.65, 0, 0)
  add(bones.rightLeg, 0.65, 0, 0)
}

function poseJump(bones: BoneMap, t: number) {
  const up = t < 0.4 ? t / 0.4 : 1 - (t - 0.4) / 0.6
  add(bones.spine2, -0.1 * up, 0, 0)
  add(bones.leftUpLeg, -0.45 * up, 0, 0.08)
  add(bones.rightUpLeg, -0.4 * up, 0, -0.08)
  add(bones.leftLeg, 0.55 * up, 0, 0)
  add(bones.rightLeg, 0.5 * up, 0, 0)
  add(bones.rightArm, -0.35 * up, 0.15, -0.22 * up)
  add(bones.leftArm, -0.3 * up, -0.12, 0.2 * up)
}

function poseDodge(bones: BoneMap, t: number) {
  const p = pulse(t)
  add(bones.spine2, -0.12 * p, 0.18 * p, 0)
  add(bones.rightArm, 0, 0.28, -0.45 * p)
}

function poseHitHigh(bones: BoneMap, p: number) {
  add(bones.spine2, -0.22 * p, 0.1 * p, 0)
  add(bones.rightArm, 0.25 * p, 0.28 * p, 0.15 * p)
  add(bones.leftArm, 0.2 * p, -0.28 * p, -0.15 * p)
}

function poseHitLow(bones: BoneMap, p: number) {
  add(bones.spine, 0.18 * p, 0, 0)
  add(bones.spine2, 0.1 * p, 0, 0)
  add(bones.leftArm, 0.1 * p, 0, 0.22 * p)
  add(bones.rightArm, 0.08 * p, 0, -0.18 * p)
}

function poseHitHeavy(bones: BoneMap, t: number) {
  const p = Math.min(1, t)
  add(bones.spine, 0.35 * p, 0, 0)
  add(bones.leftArm, 0.32 * p, -0.22 * p, 0.18 * p)
  add(bones.rightArm, 0.25 * p, 0.28 * p, -0.18 * p)
}

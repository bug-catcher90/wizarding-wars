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

/** Quiet standing: breath and a slow weight shift, no head bob. */
export function applyIdleStance(bones: BoneMap, time: number) {
  const breath = Math.sin(time * 1.22) * 0.032
  const shift = Math.sin(time * 0.52) * 0.038
  add(bones.spine, breath * 0.4, 0, 0)
  add(bones.spine1, breath * 0.22, shift * 0.2, 0)
  add(bones.spine2, breath * 0.18, shift * 0.15, 0)
  add(bones.hips, 0, shift * 0.4, 0)
  add(bones.leftArm, 0.05 + breath * 0.06, 0, 0.05)
  add(bones.rightArm, 0.05 + breath * 0.06, 0, -0.05)
  add(bones.leftUpLeg, shift * 0.12, 0, 0.04)
  add(bones.rightUpLeg, -shift * 0.12, 0, -0.04)
}

/** Mixamo overlay applied after the clip mixer each frame. */
export function applyCombatPose(bones: BoneMap, actor: Actor, now: number) {
  const dur = Math.max(0.08, actor.actionUntil - actor.actionStart)
  const t = actor.actionUntil > now ? Math.min(1, (now - actor.actionStart) / dur) : 1
  const p = pulse(t)
  const style = actor.castStyle
  const combo = actor.combo

  switch (actor.action) {
    case 'cast':
    case 'combo':
      poseCast(bones, style, t, p, combo, actor.action === 'combo')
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
      poseHitHeavy(bones, t)
      break
    case 'dead':
      poseHitHeavy(bones, 1)
      break
    default:
      break
  }
}

function poseCast(bones: BoneMap, style: number, t: number, p: number, combo: number, chaining: boolean) {
  const wind = Math.min(1, t / 0.32)
  const release = t < 0.32 ? 0 : Math.min(1, (t - 0.32) / 0.68)
  const flourish = chaining ? 0.7 + combo * 0.14 : 0.22
  add(bones.hips, 0, Math.sin(t * Math.PI) * flourish * (style === 1 ? 1.15 : 0.45), 0)
  add(bones.spine2, -0.18 * p, Math.sin(t * Math.PI * 2) * 0.22 * (chaining ? combo : 1), 0)

  if (style === 0) {
    // Overhead arc — wand rises past the crown, then slams down.
    add(bones.rightArm, -0.55 * wind, 0.45 * wind, -2.55 * wind - 0.55 * release)
    add(bones.rightFore, 0.15 * wind, 0.55 * wind, -0.85 * release)
    add(bones.leftArm, 0.2 * p, -0.25 * p, 0.85 * p)
    add(bones.spine, -0.55 * release, 0, 0)
    add(bones.head, 0.15 * wind - 0.25 * release, 0, 0)
  } else if (style === 1) {
    // Side lash — wide horizontal sweep across the body.
    const sweep = -1.35 + 2.7 * t
    add(bones.rightArm, 0.35, sweep, -1.35)
    add(bones.rightFore, 0.1, 1.05 * p, 0.35)
    add(bones.spine1, 0, sweep * 0.42, 0.12)
    add(bones.leftArm, 0.1, -0.85 * p, 0.55)
    add(bones.hips, 0, sweep * 0.18, 0)
  } else {
    // Forward thrust — stab with the wand, shoulder leading.
    add(bones.rightArm, -1.15 * wind - 0.45 * release, 0.35 * wind, -0.55 * wind)
    add(bones.rightFore, 0.05, 0.2, 0.95 * release)
    add(bones.spine2, 0.42 * release, 0, 0)
    add(bones.leftArm, 0.15, -0.2, 0.7 * p)
    add(bones.head, 0.12 * release, 0, 0)
  }

  if (chaining && combo >= 2) {
    add(bones.rightArm, 0, 0.55 * Math.sin(t * Math.PI * 3 + combo), -0.35)
    add(bones.hips, 0.08, 0.65 * Math.sin(t * Math.PI * 2), 0.12 * p)
    add(bones.spine, -0.12 * p, 0.2 * Math.sin(t * Math.PI * 4), 0)
    add(bones.leftUpLeg, -0.25 * p, 0, 0.12)
    add(bones.rightUpLeg, 0.12 * p, 0, -0.1)
  }
}

function poseBlock(bones: BoneMap) {
  add(bones.rightArm, 0.35, 0.85, -1.45)
  add(bones.rightFore, 0.1, 1.05, 0.55)
  add(bones.leftArm, 0.25, -0.95, 1.25)
  add(bones.leftFore, 0, -0.55, 0.35)
  add(bones.spine2, 0.22, 0, 0)
  add(bones.hips, 0.12, 0, 0)
  add(bones.head, -0.08, 0.12, 0)
  add(bones.neck, 0.08, 0, 0)
}

function poseDuck(bones: BoneMap) {
  add(bones.hips, 0.72, 0, 0)
  add(bones.spine, 0.42, 0, 0)
  add(bones.spine2, 0.28, 0, 0)
  add(bones.head, 0.18, 0, 0)
  add(bones.leftUpLeg, -0.95, 0, 0.22)
  add(bones.rightUpLeg, -0.95, 0, -0.22)
  add(bones.leftLeg, 1.15, 0, 0)
  add(bones.rightLeg, 1.15, 0, 0)
  add(bones.rightArm, 0.15, 0.35, -0.55)
  add(bones.leftArm, 0.12, -0.25, 0.4)
}

function poseJump(bones: BoneMap, t: number) {
  const up = t < 0.4 ? t / 0.4 : 1 - (t - 0.4) / 0.6
  add(bones.hips, -0.22 * up, 0, 0)
  add(bones.leftUpLeg, -0.95 * up, 0, 0.18)
  add(bones.rightUpLeg, -0.8 * up, 0, -0.18)
  add(bones.leftLeg, 1.15 * up, 0, 0)
  add(bones.rightLeg, 1.0 * up, 0, 0)
  add(bones.rightArm, -0.85 * up, 0.35, -0.55 * up)
  add(bones.leftArm, -0.75 * up, -0.3, 0.5 * up)
  add(bones.spine2, -0.18 * up, 0, 0)
}

function poseDodge(bones: BoneMap, t: number) {
  const p = pulse(t)
  add(bones.hips, 0.32 * p, 1.05 * p, 0.22 * p)
  add(bones.spine2, -0.28 * p, 0.45 * p, 0)
  add(bones.rightArm, 0, 0.55, -0.95 * p)
  add(bones.head, 0, 0.25 * p, 0)
}

function poseHitHigh(bones: BoneMap, p: number) {
  add(bones.head, -0.22 * p, 0.12 * p, 0.04 * p)
  add(bones.neck, -0.12 * p, 0.04 * p, 0)
  add(bones.spine2, -0.48 * p, 0.22 * p, 0)
  add(bones.rightArm, 0.55 * p, 0.65 * p, 0.35 * p)
  add(bones.leftArm, 0.45 * p, -0.65 * p, -0.35 * p)
  add(bones.hips, -0.08 * p, 0.12 * p, 0)
}

function poseHitLow(bones: BoneMap, p: number) {
  add(bones.hips, 0.7 * p, 0, 0.08 * p)
  add(bones.spine, 0.38 * p, 0, 0)
  add(bones.spine2, 0.22 * p, 0, 0)
  add(bones.head, 0.28 * p, 0, 0)
  add(bones.leftUpLeg, -0.55 * p, 0, 0.16)
  add(bones.rightUpLeg, -0.48 * p, 0, -0.16)
  add(bones.leftArm, 0.2 * p, 0, 0.55 * p)
  add(bones.rightArm, 0.15 * p, 0, -0.4 * p)
}

function poseHitHeavy(bones: BoneMap, t: number) {
  const p = Math.min(1, t)
  add(bones.hips, 1.25 * p, 0.35 * p, 0.22 * p)
  add(bones.spine, 0.75 * p, 0, 0)
  add(bones.head, 0.45 * p, 0.15 * p, 0)
  add(bones.leftArm, 0.7 * p, -0.55 * p, 0.45 * p)
  add(bones.rightArm, 0.55 * p, 0.65 * p, -0.45 * p)
  add(bones.leftUpLeg, 0.25 * p, 0, 0.2)
  add(bones.rightUpLeg, 0.15 * p, 0, -0.2)
}

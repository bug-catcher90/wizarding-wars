import { BALANCE } from '../data/balance'
import { shotBlocked } from '../data/map'

/** Matches the perspective camera in GameCanvas. The rig keeps this much air in front of the lens. */
export const CAMERA_NEAR = 0.08

export function pullCamera(opts: {
  x: number
  z: number
  eye: number
  yaw: number
  pitch: number
  duel?: boolean
}) {
  const aimY = opts.eye - 0.12
  const yaw = opts.yaw
  const pitch = opts.pitch
  const vx = Math.sin(yaw) * Math.cos(pitch)
  const vy = Math.sin(pitch)
  const vz = Math.cos(yaw) * Math.cos(pitch)
  const near = CAMERA_NEAR
  const clear = (cx: number, cy: number, cz: number) => {
    const rx = Math.cos(yaw)
    const rz = -Math.sin(yaw)
    const samples: Array<[number, number, number]> = [
      [cx, cy, cz],
      [cx + rx * near, cy, cz + rz * near],
      [cx - rx * near, cy, cz - rz * near],
      [cx + vx * near, cy + vy * near, cz + vz * near],
    ]
    for (const t of [0.35, 0.65]) {
      samples.push([opts.x + (cx - opts.x) * t, opts.eye + (cy - opts.eye) * t, opts.z + (cz - opts.z) * t])
    }
    return samples.every(([sx, sy, sz]) => !shotBlocked(sx, sz, sy))
  }
  const baseShoulder = opts.duel ? 0.82 : 0.48
  for (let dist = opts.duel ? 3.55 : 4.15; dist >= 0.85; dist -= 0.18) {
    for (const shMul of [1, 0.45, 0]) {
      const shoulder = baseShoulder * shMul
      const cx = opts.x - vx * dist + Math.cos(yaw) * shoulder
      const cy = Math.max(0.35, aimY - vy * dist)
      const cz = opts.z - vz * dist - Math.sin(yaw) * shoulder
      if (clear(cx, cy, cz)) return { x: cx, y: cy, z: cz, clear: true as const }
    }
  }
  return { x: opts.x, y: opts.eye, z: opts.z, clear: false as const }
}

export function standEye(feet: number, crouch = 0, bob = 0) {
  return BALANCE.body.eye + (BALANCE.body.crouchEye - BALANCE.body.eye) * crouch + feet + bob
}

import { BALANCE } from '../data/balance'
import { cameraBlocked, sweepCamera } from '../data/map'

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
    const side = 0.1
    const samples: Array<[number, number, number]> = [
      [cx, cy, cz],
      [cx + rx * side, cy, cz + rz * side],
      [cx - rx * side, cy, cz - rz * side],
      [cx, cy + 0.12, cz],
      [cx, cy - 0.06, cz],
      [cx + vx * near, cy + vy * near, cz + vz * near],
    ]
    for (const [sx, sy, sz] of samples) {
      if (cameraBlocked(sx, sz, sy)) return false
    }
    // A point sample can sit in a gap while the lens line has already crossed a jamb or a pane.
    const hit = sweepCamera(opts.x, opts.eye, opts.z, cx, cy, cz)
    return hit == null || hit.t > 0.97
  }
  const baseShoulder = opts.duel ? 0.82 : 0.48
  for (let dist = opts.duel ? 3.55 : 4.15; dist >= 0.52; dist -= 0.12) {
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

/** Move the lens toward a clear target. A blocked segment snaps instead of crossing the solid. */
export function stepCamera(
  from: { x: number; y: number; z: number },
  to: { x: number; y: number; z: number },
  alpha = 0.28,
) {
  const hit = sweepCamera(from.x, from.y, from.z, to.x, to.y, to.z)
  const x = from.x + (to.x - from.x) * alpha
  const y = from.y + (to.y - from.y) * alpha
  const z = from.z + (to.z - from.z) * alpha
  if ((hit && hit.t < 0.96) || cameraBlocked(x, z, y)) return { x: to.x, y: to.y, z: to.z, snapped: true as const }
  return { x, y, z, snapped: false as const }
}

export function standEye(feet: number, crouch = 0, bob = 0) {
  return BALANCE.body.eye + (BALANCE.body.crouchEye - BALANCE.body.eye) * crouch + feet + bob
}

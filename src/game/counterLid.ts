/** Counter lid at the south end of the wand-shop counter. Closed, it blocks the passage. */

export const COUNTER_LID = {
  x: -3.41,
  z: 15.82,
  w: 0.92,
  d: 0.62,
  base: 0.02,
  h: 1.08,
  hingeX: -3.41,
  hingeY: 1.02,
  hingeZ: 15.51,
}

let open = false
let angle = 0

export function counterLidOpen() {
  return open
}

export function counterLidAngle() {
  return angle
}

export function setCounterLidOpen(next: boolean) {
  open = next
}

export function toggleCounterLid() {
  open = !open
  return open
}

export function resetCounterLid() {
  open = false
  angle = 0
}

export function tickCounterLid(dt: number) {
  const target = open ? -1.52 : 0
  const step = dt * 3.2
  if (angle < target) angle = Math.min(target, angle + step)
  else if (angle > target) angle = Math.max(target, angle - step)
}

export function nearCounterLid(x: number, z: number) {
  return Math.hypot(x - COUNTER_LID.x, z - COUNTER_LID.z) < 1.7
}

export function pushOutOfCounterLid(x: number, z: number, r: number, feet: number, body: number) {
  if (open || angle < -0.35) return { x, z, hit: false }
  if (body < COUNTER_LID.base || feet > COUNTER_LID.base + COUNTER_LID.h) return { x, z, hit: false }
  const hx = COUNTER_LID.w * 0.5 + r
  const hz = COUNTER_LID.d * 0.5 + r
  const dx = x - COUNTER_LID.x
  const dz = z - COUNTER_LID.z
  if (Math.abs(dx) >= hx || Math.abs(dz) >= hz) return { x, z, hit: false }
  const px = hx - Math.abs(dx)
  const pz = hz - Math.abs(dz)
  if (px < pz) return { x: x + (dx >= 0 ? px : -px), z, hit: true }
  return { x, z: z + (dz >= 0 ? pz : -pz), hit: true }
}

export function counterLidBlocks(x: number, y: number, z: number) {
  if (open || angle < -0.35) return false
  if (y < COUNTER_LID.base || y > COUNTER_LID.base + COUNTER_LID.h) return false
  return Math.abs(x - COUNTER_LID.x) < COUNTER_LID.w * 0.5 && Math.abs(z - COUNTER_LID.z) < COUNTER_LID.d * 0.5
}

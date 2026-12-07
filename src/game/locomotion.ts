import { BALANCE } from '../data/balance'

export type Stance = 'walk' | 'sprint' | 'crouch' | 'aim'

const move = () => BALANCE.move
const jump = () => BALANCE.jump

export function jumpSpeed(apex: number = jump().apex, gravity: number = jump().gravity) {
  return Math.sqrt(2 * gravity * apex)
}

export function galeLaunch() {
  const gravity = BALANCE.jump.gravity
  const vy = jumpSpeed(BALANCE.spells.gale.apex, gravity)
  const flight = (2 * vy) / gravity
  return { vy, flight, vx: BALANCE.spells.gale.distance / flight }
}

/** Diagonal input is normalized. Backward is 85% of the stance speed. Sideways stays full. */
export function targetVelocity(forward: number, strafe: number, stance: Stance, charging = false) {
  const len = Math.hypot(forward, strafe)
  if (len < 0.05) return { x: 0, z: 0, speed: 0 }
  const f = forward / len
  const s = strafe / len
  const back = f < 0 ? move().back : 1
  let speed = move()[stance] * Math.hypot(f * back, s * move().side)
  if (charging) speed *= move().chargeMove
  return { x: (f * back) / Math.hypot(f * back, s) * speed, z: (s * move().side) / Math.hypot(f * back, s) * speed, speed }
}

export function integrateVelocity(vx: number, vz: number, tx: number, tz: number, dt: number, grounded: boolean) {
  const dx = tx - vx
  const dz = tz - vz
  const err = Math.hypot(dx, dz)
  if (err < 1e-5) return { vx: tx, vz: tz }
  const along = vx * tx + vz * tz
  const tooFast = Math.hypot(vx, vz) > Math.hypot(tx, tz) + 0.05 && along > 0
  const rate = grounded ? (along < 0 || tooFast ? move().brake : move().accel) : move().airAccel
  const step = Math.min(err, rate * dt)
  return { vx: vx + (dx / err) * step, vz: vz + (dz / err) * step }
}

export function feetRate() {
  return Math.PI / 2 / BALANCE.turn.feet
}

/** Simulate a jump until it returns to the takeoff height. */
export function measureJump(dt: number) {
  const g = jump().gravity
  let y = 0
  let vy = jumpSpeed()
  let apex = 0
  let t = 0
  for (let i = 0; i < 10000 && (t === 0 || y > 0 || vy > 0); i++) {
    vy -= g * dt
    y += vy * dt
    if (y > apex) apex = y
    t += dt
    if (t > 0.05 && y <= 0) break
  }
  return { apex, airTime: t, vy0: jumpSpeed() }
}

export function measureSpeed(stance: Stance, dt: number, seconds = 2) {
  let v = 0
  const target = move()[stance]
  const steps = Math.round(seconds / dt)
  for (let i = 0; i < steps; i++) {
    const next = integrateVelocity(v, 0, target, 0, dt, true)
    v = next.vx
  }
  return v
}

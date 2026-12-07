import assert from 'node:assert/strict'
import test from 'node:test'
import { BALANCE } from '../data/balance.ts'
import { feetRate, galeLaunch, integrateVelocity, jumpSpeed, measureJump, measureSpeed, targetVelocity } from './locomotion.ts'

test('walk, sprint, crouch, and aim settle on the configured speeds', () => {
  for (const stance of ['walk', 'sprint', 'crouch', 'aim'] as const) {
    const speed = measureSpeed(stance, 1 / 60, 2)
    assert.ok(Math.abs(speed - BALANCE.move[stance]) < 0.05, stance)
  }
})

test('the same walk distance appears at 30, 60, and 120 steps per second', () => {
  const samples = [1 / 30, 1 / 60, 1 / 120]
  const distances = samples.map((dt) => {
    let v = 0
    let x = 0
    const steps = Math.round(2 / dt)
    for (let i = 0; i < steps; i++) {
      v = integrateVelocity(v, 0, BALANCE.move.walk, 0, dt, true).vx
      x += v * dt
    }
    return x
  })
  assert.ok(Math.abs(distances[0] - distances[1]) < 0.08)
  assert.ok(Math.abs(distances[1] - distances[2]) < 0.08)
})

test('a jump reaches the configured apex and comes back down', () => {
  const measured = measureJump(1 / 120)
  const air = (2 * jumpSpeed()) / BALANCE.jump.gravity
  assert.ok(Math.abs(measured.apex - BALANCE.jump.apex) < 0.05, String(measured.apex))
  assert.ok(Math.abs(measured.airTime - air) < 0.04, String(measured.airTime))
  assert.ok(Math.abs(jumpSpeed() - Math.sqrt(2 * BALANCE.jump.gravity * BALANCE.jump.apex)) < 0.02)
})

test('backward movement is 85 percent and a diagonal wish stays at the stance speed', () => {
  const back = targetVelocity(-1, 0, 'walk')
  assert.ok(Math.abs(back.speed - BALANCE.move.walk * BALANCE.move.back) < 0.02)
  const diag = targetVelocity(1, 1, 'walk')
  assert.ok(Math.abs(diag.speed - BALANCE.move.walk) < 0.02)
})

test('a grounded strafe reversal takes between 0.2 and 0.3 seconds', () => {
  let v = BALANCE.move.walk
  let t = 0
  const dt = 1 / 120
  while (v > -BALANCE.move.walk + 0.05 && t < 1) {
    v = integrateVelocity(v, 0, -BALANCE.move.walk, 0, dt, true).vx
    t += dt
  }
  assert.ok(t > 0.2 && t < 0.3, String(t))
})

test('gale leap uses its own arc', () => {
  const gale = galeLaunch()
  const flight = (2 * gale.vy) / BALANCE.jump.gravity
  assert.ok(Math.abs(gale.vy - Math.sqrt(2 * BALANCE.jump.gravity * BALANCE.spells.gale.apex)) < 0.02)
  assert.ok(Math.abs(gale.vx - BALANCE.spells.gale.distance / flight) < 0.02)
  assert.ok(Math.abs(gale.flight - flight) < 0.02)
})

test('feet turn through a right angle in about a quarter second', () => {
  assert.ok(Math.abs(feetRate() * BALANCE.turn.feet - Math.PI / 2) < 1e-6)
})

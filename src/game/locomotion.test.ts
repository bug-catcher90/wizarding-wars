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

test('a jump reaches about 1.10 meters and stays up for about 0.63 seconds', () => {
  const measured = measureJump(1 / 120)
  assert.ok(Math.abs(measured.apex - BALANCE.jump.apex) < 0.03)
  assert.ok(Math.abs(measured.airTime - 0.633) < 0.03)
  assert.ok(Math.abs(jumpSpeed() - 6.96) < 0.02)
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
  assert.ok(Math.abs(gale.vy - 11.49) < 0.02)
  assert.ok(Math.abs(gale.vx - 4.79) < 0.02)
  assert.ok(Math.abs(gale.flight - 1.045) < 0.02)
})

test('feet turn through a right angle in about a quarter second', () => {
  assert.ok(Math.abs(feetRate() * BALANCE.turn.feet - Math.PI / 2) < 1e-6)
})

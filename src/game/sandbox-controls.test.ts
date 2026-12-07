import assert from 'node:assert/strict'
import test from 'node:test'
import { GameEngine } from './engine.ts'

function sandbox() {
  return new GameEngine({
    playerName: 'Adept',
    archetypeId: 'cinder-warden',
    teamId: 'vesperlyn',
    serverId: 'practice',
    mode: 'sandbox',
  })
}

const quiet = { axes: [0, 0, 0, 0], buttons: [] as { pressed: boolean }[] }

test('the camera can tilt down to the ground and a sidestep moves off the facing line', () => {
  const engine = sandbox()
  engine.mouseDy = 700
  engine.step(0.016)
  assert.ok(engine.cameraPitch < -0.8)

  engine.debugPad = { axes: [0, 0, 0, 1], buttons: [] }
  for (let i = 0; i < 24; i++) engine.step(0.05)
  assert.ok(engine.cameraPitch <= -1.15)

  const facing = engine.player.yaw
  const x0 = engine.player.x
  const z0 = engine.player.z
  engine.debugPad = { axes: [1, 0, 0, 0], buttons: [] }
  for (let i = 0; i < 20; i++) engine.step(0.05)
  assert.notEqual(Math.round(engine.player.x * 10), Math.round(x0 * 10))
  assert.ok(Math.abs(engine.player.yaw - facing) < 0.01)
  assert.ok(Math.abs(engine.player.z - z0) < Math.abs(engine.player.x - x0))
})

test('a PlayStation pad uses the Hogwarts Legacy face buttons', () => {
  const engine = sandbox()
  const buttons = () => Array.from({ length: 18 }, () => ({ pressed: false }))
  engine.debugPad = { ...quiet, buttons: buttons() }
  engine.step(0.016)
  const held = buttons()
  held[2] = { pressed: true }
  engine.debugPad = { axes: [0, 0, 0, 0], buttons: held }
  engine.step(0.016)
  assert.ok(engine.player.vy > 4)

  const dodge = buttons()
  dodge[0] = { pressed: true }
  const before = engine.player.z
  engine.debugPad = { axes: [0, 0, 0, 0], buttons: dodge }
  engine.step(0.016)
  assert.notEqual(engine.player.z, before)

  engine.debugPad = { axes: [0, 0, 0, 0], buttons: buttons() }
  engine.step(0.016)
  const circle = buttons()
  circle[1] = { pressed: true }
  engine.debugPad = { axes: [0, 0, 0, 0], buttons: circle }
  engine.step(0.016)
  assert.ok(engine.player.wardUntil > engine.time - 0.05 || engine.player.blocking)
})

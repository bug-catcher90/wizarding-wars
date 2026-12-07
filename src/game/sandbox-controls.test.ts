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
  engine.step(0.016)
  const turned = Math.abs(engine.player.yaw - facing)
  assert.ok(turned > 0.4 && turned < 1.2)
  for (let i = 0; i < 12; i++) engine.step(0.05)
  assert.ok(engine.player.x > x0 + 0.4)
  assert.ok(Math.abs(engine.player.z - z0) < Math.abs(engine.player.x - x0))
})

test('keyboard matches the Hogwarts Legacy scheme', () => {
  const engine = sandbox()
  const x0 = engine.player.x
  engine.inputKey('KeyA', true)
  engine.step(0.05)
  assert.ok(engine.player.x < x0)
  engine.inputKey('KeyA', false)
  engine.inputKey('KeyD', true)
  const mid = engine.player.x
  engine.step(0.05)
  assert.ok(engine.player.x > mid)
  engine.inputKey('KeyD', false)

  const dodged = engine.player.dodgeUntil
  engine.inputKey('KeyQ', true)
  assert.equal(engine.player.dodgeUntil, dodged)
  engine.step(0.016)
  assert.ok(engine.player.blocking)

  engine.inputKey('KeyQ', false)
  engine.inputKey('KeyW', true)
  engine.step(0.2)
  const run = engine.player.speed
  engine.inputKey('KeyC', true)
  engine.step(0.2)
  assert.ok(engine.player.speed < run * 0.7)

  const before = engine.player.dodgeUntil
  engine.inputKey('ControlLeft', true)
  assert.ok(engine.player.dodgeUntil > before)

  const fresh = sandbox()
  fresh.inputKey('Mouse0', true)
  assert.equal(fresh.player.combo, 1)
  assert.equal(fresh.player.castAnim, 'spell1')
  fresh.inputKey('KeyZ', true)
  assert.equal(fresh.player.castAnim, 'spell1')
  fresh.inputKey('Mouse0', false)
  for (let i = 0; i < 20; i++) fresh.step(0.05)
  fresh.inputKey('KeyZ', true)
  assert.equal(fresh.player.castAnim, 'descendo')

  fresh.player.spellSets = [
    ['aegis-veil', 'emberlash', 'cinderburst', ''],
    ['cinderburst', 'emberlash', 'aegis-veil', ''],
  ]
  fresh.player.spells = [...fresh.player.spellSets[0]]
  fresh.inputKey('Digit2', true)
  assert.equal(fresh.player.spellIndex, 1)
  assert.equal(fresh.player.pendingCast?.spell.id, 'emberlash')
  fresh.inputKey('WheelDown', true)
  assert.equal(fresh.player.spellSet, 1)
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

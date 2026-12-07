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
  engine.step(1 / 60)
  const turned = Math.abs(engine.player.yaw - facing)
  assert.ok(turned > 0.05 && turned < 0.25)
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
  for (let i = 0; i < 20; i++) engine.step(1 / 60)
  assert.ok(engine.player.x > mid)
  engine.inputKey('KeyD', false)

  const dodged = engine.player.dodgeUntil
  engine.inputKey('KeyQ', true)
  assert.equal(engine.player.dodgeUntil, dodged)
  engine.step(0.016)
  assert.ok(engine.player.blocking)

  engine.inputKey('KeyQ', false)
  engine.inputKey('KeyW', true)
  engine.inputKey('ShiftLeft', true)
  for (let i = 0; i < 40; i++) engine.step(1 / 60)
  const run = engine.player.speed
  assert.ok(run > 6)
  engine.inputKey('KeyC', true)
  for (let i = 0; i < 40; i++) engine.step(1 / 60)
  assert.ok(engine.player.speed < 3)

  const before = engine.player.dodgeUntil
  engine.inputKey('ControlLeft', true)
  assert.ok(engine.player.dodgeUntil > before)

  const fresh = sandbox()
  fresh.player.spells = ['basic-bolt', 'ember', 'skybind', '']
  fresh.inputKey('Digit2', true)
  assert.equal(fresh.player.spellIndex, 1)
  assert.equal(fresh.player.action, 'cast')
  const bolt = sandbox()
  bolt.inputKey('Mouse0', true)
  assert.equal(bolt.player.castAnim, 'spell3')
  for (let i = 0; i < 14; i++) bolt.step(1 / 60)
  assert.ok(bolt.projectiles.length > 0)

  const sense = sandbox()
  sense.inputKey('KeyR', true)
  assert.equal(sense.player.castAnim, 'spell1')
  assert.ok(sense.glimmerUntil > sense.time)
})

test('a PlayStation pad uses the Hogwarts Legacy face buttons', () => {
  const engine = sandbox()
  const buttons = () => Array.from({ length: 18 }, () => ({ pressed: false }))
  engine.debugPad = { ...quiet, buttons: buttons() }
  engine.step(0.016)
  const held = buttons()
  held[0] = { pressed: true }
  engine.debugPad = { axes: [0, 0, 0, 0], buttons: held }
  engine.step(0.016)
  for (let i = 0; i < 8; i++) engine.step(1 / 60)
  assert.ok(engine.player.vy > 4)
  while (engine.player.airY > 0.05 && engine.time < 3) engine.step(1 / 60)

  const dodge = buttons()
  dodge[1] = { pressed: true }
  const before = engine.player.z
  engine.debugPad = { axes: [0, 0, 0, 0], buttons: dodge }
  engine.step(0.016)
  for (let i = 0; i < 8; i++) engine.step(1 / 60)
  assert.notEqual(engine.player.z, before)

  engine.debugPad = { axes: [0, 0, 0, 0], buttons: buttons() }
  engine.step(0.016)
  const triangle = buttons()
  triangle[3] = { pressed: true }
  engine.debugPad = { axes: [0, 0, 0, 0], buttons: triangle }
  engine.step(0.016)
  assert.ok(engine.player.wardUntil > engine.time - 0.05 || engine.player.blocking)

  const basic = sandbox()
  basic.player.spells = ['ember', '', '', '']
  basic.debugPad = { axes: [0, 0, 0, 0], buttons: buttons() }
  basic.step(0.016)
  const tap = buttons()
  tap[7] = { pressed: true }
  basic.debugPad = { axes: [0, 0, 0, 0], buttons: tap }
  basic.step(0.016)
  const up = buttons()
  basic.debugPad = { axes: [0, 0, 0, 0], buttons: up }
  basic.step(0.016)
  assert.equal(basic.player.castAnim, 'spell3')

  const set = sandbox()
  set.player.spells = ['ember', 'skybind', '', '']
  set.debugPad = { axes: [0, 0, 0, 0], buttons: buttons() }
  set.step(0.016)
  const r2 = buttons()
  r2[7] = { pressed: true }
  set.debugPad = { axes: [0, 0, 0, 0], buttons: r2 }
  set.step(0.016)
  for (let i = 0; i < 6; i++) set.step(0.05)
  const withCross = buttons()
  withCross[7] = { pressed: true }
  withCross[0] = { pressed: true }
  set.debugPad = { axes: [0, 0, 0, 0], buttons: withCross }
  set.step(0.016)
  assert.equal(set.player.spellIndex, 0)
  assert.equal(set.player.action, 'cast')
  assert.equal(set.player.castAnim, 'spell1')
  assert.equal(set.player.vy, 0)
})

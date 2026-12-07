import assert from 'node:assert/strict'
import test from 'node:test'
import { DEFAULT_SPELLS } from '../data/spellKit.ts'
import { STARTER_IDS } from '../data/gearCatalog.ts'
import { freshAccount } from '../rules/progression.ts'
import { GameEngine } from './engine.ts'

function sandbox(account?: ReturnType<typeof freshAccount>) {
  return new GameEngine({
    playerName: 'Adept',
    archetypeId: 'cinder-warden',
    teamId: 'vesperlyn',
    serverId: 'practice',
    mode: 'sandbox',
    account,
  })
}

test('jump apex and walk speed stay close at 30, 60, and 120 fps', () => {
  const rates = [1 / 30, 1 / 60, 1 / 120]
  const jumps = rates.map((dt) => {
    const engine = sandbox()
    engine.inputKey('Space', true)
    const steps = Math.round(1.2 / dt)
    for (let i = 0; i < steps; i++) engine.step(dt)
    return { apex: engine.measures.apex, air: engine.measures.airTime }
  })
  for (const sample of jumps) {
    assert.ok(Math.abs(sample.apex - 1.1) < 0.08, String(sample.apex))
    assert.ok(Math.abs(sample.air - 0.633) < 0.08, String(sample.air))
  }
  const walks = rates.map((dt) => {
    const engine = sandbox()
    engine.inputKey('KeyW', true)
    const steps = Math.round(2 / dt)
    for (let i = 0; i < steps; i++) engine.step(dt)
    return engine.measures.speed
  })
  for (const speed of walks) assert.ok(Math.abs(speed - 4.5) < 0.15, String(speed))
  assert.ok(Math.abs(walks[0] - walks[2]) < 0.15)
})

test('a match starts with the training wand and collects the saved loadout without rewriting it', () => {
  const account = freshAccount(STARTER_IDS, DEFAULT_SPELLS)
  const saved = account.spells.slots[0]
  const engine = sandbox(account)
  assert.equal(engine.player.spells[0], 'basic-bolt')
  assert.equal(engine.player.maxHp, 100)
  const node = engine.loot.find((loot) => loot.defId === 'loadout-drop')
  assert.ok(node)
  engine.inputKey('KeyF', true)
  assert.equal(engine.player.spells[0], 'basic-bolt')
  while (engine.time < 8) engine.step(1 / 60)
  engine.player.x = node!.x
  engine.player.z = node!.z
  engine.inputKey('KeyF', true)
  assert.equal(engine.player.spells[0], saved)
  assert.equal(account.spells.slots[0], saved)
  assert.equal(node!.taken, true)
})

test('casts play the matching gesture for the length of the shot', () => {
  const account = freshAccount(STARTER_IDS, DEFAULT_SPELLS)
  const engine = sandbox(account)
  engine.inputKey('Mouse0', true)
  assert.equal(engine.player.castAnim, 'spell3')
  assert.equal(engine.player.action, 'cast')
  const basic = engine.player.actionUntil - engine.player.actionStart
  assert.ok(Math.abs(basic - 0.4) < 0.02, String(basic))
  engine.inputKey('Mouse0', false)
  for (let i = 0; i < 40; i++) engine.step(1 / 60)

  engine.player.spells = ['skybind', 'downfall', 'ember', '']
  engine.inputKey('Digit1', true)
  engine.inputKey('Mouse0', true)
  assert.equal(engine.player.castAnim, 'levioso')
  engine.inputKey('Mouse0', false)
  for (let i = 0; i < 40; i++) engine.step(1 / 60)
  engine.inputKey('Digit2', true)
  engine.inputKey('Mouse0', true)
  assert.equal(engine.player.castAnim, 'descendo')
  engine.inputKey('Mouse0', false)

  while (engine.time < 8) engine.step(1 / 60)
  const node = engine.loot.find((loot) => loot.defId === 'loadout-drop')
  engine.player.x = node!.x
  engine.player.z = node!.z
  engine.inputKey('KeyF', true)
  engine.inputKey('Digit1', true)
  engine.inputKey('Mouse0', true)
  const seen = new Set<string>([engine.player.castAnim])
  for (let i = 0; i < 24; i++) {
    engine.step(1 / 60)
    if (engine.player.action === 'cast') seen.add(engine.player.castAnim)
  }
  assert.ok(seen.has('spell1') && seen.has('spell2') && seen.has('spell3'))
  const flick = engine.player.actionUntil - engine.player.actionStart
  assert.ok(Math.abs(flick - 0.1) < 0.02, String(flick))
})

test('a roll covers about three meters and does not grant invulnerability', () => {
  const engine = sandbox()
  const z0 = engine.player.z
  engine.inputKey('ControlLeft', true)
  const steps = Math.round(0.55 / (1 / 60))
  for (let i = 0; i < steps; i++) engine.step(1 / 60)
  const travelled = Math.abs(engine.player.z - z0)
  assert.ok(travelled > 2.4 && travelled < 3.2, String(travelled))
  assert.ok(engine.player.invulnUntil <= engine.time)
})

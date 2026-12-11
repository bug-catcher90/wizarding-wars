import assert from 'node:assert/strict'
import test from 'node:test'
import { MANTLE_LEDGE, VAULT_CART, groundY } from '../data/bellhollow.ts'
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
    assert.ok(Math.abs(sample.apex - 0.85) < 0.08, String(sample.apex))
    assert.ok(sample.air > 0.32 && sample.air < 0.5, String(sample.air))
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
  const saved = account.spells.wands[0]?.slots[0]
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
  assert.equal(account.spells.wands[0]?.slots[0], saved)
  assert.equal(engine.player.hp, 100)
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
  assert.equal(engine.player.castAnim, 'levioso')
  engine.inputKey('Digit1', false)
  for (let i = 0; i < 40; i++) engine.step(1 / 60)
  engine.inputKey('Digit2', true)
  assert.equal(engine.player.castAnim, 'descendo')
  engine.inputKey('Digit2', false)

  while (engine.time < 8) engine.step(1 / 60)
  const node = engine.loot.find((loot) => loot.defId === 'loadout-drop')
  engine.player.x = node!.x
  engine.player.z = node!.z
  engine.inputKey('KeyF', true)
  const before = engine.projectiles.length
  engine.inputKey('Digit1', true)
  engine.inputKey('Digit1', false)
  let peak = before
  for (let i = 0; i < 40; i++) {
    engine.step(1 / 60)
    peak = Math.max(peak, engine.projectiles.length)
  }
  assert.equal(peak, before + 1)
  const seen = new Set(engine.projectiles.map((shot) => shot.id))
  engine.inputKey('Digit1', false)
  engine.inputKey('Digit1', true)
  let again = false
  for (let i = 0; i < 20; i++) {
    engine.step(1 / 60)
    if (engine.projectiles.some((shot) => !seen.has(shot.id))) again = true
  }
  assert.equal(again, true)
})

test('the blast leaves when the wand finishes its strike', () => {
  const engine = sandbox()
  engine.player.spells = ['basic-bolt', '', '', '']
  engine.player.spellIndex = 0
  engine.inputKey('Mouse0', true)
  assert.equal(engine.projectiles.length, 0)
  while (engine.time < 0.15) engine.step(1 / 60)
  assert.equal(engine.projectiles.length, 0)
  while (engine.time < 0.2) engine.step(1 / 60)
  assert.equal(engine.projectiles.length, 1)
})

test('rolls travel backward and sideways and stay on the ground', () => {
  const back = sandbox()
  back.inputKey('KeyS', true)
  back.step(1 / 60)
  const z0 = back.player.z
  const floor = back.player.airY
  back.inputKey('ControlLeft', true)
  assert.equal(back.player.rollDir, 'back')
  assert.ok(Math.abs(back.player.yaw - Math.PI) < 0.2, String(back.player.yaw))
  let hopped = 0
  for (let i = 0; i < 40; i++) {
    back.step(1 / 60)
    hopped = Math.max(hopped, back.player.airY)
  }
  assert.ok(back.player.z > z0 + 1.5, String(back.player.z - z0))
  assert.ok(hopped < floor + 0.12, String(hopped))

  const side = sandbox()
  side.inputKey('KeyA', true)
  side.step(1 / 60)
  const x0 = side.player.x
  side.inputKey('ControlLeft', true)
  for (let i = 0; i < 40; i++) side.step(1 / 60)
  assert.ok(side.player.x < x0 - 1.5, String(side.player.x - x0))
  assert.equal(side.player.rollDir, 'left')

  const right = sandbox()
  right.inputKey('KeyD', true)
  right.step(1 / 60)
  const xr = right.player.x
  right.inputKey('ControlLeft', true)
  for (let i = 0; i < 40; i++) right.step(1 / 60)
  assert.ok(right.player.x > xr + 1.5, String(right.player.x - xr))
  assert.equal(right.player.rollDir, 'right')
})

test('a flicker wand fires while the slot is held and stops when it is released', () => {
  const account = freshAccount(STARTER_IDS, DEFAULT_SPELLS)
  const engine = sandbox(account)
  while (engine.time < 8) engine.step(1 / 60)
  const node = engine.loot.find((loot) => loot.defId === 'loadout-drop')
  engine.player.x = node!.x
  engine.player.z = node!.z
  engine.player.hp = 40
  engine.inputKey('KeyF', true)
  assert.equal(engine.player.spells[0], 'ember')
  assert.equal(engine.player.hp, 40)
  engine.inputKey('Digit1', true)
  const ids = new Set<string>()
  for (let i = 0; i < 40; i++) {
    engine.step(1 / 60)
    for (const shot of engine.projectiles) ids.add(shot.id)
  }
  const held = ids.size
  assert.ok(held >= 3, String(held))
  engine.inputKey('Digit1', false)
  const after = ids.size
  for (let i = 0; i < 20; i++) {
    engine.step(1 / 60)
    for (const shot of engine.projectiles) ids.add(shot.id)
  }
  assert.ok(ids.size - after <= 1, String(ids.size - after))
})

test('a jump at the ledge grabs it and pulls the player on top', () => {
  const engine = sandbox()
  engine.player.x = MANTLE_LEDGE.x - MANTLE_LEDGE.w / 2 - 0.7
  engine.player.z = MANTLE_LEDGE.z
  // Seat on local ground — sandbox spawn height is the inn shelf, not this fringe pad.
  engine.player.airY = groundY(engine.player.x, engine.player.z)
  engine.player.vy = 0
  engine.inputKey('KeyD', true)
  engine.inputKey('Space', true)
  for (let i = 0; i < 70; i++) engine.step(1 / 60)
  assert.ok(engine.player.airY > groundY(MANTLE_LEDGE.x, MANTLE_LEDGE.z) + 1.6, String(engine.player.airY))
  assert.ok(Math.abs(engine.player.x - MANTLE_LEDGE.x) < MANTLE_LEDGE.w / 2, String(engine.player.x))
  const top = engine.player.airY
  engine.inputKey('KeyD', false)
  engine.inputKey('Space', false)
  engine.inputKey('KeyA', true)
  for (let i = 0; i < 50; i++) engine.step(1 / 60)
  assert.ok(engine.player.airY < top - 1, String(engine.player.airY))
})

test('running or jumping leaves a crouch, and a waist block can be vaulted', () => {
  const engine = sandbox()
  engine.inputKey('KeyC', true)
  for (let i = 0; i < 20; i++) engine.step(1 / 60)
  assert.equal(engine.player.action, 'duck')
  engine.inputKey('Space', true)
  for (let i = 0; i < 16; i++) engine.step(1 / 60)
  assert.equal(engine.player.action, 'jump')
  assert.ok(engine.player.airY > 0.2, String(engine.player.airY))

  const run = sandbox()
  run.inputKey('KeyC', true)
  for (let i = 0; i < 12; i++) run.step(1 / 60)
  run.inputKey('ShiftLeft', true)
  run.inputKey('KeyW', true)
  for (let i = 0; i < 20; i++) run.step(1 / 60)
  assert.ok(run.player.action === 'run' || run.player.action === 'walk', run.player.action)
  assert.ok(run.crouchBlend < 0.2, String(run.crouchBlend))

  const vault = sandbox()
  const cartFloor = groundY(VAULT_CART.x, VAULT_CART.z)
  vault.player.x = VAULT_CART.x
  vault.player.z = VAULT_CART.z - VAULT_CART.d / 2 - 0.85
  vault.player.yaw = 0
  vault.cameraYaw = 0
  vault.inputKey('KeyW', true)
  let top = 0
  for (let i = 0; i < 140; i++) {
    vault.step(1 / 60)
    top = Math.max(top, vault.player.airY)
    if (vault.player.airY > cartFloor + 0.95 && vault.player.action !== 'climb' && vault.player.action !== 'jump') break
  }
  assert.ok(top > cartFloor + 0.8, String(top))
  assert.ok(vault.player.airY > cartFloor + 0.9, String(vault.player.airY))
  vault.inputKey('KeyW', false)
  vault.inputKey('KeyS', true)
  const stood = vault.player.airY
  let low = stood
  for (let i = 0; i < 70; i++) {
    vault.step(1 / 60)
    low = Math.min(low, vault.player.airY)
  }
  assert.ok(low < stood - 0.6, String(low))
  assert.ok(vault.player.airY < groundY(vault.player.x, vault.player.z) + 0.45, String(vault.player.airY))
})

test('a normal hop is harmless, a tall fall chips health, and a great fall kills', () => {
  const hop = sandbox()
  const hp = hop.player.hp
  hop.inputKey('Space', true)
  for (let i = 0; i < 90; i++) hop.step(1 / 60)
  assert.equal(hop.player.hp, hp)
  assert.equal(hop.player.alive, true)

  const chip = sandbox()
  const before = chip.player.hp
  const chipGround = groundY(chip.player.x, chip.player.z)
  chip.player.airY = chipGround + 3.2
  chip.player.vy = 0
  let landed = false
  for (let i = 0; i < 100; i++) {
    chip.step(1 / 60)
    if (chip.player.action === 'land') landed = true
  }
  assert.equal(landed, true)
  assert.ok(chip.player.hp < before && chip.player.hp > 0, String(chip.player.hp))
  assert.equal(chip.player.alive, true)
  assert.ok(chip.player.airY < chipGround + 0.08, String(chip.player.airY))

  const kill = sandbox()
  kill.player.airY = groundY(kill.player.x, kill.player.z) + 9
  kill.player.vy = 0
  for (let i = 0; i < 140; i++) kill.step(1 / 60)
  assert.equal(kill.player.hp, 0)
  assert.equal(kill.player.alive, false)
})

test('the ward plays an attack gesture', () => {
  const engine = sandbox()
  engine.inputKey('KeyQ', true)
  engine.step(1 / 60)
  assert.ok(engine.player.castAnim === 'spell1' || engine.player.castAnim === 'spell2' || engine.player.castAnim === 'spell3')
  assert.equal(engine.player.action, 'cast')
  assert.equal(engine.player.blocking, true)
})

test('a roll covers about three meters and does not grant invulnerability', () => {
  const engine = sandbox()
  const z0 = engine.player.z
  engine.inputKey('ControlLeft', true)
  const steps = Math.round(0.7 / (1 / 60))
  for (let i = 0; i < steps; i++) engine.step(1 / 60)
  const travelled = Math.abs(engine.player.z - z0)
  assert.ok(travelled > 2.4 && travelled < 3.2, String(travelled))
  assert.ok(engine.player.invulnUntil <= engine.time)
})

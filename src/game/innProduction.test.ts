import assert from 'node:assert/strict'
import test from 'node:test'
import { BALANCE } from '../data/balance.ts'
import { BUILDINGS, DOOR_SPECS, STAIR_PLANS } from '../data/valley.ts'
import { cameraBlocked, headClearance, moveBody, shotBlocked, standOn, sweepBlocked } from '../data/map.ts'
import { doorById } from './doors.ts'
import { pullCamera, stepCamera } from './cameraRig.ts'
import { GameEngine } from './engine.ts'

function sandbox() {
  const engine = new GameEngine({
    playerName: 'Adept',
    archetypeId: 'cinder-warden',
    teamId: 'vesperlyn',
    serverId: 'practice',
    mode: 'sandbox',
  })
  for (const actor of engine.actors) if (!actor.isPlayer) actor.alive = false
  engine.player.vy = 0
  return engine
}

function place(engine: GameEngine, x: number, z: number, feet: number, yaw: number) {
  engine.player.x = x
  engine.player.z = z
  engine.player.airY = feet
  engine.player.vy = 0
  engine.player.yaw = yaw
  engine.cameraYaw = yaw
  engine.velX = 0
  engine.velZ = 0
}

function tap(engine: GameEngine, code: string) {
  engine.inputKey(code, true)
  engine.inputKey(code, false)
}

function hold(engine: GameEngine, code: string, steps: number, dt = 1 / 60) {
  engine.inputKey(code, true)
  for (let i = 0; i < steps; i++) engine.step(dt)
  engine.inputKey(code, false)
}

function openAndEnter(x: number, z: number, feet: number, yaw: number, steps = 100) {
  const engine = sandbox()
  place(engine, x, z, feet, yaw)
  tap(engine, 'KeyF')
  for (let i = 0; i < 45; i++) engine.step(1 / 60)
  hold(engine, 'KeyW', steps)
  return engine
}

test('the market chest stays clear and the fight lane is open to the hearth mouth', () => {
  const inn = BUILDINGS.find((item) => item.id === 'inn')!
  const feet = standOn(14, 16, inn.y + 1)
  const moved = moveBody(14, 16, BALANCE.body.radius, feet)
  assert.ok(Math.hypot(moved.x - 14, moved.z - 16) < 0.05, `chest moved to ${moved.x.toFixed(2)},${moved.z.toFixed(2)}`)
  for (const x of [9.2, 12, 14, 16]) {
    assert.equal(shotBlocked(x, 13, inn.y + 0.7), false, `lane low solid at ${x}`)
    assert.equal(shotBlocked(x, 13, inn.y + 1.3), false, `lane chest solid at ${x}`)
    const stood = standOn(x, 13, inn.y + 1)
    const step = moveBody(x, 13, BALANCE.body.radius, stood)
    assert.ok(Math.hypot(step.x - x, step.z - 13) < 0.25, `lane blocked at ${x} -> ${step.x.toFixed(2)},${step.z.toFixed(2)}`)
  }
  assert.equal(shotBlocked(18.5, 13, inn.y + 1.3), false, 'hearth mouth')
  assert.equal(shotBlocked(21.1, 13, inn.y + 1.1), true, 'hearth breast')
  for (const [x, z] of [[9.2, 10.9], [10.4, 11.6], [11.2, 12.2]] as const) {
    assert.equal(shotBlocked(x, z, inn.y + 0.8), false, `apron solid at ${x},${z}`)
  }
})

test('the keeper reaches the service room from the counter without the fight lane', () => {
  const inn = BUILDINGS.find((item) => item.id === 'inn')!
  const door = DOOR_SPECS.find((item) => item.id === 'inn:service:0')
  assert.ok(door, 'service door')
  assert.equal(DOOR_SPECS.some((item) => item.id.includes('bed-')), false)
  const aisle = sandbox()
  place(aisle, 12.1, door.hz + 0.85, inn.y + 0.02, Math.PI / 2)
  hold(aisle, 'KeyW', 110)
  assert.ok(aisle.player.x > 14.4, `aisle stopped at ${aisle.player.x.toFixed(2)},${aisle.player.z.toFixed(2)}`)
  assert.ok(aisle.player.z < 11.2, `left the aisle at z ${aisle.player.z.toFixed(2)}`)
  assert.ok(aisle.player.z > 9.3, `crossed the service wall at z ${aisle.player.z.toFixed(2)}`)
  const entered = openAndEnter(door.hx + 0.55, door.hz + 0.82, inn.y + 0.02, Math.PI, 80)
  const leaf = doorById(door.id)
  assert.ok(entered.player.z < door.hz - 0.3, `service door ${leaf?.angle.toFixed(2)} stopped at ${entered.player.x.toFixed(2)},${entered.player.z.toFixed(2)}`)
})

test('the gallery rail stops a body and a chest shot crosses the void', () => {
  const inn = BUILDINGS.find((item) => item.id === 'inn')!
  const gallery = inn.y + inn.storey
  assert.ok(Math.abs(gallery - 5.475) < 0.02)
  assert.equal(sweepBlocked(11.4, gallery + 1.3, 13.7, 19.2, gallery + 1.3, 13.7), null, 'chest shot across the void')
  assert.equal(shotBlocked(15.2, 13.7, gallery + 0.2), false, 'no floor in the void')
  const engine = sandbox()
  place(engine, 11.05, 13.7, gallery + 0.02, Math.PI / 2)
  hold(engine, 'KeyW', 80)
  assert.ok(engine.player.x < 12.55, `body crossed the gallery rail at ${engine.player.x.toFixed(2)}`)
  assert.ok(engine.player.airY > gallery - 0.2, `fell through the void to ${engine.player.airY.toFixed(2)}`)
})

test('the attic landing has headroom, a rail, and a shut door with nothing behind it', () => {
  const inn = BUILDINGS.find((item) => item.id === 'inn')!
  const attic = inn.y + 2 * inn.storey
  assert.ok(Math.abs(attic - 8.6) < 0.02)
  const door = DOOR_SPECS.find((item) => item.id === 'inn:attic:2')
  assert.ok(door, 'attic door')
  const stood = standOn(11.2, 10.5, attic + 0.4)
  assert.ok(Math.abs(stood - attic) < 0.2, `attic landing ${stood.toFixed(2)}`)
  assert.ok(headClearance(11.2, 10.5, BALANCE.body.radius, stood) >= 2.2, 'attic headroom')
  assert.equal(sweepBlocked(11.5, attic + 1.3, 13.7, 19.0, attic + 1.3, 13.7), null, 'chest shot across the attic void')
  const rail = sandbox()
  place(rail, 11.05, 13.7, attic + 0.02, Math.PI / 2)
  hold(rail, 'KeyW', 80)
  assert.ok(rail.player.x < 12.55, `body crossed the attic rail at ${rail.player.x.toFixed(2)}`)
  assert.ok(rail.player.airY > attic - 0.25, `fell from the attic to ${rail.player.airY.toFixed(2)}`)
  const stopped = sandbox()
  place(stopped, 10.8, 10.45, attic + 0.02, 0)
  hold(stopped, 'KeyW', 90)
  assert.ok(stopped.player.z < 11.2, `walked past the attic door to ${stopped.player.z.toFixed(2)}`)
  assert.equal(shotBlocked(10.8, 11.2, attic + 1.2), true, 'solid behind the attic door')
  assert.equal(shotBlocked(11.3, 11.22, attic + 1.2), true, 'the door opens onto a wall')
})

test('the hatch passes a shot and stops a body', () => {
  const inn = BUILDINGS.find((item) => item.id === 'inn')!
  assert.equal(sweepBlocked(13.0, inn.y + 1.35, 10.3, 13.0, inn.y + 1.35, 8.1), null)
  assert.ok(sweepBlocked(13.0, inn.y + 0.45, 10.3, 13.0, inn.y + 0.45, 8.1))
  const engine = sandbox()
  place(engine, 13.0, 10.4, inn.y + 0.02, Math.PI)
  hold(engine, 'KeyW', 90)
  assert.ok(engine.player.z > 8.95, `body crossed the hatch to ${engine.player.z.toFixed(2)}`)
})

test('the privy door opens off the road and off the inn', () => {
  const inn = BUILDINGS.find((item) => item.id === 'inn')!
  const door = DOOR_SPECS.find((item) => item.id === 'inn:privy:0')
  assert.ok(door, 'privy')
  assert.ok(Math.hypot(door.hx - 27.05, door.hz - 8.7) < 1.2 || door.hx > 24, 'privy stays in the east yard')
  assert.ok(door.hx > 24, 'privy is east of the inn')
  const feet = standOn(door.hx + 0.7, door.hz + 1.1, inn.y)
  const entered = sandbox()
  place(entered, door.hx + 1.4, door.hz + 1.8, feet, Math.PI)
  tap(entered, 'KeyF')
  for (let i = 0; i < 50; i++) entered.step(1 / 60)
  place(entered, door.hx + 0.7, door.hz + 1.05, feet, Math.PI)
  hold(entered, 'KeyW', 80)
  assert.ok(entered.player.z < door.hz - 0.15, `privy at ${entered.player.x.toFixed(2)},${entered.player.z.toFixed(2)} angle ${doorById(door.id)?.angle.toFixed(2)}`)
  assert.ok(entered.player.x > 22, 'left the yard')
})

test('the inn camera clears both doglegs and does not lerp through a wall', () => {
  const inn = BUILDINGS.find((item) => item.id === 'inn')!
  const through = stepCamera({ x: 23.2, y: inn.y + 1.6, z: 17.6 }, { x: 20.4, y: inn.y + 1.6, z: 17.6 }, 0.5)
  assert.equal(shotBlocked(through.x, through.z, through.y), false, `${through.x.toFixed(2)},${through.z.toFixed(2)}`)
  const plans = STAIR_PLANS.filter((item) => item.building === 'inn')
  assert.equal(plans.length, 2)
  for (const plan of plans) climbPlan(plan)
})

function climbPlan(plan: (typeof STAIR_PLANS)[number]) {
  const route = [...plan.treads.slice(0, 9), { x: plan.landing.x, z: plan.landing.z, top: plan.landing.top }, ...plan.treads.slice(9)]
  const engine = sandbox()
  const start = route[0]
  place(engine, start.x, start.z - plan.dir * 0.42, plan.base, Math.atan2(0, plan.dir))
  let cursor = 0
  let previous: { x: number; y: number; z: number } | null = null
  const bad: string[] = []
  engine.inputKey('KeyW', true)
  for (let i = 0; i < 480; i++) {
    const player = engine.player
    while (cursor < route.length - 1 && Math.hypot(player.x - route[cursor].x, player.z - route[cursor].z) < 0.42) cursor++
    const target = route[cursor]
    engine.cameraYaw = Math.atan2(target.x - player.x, target.z - player.z)
    engine.step(1 / 60)
    const shot = pullCamera({
      x: player.x,
      z: player.z,
      eye: player.airY + BALANCE.body.eye,
      yaw: engine.cameraYaw,
      pitch: -0.08,
      duel: true,
    })
    if (shotBlocked(shot.x, shot.z, shot.y)) bad.push(`lens ${shot.x.toFixed(2)},${shot.z.toFixed(2)}`)
    if (previous) {
      const moved = stepCamera(previous, shot)
      if (shotBlocked(moved.x, moved.z, moved.y)) bad.push(`step ${moved.x.toFixed(2)},${moved.z.toFixed(2)}`)
    }
    previous = shot
  }
  engine.inputKey('KeyW', false)
  const end = route[route.length - 1]
  assert.ok(Math.hypot(engine.player.x - end.x, engine.player.z - end.z) < 1.35, `${plan.building} ${plan.base.toFixed(2)} stopped at ${engine.player.x.toFixed(2)},${engine.player.z.toFixed(2)}`)
  assert.deepEqual(bad.slice(0, 6), [])
}

test('glazing keeps the shoulder camera inside the inn', () => {
  const inn = BUILDINGS.find((item) => item.id === 'inn')!
  const eye = inn.y + BALANCE.body.eye
  const kitchen = pullCamera({ x: 12.1, z: 7.6, eye, yaw: 0, pitch: -0.08, duel: true })
  assert.ok(kitchen.z > inn.z0 + 0.35, `north window z=${kitchen.z.toFixed(2)}`)
  assert.ok(kitchen.x > inn.x0 + 0.2 && kitchen.x < inn.x1 - 0.2, `kitchen x=${kitchen.x.toFixed(2)}`)
  assert.equal(cameraBlocked(kitchen.x, kitchen.z, kitchen.y), false)
  const loft = pullCamera({ x: 10.6, z: 12.0, eye: inn.y + inn.storey + BALANCE.body.eye, yaw: 0.4, pitch: 0.02, duel: true })
  assert.ok(loft.z > inn.z0 + 0.35 && loft.z < inn.z1 - 0.2, `gallery camera z=${loft.z.toFixed(2)}`)
  assert.ok(loft.x > inn.x0 + 0.2 && loft.x < inn.x1 - 0.2, `gallery camera x=${loft.x.toFixed(2)}`)
  assert.equal(cameraBlocked(loft.x, loft.z, loft.y), false)
  const attic = pullCamera({ x: 10.6, z: 10.4, eye: inn.y + 2 * inn.storey + BALANCE.body.eye, yaw: 0.5, pitch: -0.04, duel: true })
  assert.ok(attic.z > inn.z0 + 0.35 && attic.z < inn.z1 - 0.2, `attic camera z=${attic.z.toFixed(2)}`)
  assert.ok(attic.x > inn.x0 + 0.2 && attic.x < inn.x1 - 0.2, `attic camera x=${attic.x.toFixed(2)}`)
  assert.equal(cameraBlocked(attic.x, attic.z, attic.y), false)
})

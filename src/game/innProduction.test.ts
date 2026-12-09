import assert from 'node:assert/strict'
import test from 'node:test'
import { BALANCE } from '../data/balance.ts'
import { BUILDINGS, DOOR_SPECS, STAIR_PLANS } from '../data/valley.ts'
import { cameraBlocked, moveBody, shotBlocked, standOn, sweepBlocked } from '../data/map.ts'
import { doorById, resetDoors } from './doors.ts'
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

test('the market chest stays clear and the combat passage is open', () => {
  const inn = BUILDINGS.find((item) => item.id === 'inn')!
  const feet = standOn(14, 16, inn.y + 1)
  const moved = moveBody(14, 16, BALANCE.body.radius, feet)
  assert.ok(Math.hypot(moved.x - 14, moved.z - 16) < 0.05, `chest moved to ${moved.x.toFixed(2)},${moved.z.toFixed(2)}`)
  for (const x of [9.2, 12, 14, 16, 18.5, 20.6]) {
    assert.equal(shotBlocked(x, 13, inn.y + 1.3), false, `passage solid at ${x}`)
    const stood = standOn(x, 13, inn.y + 1)
    const step = moveBody(x, 13, BALANCE.body.radius, stood)
    assert.ok(Math.hypot(step.x - x, step.z - 13) < 0.25, `passage blocked at ${x} -> ${step.x.toFixed(2)},${step.z.toFixed(2)}`)
  }
})

test('the keeper reaches the kitchen from the counter without the passage', () => {
  const inn = BUILDINGS.find((item) => item.id === 'inn')!
  const door = DOOR_SPECS.find((item) => item.id === 'inn:kitchen:0')
  assert.ok(door, 'kitchen door')
  const aisle = sandbox()
  place(aisle, 9.8, door.hz + 0.72, inn.y + 0.02, Math.PI / 2)
  hold(aisle, 'KeyW', 110)
  assert.ok(aisle.player.x > 14.4, `aisle stopped at ${aisle.player.x.toFixed(2)}`)
  assert.ok(aisle.player.z < 11.2, `left the aisle at z ${aisle.player.z.toFixed(2)}`)
  const entered = openAndEnter(door.hx + 0.55, door.hz + 0.82, inn.y + 0.02, Math.PI, 80)
  const leaf = doorById(door.id)
  assert.ok(entered.player.z < door.hz - 0.3, `kitchen door ${leaf?.angle.toFixed(2)} stopped at ${entered.player.x.toFixed(2)},${entered.player.z.toFixed(2)}`)
})

test('a guest can close a chamber and the rooms block a shot', () => {
  resetDoors(DOOR_SPECS)
  const inn = BUILDINGS.find((item) => item.id === 'inn')!
  const up = inn.y + inn.storey
  const west = DOOR_SPECS.find((item) => item.id === 'inn:bed-west:1')!
  const east = DOOR_SPECS.find((item) => item.id === 'inn:bed-east:1')!
  assert.equal(shotBlocked(west.hx + 0.5, west.hz, west.hy + 1.1), true)
  assert.ok(sweepBlocked(12.2, up + 1.3, 16.6, 17.6, up + 1.3, 16.6), 'divider')
  const into = openAndEnter(west.hx + 0.5, west.hz - 0.85, up + 0.02, 0, 90)
  assert.ok(into.player.z > west.hz + 0.35, `west room at ${into.player.x.toFixed(2)},${into.player.z.toFixed(2)}`)
  place(into, west.hx + 0.12, west.hz + 1.75, up + 0.02, Math.PI)
  tap(into, 'KeyF')
  for (let i = 0; i < 40; i++) into.step(1 / 60)
  const shut = doorById(west.id)
  assert.ok(shut && Math.abs(shut.angle - west.closed) < 0.2, `west door stayed at ${shut?.angle.toFixed(2)}`)
  const other = openAndEnter(east.hx + 0.5, east.hz - 0.85, up + 0.02, 0, 90)
  assert.ok(other.player.z > east.hz + 0.35, `east room at ${other.player.x.toFixed(2)},${other.player.z.toFixed(2)}`)
})

test('the hatch passes a shot and stops a body', () => {
  const inn = BUILDINGS.find((item) => item.id === 'inn')!
  assert.equal(sweepBlocked(13.51, inn.y + 1.35, 10.3, 13.51, inn.y + 1.35, 8.1), null)
  assert.ok(sweepBlocked(13.51, inn.y + 0.45, 10.3, 13.51, inn.y + 0.45, 8.1))
  const engine = sandbox()
  place(engine, 13.51, 10.4, inn.y + 0.02, Math.PI)
  hold(engine, 'KeyW', 90)
  assert.ok(engine.player.z > 8.95, `body crossed the hatch to ${engine.player.z.toFixed(2)}`)
})

test('the privy door opens off the road and off the kitchen', () => {
  const inn = BUILDINGS.find((item) => item.id === 'inn')!
  const door = DOOR_SPECS.find((item) => item.id === 'inn:privy:0')
  assert.ok(door, 'privy')
  assert.ok(door.hx > 24, 'privy is east of the inn')
  const feet = standOn(door.hx + 0.7, door.hz + 1.1, inn.y)
  const entered = sandbox()
  place(entered, door.hx + 1.4, door.hz + 1.8, feet, Math.PI)
  tap(entered, 'KeyF')
  for (let i = 0; i < 50; i++) entered.step(1 / 60)
  place(entered, door.hx + 0.7, door.hz + 1.05, feet, Math.PI)
  hold(entered, 'KeyW', 80)
  assert.ok(entered.player.z < door.hz - 0.15, `privy at ${entered.player.x.toFixed(2)},${entered.player.z.toFixed(2)} angle ${doorById(door.id)?.angle.toFixed(2)}`)
  assert.ok(entered.player.x > 22, 'crossed into the kitchen')
})

test('the inn camera clears the dogleg and does not lerp through a wall', () => {
  const inn = BUILDINGS.find((item) => item.id === 'inn')!
  const through = stepCamera({ x: 23.2, y: inn.y + 1.6, z: 13 }, { x: 20.4, y: inn.y + 1.6, z: 13 }, 0.5)
  assert.equal(shotBlocked(through.x, through.z, through.y), false, `${through.x.toFixed(2)}`)
  const plan = STAIR_PLANS.find((item) => item.building === 'inn')!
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
  assert.ok(Math.hypot(engine.player.x - end.x, engine.player.z - end.z) < 1.35, `climb stopped at ${engine.player.x.toFixed(2)},${engine.player.z.toFixed(2)}`)
  assert.deepEqual(bad.slice(0, 6), [])
})

test('glazing keeps the shoulder camera inside the inn', () => {
  const inn = BUILDINGS.find((item) => item.id === 'inn')!
  const eye = inn.y + BALANCE.body.eye
  const kitchen = pullCamera({ x: 12.1, z: 7.6, eye, yaw: 0, pitch: -0.08, duel: true })
  assert.ok(kitchen.z > inn.z0 + 0.35, `north window z=${kitchen.z.toFixed(2)}`)
  assert.ok(kitchen.x > inn.x0 + 0.2 && kitchen.x < inn.x1 - 0.2, `kitchen x=${kitchen.x.toFixed(2)}`)
  assert.equal(cameraBlocked(kitchen.x, kitchen.z, kitchen.y), false)
  const loft = pullCamera({ x: 11.15, z: 12.55, eye: inn.y + inn.storey + BALANCE.body.eye, yaw: 0, pitch: 0.02, duel: true })
  assert.ok(loft.z > inn.z0 + 0.35 && loft.z < inn.z1 - 0.2, `loft camera z=${loft.z.toFixed(2)}`)
  assert.ok(loft.x > inn.x0 + 0.2 && loft.x < inn.x1 - 0.2, `loft camera x=${loft.x.toFixed(2)}`)
})

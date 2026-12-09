import assert from 'node:assert/strict'
import test from 'node:test'
import { BALANCE } from '../data/balance.ts'
import { STAIR_PLANS, type StairPlan } from '../data/valley.ts'
import { lastBlocker, shotBlocked, standOn } from '../data/map.ts'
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

function hold(engine: GameEngine, code: string, steps: number, dt: number) {
  engine.inputKey(code, true)
  for (let i = 0; i < steps; i++) engine.step(dt)
  engine.inputKey(code, false)
}

/** The gameplay camera's pull-in. A wall that stops the body can still leave this point inside a solid. */
function cameraPoint(x: number, z: number, feet: number, yaw: number, pitch = -0.08) {
  const eye = feet + BALANCE.body.eye
  const aimY = eye - 0.12
  const vx = Math.sin(yaw) * Math.cos(pitch)
  const vy = Math.sin(pitch)
  const vz = Math.cos(yaw) * Math.cos(pitch)
  for (let dist = 4.15; dist >= 0.85; dist -= 0.18) {
    for (const shoulder of [0.48, 0.216, 0]) {
      const cx = x - vx * dist + Math.cos(yaw) * shoulder
      const cy = Math.max(0.35, aimY - vy * dist)
      const cz = z - vz * dist - Math.sin(yaw) * shoulder
      if (!shotBlocked(cx, cz, cy)) return { x: cx, y: cy, z: cz, clear: true }
    }
  }
  return { x, y: eye, z, clear: false }
}

function place(engine: GameEngine, x: number, z: number, feet: number, yaw: number) {
  const player = engine.player
  player.x = x
  player.z = z
  player.airY = feet
  player.vy = 0
  player.yaw = yaw
  engine.cameraYaw = yaw
  engine.velX = 0
  engine.velZ = 0
}

test('tread 14 strafe stays on the flight and reverses', () => {
  const plan = STAIR_PLANS.find((item) => item.building === 'apothecary')!
  const tread = plan.treads[13]
  assert.ok(tread, 'apothecary tread 14')
  const engine = sandbox()
  place(engine, tread.x, tread.z, tread.top, 0)
  hold(engine, 'KeyA', 60, 1 / 60)
  const player = engine.player
  assert.ok(player.airY > tread.top - 0.25, `strafe dropped to ${player.airY.toFixed(2)} at ${player.x.toFixed(2)},${player.z.toFixed(2)}`)
  assert.ok(Math.abs(player.x - tread.x) < 0.55, `strafe left the flight at x ${player.x.toFixed(2)}`)
  const leaned = player.x
  hold(engine, 'KeyD', 90, 1 / 60)
  assert.ok(player.airY > tread.top - 0.25, `reverse dropped to ${player.airY.toFixed(2)}`)
  assert.ok(Math.abs(player.x - leaned) > 0.12, 'reversing did not walk back off the rail')
  assert.notEqual(lastBlocker()?.reason === 'solid' && player.airY < plan.base + 0.2, true)
})

test('every indoor dogleg climbs, reverses, and leans at 30, 60, and 120 Hz', () => {
  const failed: string[] = []
  for (const plan of STAIR_PLANS) {
    for (const dt of [1 / 30, 1 / 60, 1 / 120]) {
      const hz = Math.round(1 / dt)
      const climb = runFlight(plan, dt, 1)
      if (!climb.ok) failed.push(`${plan.building} ${hz}Hz up: ${climb.why}`)
      const down = runFlight(plan, dt, -1)
      if (!down.ok) failed.push(`${plan.building} ${hz}Hz down: ${down.why}`)
    }
  }
  assert.deepEqual(failed, [])
})

function runFlight(plan: StairPlan, dt: number, dir: 1 | -1) {
  const engine = sandbox()
  const route = [...plan.treads.slice(0, 9), { x: plan.landing.x, z: plan.landing.z, top: plan.landing.top }, ...plan.treads.slice(9)]
  const ordered = dir > 0 ? route : [...route].reverse()
  const start = ordered[0]
  const approach = dir > 0 ? plan.dir : -plan.dir
  place(engine, start.x, start.z - approach * 0.42, dir > 0 ? plan.base : start.top, Math.atan2(0, approach))
  let worstDrop = 0
  let cursor = 0
  const steps = Math.round(8 / dt)
  engine.inputKey('KeyW', true)
  for (let i = 0; i < steps; i++) {
    const player = engine.player
    while (cursor < ordered.length - 1 && Math.hypot(player.x - ordered[cursor].x, player.z - ordered[cursor].z) < 0.42) cursor++
    const target = ordered[cursor]
    engine.cameraYaw = Math.atan2(target.x - player.x, target.z - player.z)
    const before = player.airY
    engine.step(dt)
    const dropped = before - player.airY
    if (dropped > worstDrop) worstDrop = dropped
  }
  engine.inputKey('KeyW', false)
  const player = engine.player
  const end = ordered[ordered.length - 1]
  const arrived = Math.hypot(player.x - end.x, player.z - end.z) < 1.35 && Math.abs(player.airY - end.top) < 0.45
  if (!arrived) return { ok: false, why: `stopped at ${player.x.toFixed(2)},${player.z.toFixed(2)} feet ${player.airY.toFixed(2)}, goal ${end.top.toFixed(2)}` }
  if (worstDrop > 0.45) return { ok: false, why: `dropped ${worstDrop.toFixed(2)} m` }
  // Lean into the rail and reverse. Yaw 0 strafes on X, which crosses the flight.
  place(engine, plan.treads[13].x, plan.treads[13].z, plan.treads[13].top, 0)
  const home = engine.player.x
  hold(engine, 'KeyA', Math.max(20, Math.round(0.7 / dt)), dt)
  if (engine.player.airY < plan.treads[13].top - 0.35) return { ok: false, why: `lean dropped to ${engine.player.airY.toFixed(2)}` }
  hold(engine, 'KeyD', Math.max(30, Math.round(1.1 / dt)), dt)
  if (engine.player.airY < plan.treads[13].top - 0.35) return { ok: false, why: 'reverse lean dropped' }
  if (Math.abs(engine.player.x - home) < 0.08) return { ok: false, why: 'reverse did not leave the rail' }
  // Diagonal across the landing, then a camera turn while descending a few steps.
  place(engine, plan.landing.x, plan.landing.z, plan.landing.top, plan.dir > 0 ? 0.8 : 2.4)
  engine.inputKey('KeyW', true)
  engine.inputKey('KeyD', true)
  for (let i = 0; i < Math.round(0.45 / dt); i++) engine.step(dt)
  engine.inputKey('KeyW', false)
  engine.inputKey('KeyD', false)
  if (engine.player.airY < plan.landing.top - 0.4) return { ok: false, why: `landing diagonal dropped to ${engine.player.airY.toFixed(2)}` }
  return { ok: true, why: '' }
}

test('the apothecary landing stops the body and the camera finds clear air', () => {
  const plan = STAIR_PLANS.find((item) => item.building === 'apothecary')!
  const x = 93.5
  const z = 16.2
  const feet = standOn(x, z, plan.landing.top)
  assert.ok(Math.abs(feet - plan.landing.top) < 0.08, `landing support ${feet.toFixed(2)}`)
  const engine = sandbox()
  place(engine, x, z, feet, Math.PI)
  engine.step(1 / 60)
  const player = engine.player
  assert.ok(Math.abs(player.airY - feet) < 0.15, `body fell to ${player.airY.toFixed(2)}`)
  assert.ok(Math.hypot(player.x - x, player.z - z) < 0.35, `body shoved to ${player.x.toFixed(2)},${player.z.toFixed(2)}`)
  const cam = cameraPoint(player.x, player.z, player.airY, Math.PI)
  assert.equal(cam.clear, true, `camera stayed inside a solid near ${cam.x.toFixed(2)},${cam.z.toFixed(2)}`)
  assert.equal(shotBlocked(cam.x, cam.z, cam.y), false)
})

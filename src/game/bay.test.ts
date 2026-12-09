import assert from 'node:assert/strict'
import test from 'node:test'
import { Matrix4, Vector3 } from 'three'
import { BAY, BAY_DOOR, BAY_WINDOW } from '../data/bayManifest.ts'
import { BUILDINGS, INSTANCES, LIGHTS, STAIR_PLANS, beamPose } from '../data/valley.ts'
import { shotBlocked } from '../data/map.ts'
import { composeInstance } from './scene/instanceFit.ts'
import { CAMERA_NEAR, pullCamera } from './cameraRig.ts'
import { GameEngine } from './engine.ts'

function ends(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) {
  const pose = beamPose(a, b)
  const matrix = new Matrix4()
  composeInstance({ asset: 'plank', x: pose.x, y: pose.y, z: pose.z, sx: 0.05, sy: 0.04, sz: pose.len, rx: pose.rx, ry: pose.ry, rz: pose.rz }, matrix)
  const p = new Vector3(0, 0, 0.5).applyMatrix4(matrix)
  const q = new Vector3(0, 0, -0.5).applyMatrix4(matrix)
  const hit = (point: Vector3, goal: { x: number; y: number; z: number }) =>
    Math.hypot(point.x - goal.x, point.y - goal.y, point.z - goal.z)
  return Math.min(hit(p, a) + hit(q, b), hit(p, b) + hit(q, a))
}

test('a shut door frame covers the opening the leaf does not', () => {
  assert.ok(BAY.bay_door_oak.size[0] > BAY_DOOR.opening)
  assert.ok(BAY.bay_door_timber.size[0] > BAY_DOOR.opening)
  assert.ok(BAY.bay_door_stone.size[0] > BAY_DOOR.opening)
  for (const band of BAY_DOOR.bands) {
    const y = (band.y0 + band.y1) / 2
    const leaf = y >= 2.25 ? BAY_DOOR.leafAtArch : BAY_DOOR.leaf
    assert.ok(band.clear <= leaf, `clear ${band.clear} leaves a hole beside the ${leaf} m leaf at ${y}`)
  }
  const glass = BAY.bay_door_oak.parts.filter((part) => part.material === 'glass')
  assert.equal(glass.length, 0)
  assert.ok(BAY.bay_win_oak.parts.some((part) => part.material === 'glass'))
})

test('window panes seat in the frame and the sill is not swapped on an east wall', () => {
  assert.ok(BAY.bay_win_oak.size[0] > BAY_WINDOW.opening)
  const cell = (BAY_WINDOW.clear - BAY_WINDOW.mullion) / 2
  assert.ok(BAY_WINDOW.pane[0] > cell, 'pane is narrower than its opening')
  assert.ok(BAY_WINDOW.pane[1] > 0.3)
  const east = INSTANCES.find((item) => item.asset === 'bay_plinth' && item.ry != null && Math.abs(item.ry + Math.PI / 2) < 0.05 && item.sx > 1)
  assert.ok(east, 'east-wall plinth')
  assert.ok(east.sx > east.sz, `sill axes swapped: ${east.sx} x ${east.sz}`)
  assert.ok(Math.abs(east.sz - (BAY.bay_plinth.size[2])) < 0.02)
})

test('rail endpoints meet on both flight directions', () => {
  const up = ends({ x: 1, y: 1, z: 0 }, { x: 1, y: 1.4, z: 2.2 })
  const down = ends({ x: 4, y: 2.2, z: 3 }, { x: 4, y: 1.1, z: 0.4 })
  const turn = ends({ x: 0, y: 1.5, z: 0 }, { x: 1.6, y: 1.5, z: 0.4 })
  const back = ends({ x: 0, y: 0, z: 0 }, { x: -1.2, y: 0.8, z: -0.5 })
  assert.ok(up < 0.01, String(up))
  assert.ok(down < 0.01, String(down))
  assert.ok(turn < 0.01, String(turn))
  assert.ok(back < 0.01, String(back))
})

test('visible stair contact meets the finished inner wall', () => {
  for (const plan of STAIR_PLANS) {
    const building = BUILDINGS.find((item) => item.id === plan.building)
    assert.ok(building, plan.building)
    const face = plan.exit === 'w' ? building.x1 - 0.406 : building.x0 + 0.406
    assert.ok(Math.abs(plan.wallX - face) < 0.02, `${plan.building} wall ${plan.wallX} vs ${face}`)
    const end = plan.dir > 0 ? building.z1 - 0.406 : building.z0 + 0.406
    assert.ok(Math.abs(plan.wallZ - end) < 0.02, `${plan.building} end ${plan.wallZ} vs ${end}`)
  }
})

test('the inn camera stays out of the east wall through the dogleg', () => {
  const plan = STAIR_PLANS.find((item) => item.building === 'inn')!
  const samples = [...plan.treads, { x: plan.landing.x, z: plan.landing.z, top: plan.landing.top }]
  for (let i = 0; i < samples.length; i++) {
    const here = samples[i]
    const next = samples[Math.min(samples.length - 1, i + 1)]
    const yaw = Math.atan2(next.x - here.x, next.z - here.z)
    for (const pitch of [-0.2, 0, 0.15]) {
      const eye = here.top + 1.62
      const cam = pullCamera({ x: here.x, z: here.z, eye, yaw, pitch, duel: true })
      assert.equal(shotBlocked(cam.x, cam.z, cam.y), false, `${here.x.toFixed(2)},${here.z.toFixed(2)}`)
      assert.equal(shotBlocked(cam.x, cam.z, cam.y - CAMERA_NEAR), false)
    }
  }
})

test('partition trim uses one board on each face and follows the run', () => {
  const boards = INSTANCES.filter((item) => item.asset === 'plank' && Math.abs(item.x - 17.22) < 0.35 && Math.abs(item.z - 7.76) < 0.4)
  assert.ok(boards.length >= 4, `expected both faces, saw ${boards.length}`)
  assert.ok(boards.every((item) => item.sx > 1 && Math.abs((item.ry ?? 0) - Math.PI / 2) < 0.05), 'Z run was yawed off its length')
  const faces = new Set(boards.map((item) => item.x.toFixed(2)))
  assert.ok(faces.size >= 2, `coincident trim at ${[...faces].join(',')}`)
})

test('the inn counter leaves a staff aisle and the passage stays open', () => {
  const bar = INSTANCES.find((item) => item.asset === 'bay_longbar')
  assert.ok(bar, 'counter')
  // Yaw 0 keeps the staff back on the north face. The kitchen wall is the other side of the aisle.
  const back = bar.z - bar.sz / 2
  const wallSouth = 9.02 + 0.203
  const aisle = back - wallSouth
  assert.ok(aisle > 1.0 && aisle < 1.45, `staff space ${aisle.toFixed(2)}`)
  assert.equal(shotBlocked(10.2, wallSouth + 0.45, 3.4), false)
  assert.equal(shotBlocked(bar.x, bar.z, 3.1), true)
  assert.equal(shotBlocked(14, 13, 3.4), false)
})

test('sandbox starts at the inn door and the bar passage is open', () => {
  const engine = new GameEngine({
    playerName: 'Adept',
    archetypeId: 'cinder-warden',
    teamId: 'vesperlyn',
    serverId: 'practice',
    mode: 'sandbox',
  })
  assert.ok(Math.hypot(engine.player.x - 8, engine.player.z - 13) < 2.4, `${engine.player.x},${engine.player.z}`)
  const inn = BUILDINGS.find((item) => item.id === 'inn')!
  assert.ok(Math.abs(engine.player.airY - inn.y) < 1.2)
  engine.player.x = 9.4
  engine.player.z = 13
  engine.player.airY = inn.y + 0.02
  engine.player.vy = 0
  engine.cameraYaw = Math.PI / 2
  engine.inputKey('KeyW', true)
  for (let i = 0; i < 180; i++) engine.step(1 / 60)
  engine.inputKey('KeyW', false)
  assert.ok(engine.player.x > 16, `passage stopped at ${engine.player.x.toFixed(2)},${engine.player.z.toFixed(2)}`)
  assert.ok(engine.player.airY > inn.y - 0.05)
})

test('the east-yard strike is a hole a spell can use and a body cannot', () => {
  const inn = BUILDINGS.find((item) => item.id === 'inn')!
  const x = inn.x1 - 0.203
  const chest = inn.y + 1.4
  assert.equal(INSTANCES.some((item) => item.asset === 'bay_scorch'), false)
  assert.ok(INSTANCES.some((item) => item.asset === 'bay_breach'))
  assert.equal(shotBlocked(x, 15, chest), false, 'chest shot through the breach')
  assert.equal(shotBlocked(x, 15, inn.y + 0.45), true, 'sill')
  assert.equal(shotBlocked(x, 14.2, chest), true, 'jamb')
  assert.equal(shotBlocked(x, 15, inn.y + 2.4), true, 'lintel')
  assert.equal(shotBlocked(x, 15, inn.y + 3.125 + 1.4), true, 'upstairs wall')
  const cool = LIGHTS.find((lamp) => lamp.color === '#9eb4c8')
  assert.ok(cool && (cool.distance ?? 14) < 8)
  const street = LIGHTS.find((lamp) => Math.abs(lamp.x - 108) < 0.1)
  assert.equal(street?.intensity, undefined)
  const body = new GameEngine({
    playerName: 'Adept',
    archetypeId: 'cinder-warden',
    teamId: 'vesperlyn',
    serverId: 'practice',
    mode: 'sandbox',
  })
  body.player.x = 20.2
  body.player.z = 15
  body.player.airY = inn.y + 0.02
  body.player.vy = 0
  body.cameraYaw = Math.PI / 2
  body.inputKey('KeyW', true)
  for (let i = 0; i < 150; i++) body.step(1 / 60)
  body.inputKey('KeyW', false)
  assert.ok(body.player.x < inn.x1 - 0.35, `body left through the breach at ${body.player.x.toFixed(2)}`)
})

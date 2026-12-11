import assert from 'node:assert/strict'
import test from 'node:test'
import { BUILDINGS, INSTANCES, VILLAGE_LANDMARKS, groundY, pathDist, riverDist } from '../data/valley.ts'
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

function has(asset: string, x0: number, z0: number, x1: number, z1: number) {
  return INSTANCES.some((item) => item.asset === asset && item.x > x0 && item.x < x1 && item.z > z0 && item.z < z1)
}

function walk(points: Array<[number, number]>, feet: number) {
  const engine = sandbox()
  const player = engine.player
  player.x = points[0][0]
  player.z = points[0][1]
  player.airY = feet
  player.vy = 0
  engine.velX = 0
  engine.velZ = 0
  let cursor = 1
  let lowest = feet
  engine.inputKey('KeyW', true)
  for (let i = 0; i < 420; i++) {
    const goal = points[Math.min(cursor, points.length - 1)]
    const dx = goal[0] - player.x
    const dz = goal[1] - player.z
    if (Math.hypot(dx, dz) < 0.45 && cursor < points.length - 1) cursor++
    engine.cameraYaw = Math.atan2(dx, dz)
    engine.step(1 / 60)
    lowest = Math.min(lowest, player.airY)
  }
  engine.inputKey('KeyW', false)
  const end = points[points.length - 1]
  return {
    left: Math.hypot(player.x - end[0], player.z - end[1]),
    x: player.x,
    z: player.z,
    feet: player.airY,
    lowest,
  }
}

test('the village keeps the inn at Three Broomsticks and shells for the named shops', () => {
  const inn = BUILDINGS.find((item) => item.id === 'inn')!
  assert.ok(inn && inn.x0 === 8 && inn.z0 === 6)
  for (const id of ['ollivanders', 'zonkos', 'honeydukes', 'hogs-head', 'apothecary', 'gladrags', 'tomes', 'dogweed']) {
    assert.ok(BUILDINGS.some((item) => item.id === id), id)
  }
  const street = walk(
    [
      [5.5, 13],
      [5.5, 20],
      [5.5, 28],
      [8, 33],
    ],
    groundY(5.5, 13),
  )
  assert.ok(street.left < 2.5, `street walk stopped ${street.left.toFixed(2)}m short at ${street.x.toFixed(2)},${street.z.toFixed(2)}`)
})

test('the Hog\'s Head docks stay west of the village on the water', () => {
  const pub = BUILDINGS.find((item) => item.id === 'hogs-head')!
  assert.ok(pub.x1 < -40)
  const dock = walk(
    [
      [-50, 15],
      [-56, 16],
      [-62, 17],
    ],
    groundY(-50, 15),
  )
  assert.ok(dock.x < -55, `dock walk stopped at ${dock.x.toFixed(2)},${dock.z.toFixed(2)}`)
})

test('Honeydukes sits on the northeast square road', () => {
  const sweets = BUILDINGS.find((item) => item.id === 'honeydukes')!
  assert.ok(sweets.x0 > 30 && sweets.z1 < 0)
  assert.ok(BUILDINGS.some((item) => item.id === 'steepley'))
})

test('plaza landmarks and village roads sit on dry ground', () => {
  assert.ok(VILLAGE_LANDMARKS.some((mark) => mark.kind === 'fountain'))
  assert.ok(VILLAGE_LANDMARKS.filter((mark) => mark.kind === 'well').length >= 2)
  for (const mark of VILLAGE_LANDMARKS) {
    // The docks pump is meant to sit on the wet apron; everything else stays dry.
    if (mark.kind === 'pump') continue
    assert.ok(riverDist(mark.x, mark.z) > 5.5, `${mark.id} sits in the river`)
  }
  assert.ok(pathDist(5.5, 13) < 1.2, 'inn west door is on the road')
  assert.ok(pathDist(12, -38) < 1.2, 'north bridge approach is on the road')
  assert.ok(pathDist(34, -12) < 6, 'square is near the square loop')
  assert.ok(groundY(22, -36) < 0.4, 'river channel stays low')
})

test('village lots sit on stepped shelves, not one flat pad', () => {
  const inn = BUILDINGS.find((item) => item.id === 'inn')!
  const honey = BUILDINGS.find((item) => item.id === 'honeydukes')!
  const dogweed = BUILDINGS.find((item) => item.id === 'dogweed')!
  const tomes = BUILDINGS.find((item) => item.id === 'tomes')!
  assert.ok(honey.y - inn.y > 2.2, `honeydukes only ${((honey.y - inn.y).toFixed(2))}m above the inn`)
  assert.ok(dogweed.y - inn.y > 4.5, `dogweed only ${((dogweed.y - inn.y).toFixed(2))}m above the inn`)
  assert.ok(inn.y - tomes.y > 0.4, 'south gate should sit below the inn shelf')
  assert.ok(groundY(34, -12) - groundY(5.5, 13) > 1.0, 'square shelf should rise above the inn street')
})

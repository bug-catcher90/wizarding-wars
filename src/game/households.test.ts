import assert from 'node:assert/strict'
import test from 'node:test'
import { BUILDINGS, INSTANCES, groundY } from '../data/valley.ts'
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

test('the two houses keep a different household and a clear door-to-door walk', () => {
  assert.ok(has('sewbench', 10, -16, 20, -4), 'north sewing bench')
  assert.ok(has('cloak', 10, -16, 20, -4), 'north cloak')
  assert.ok(has('dining', 10, -16, 20, -4), 'north table')
  assert.ok(has('bedstead', 10, -16, 20, -4), 'north bed')
  assert.ok(has('hearth', 10, -16, 20, -4), 'north hearth')
  assert.ok(has('wallbench', 8, 26, 18, 38), 'south bench')
  assert.ok(has('dresser', 8, 26, 18, 38), 'south dresser')
  assert.ok(has('screen', 8, 26, 18, 38), 'south screen')
  assert.ok(has('coats', 8, 26, 18, 38), 'south coats')
  assert.ok(has('chest', 8, 26, 18, 38), 'south chest')
  assert.equal(has('hearth', 8, 26, 18, 38), false, 'south house is not a second hearth room')
  assert.equal(has('sewbench', 8, 26, 18, 38), false)

  const north = walk(
    [
      [15, -5.2],
      [15, -10],
      [18.4, -10],
      [19.2, -10],
    ],
    2.37,
  )
  assert.ok(north.left < 0.9, `north route stopped ${north.left.toFixed(2)}m short at ${north.x.toFixed(2)},${north.z.toFixed(2)}`)
  assert.ok(north.lowest > 1.9, `north route dropped to ${north.lowest.toFixed(2)}`)

  const south = walk(
    [
      [9.2, 32],
      [12.2, 32],
      [13, 35.2],
      [13, 37.1],
    ],
    2.37,
  )
  assert.ok(south.left < 0.9, `south route stopped ${south.left.toFixed(2)}m short at ${south.x.toFixed(2)},${south.z.toFixed(2)}`)
  assert.ok(south.lowest > 1.9, `south route dropped to ${south.lowest.toFixed(2)}`)
})

test('the workshop south stoop is walkable and the interior stays sealed', () => {
  const workshop = BUILDINGS.find((item) => item.id === 'workshop')!
  assert.ok(Math.abs(groundY(94, -90) - (workshop.y + 0.02)) < 0.02, 'terrain bled through the workshop floor')
  const approach = walk(
    [
      [94, -76],
      [94, -79],
      [94, -81],
      [94, -83.4],
    ],
    groundY(94, -76),
  )
  assert.ok(approach.feet > workshop.y - 0.2, `stoop left the player at ${approach.feet.toFixed(2)} near ${approach.x.toFixed(2)},${approach.z.toFixed(2)}`)
  assert.ok(approach.feet > groundY(94, -76) + 0.8, 'the approach did not climb the grade')
  assert.ok(approach.z < -81.3, `player did not reach the threshold, stopped at z ${approach.z.toFixed(2)}`)
})

test('the apothecary herb bed is three clusters, not reed poles', () => {
  const bed = INSTANCES.filter((item) => item.x > 97 && item.x < 99.6 && item.z > 8 && item.z < 16)
  const kinds = new Set(bed.map((item) => item.asset))
  assert.ok(kinds.has('leafwide') && kinds.has('bloom') && kinds.has('woody'), `herb bed is ${[...kinds].join(',')}`)
  assert.equal(kinds.has('reed'), false)
  assert.ok(has('cabinet', 82, 4, 96, 18))
  assert.ok(has('desk', 82, 4, 96, 18))
  assert.ok(has('bedstead', 82, 4, 96, 18))
})

import assert from 'node:assert/strict'
import test from 'node:test'
import { BALANCE } from '../data/balance.ts'
import { BUILDINGS, ENTRANCES, groundY, type Entrance } from '../data/bellhollow.ts'
import { headClearance, moveBody, standOn } from '../data/map.ts'

const BODY = BALANCE.body

function approach(door: Entrance, dir: 1 | -1, offset: number) {
  const px = -door.nz
  const pz = door.nx
  const along = dir * 1.55
  return {
    x: door.x + door.nx * along + px * offset,
    z: door.z + door.nz * along + pz * offset,
  }
}

function walk(from: { x: number; z: number }, to: { x: number; z: number }, step: number, body: number) {
  let x = from.x
  let z = from.z
  let feet = standOn(x, z, groundY(x, z))
  for (let i = 0; i < 80; i++) {
    const dx = to.x - x
    const dz = to.z - z
    const len = Math.hypot(dx, dz)
    if (len < 0.2) return { ok: true, x, z, feet }
    const dist = Math.min(step, len)
    const nx = x + (dx / len) * dist
    const nz = z + (dz / len) * dist
    const moved = moveBody(nx, nz, BODY.radius, feet, body, x, z)
    if (Math.hypot(moved.x - nx, moved.z - nz) > 0.12) return { ok: false, x: moved.x, z: moved.z, feet }
    const nextFeet = standOn(moved.x, moved.z, feet)
    if (nextFeet > feet + 0.36) return { ok: false, x: moved.x, z: moved.z, feet }
    x = moved.x
    z = moved.z
    feet = nextFeet
  }
  return { ok: Math.hypot(x - to.x, z - to.z) < 0.45, x, z, feet }
}

function cross(door: Entrance, way: 'in' | 'out', step: number, body: number, offset = 0) {
  const outside = approach(door, 1, offset)
  const inside = approach(door, -1, offset)
  const from = way === 'in' ? outside : inside
  const to = way === 'in' ? inside : outside
  return walk(from, to, step, body)
}

test('every entrance can be walked, sprinted, and crouched both ways', () => {
  assert.ok(ENTRANCES.length >= 16)
  const failed: string[] = []
  for (const door of ENTRANCES) {
    const label = `${door.building} ${door.side}`
    const cases = [
      ['in walk', cross(door, 'in', 0.14, BODY.stand)],
      ['out walk', cross(door, 'out', 0.14, BODY.stand)],
      ['in sprint', cross(door, 'in', 0.24, BODY.stand)],
      ['out sprint', cross(door, 'out', 0.24, BODY.stand)],
      ['in crouch', cross(door, 'in', 0.1, BODY.crouch)],
      ['in off-center', cross(door, 'in', 0.14, BODY.stand, 0.22)],
      ['out off-center', cross(door, 'out', 0.14, BODY.stand, -0.22)],
    ] as const
    for (const [name, result] of cases) {
      if (!result.ok) failed.push(`${label} ${name} at ${result.x.toFixed(2)},${result.z.toFixed(2)}`)
    }
  }
  assert.deepEqual(failed, [])
})

test('combat interiors register two connected entrances', () => {
  const combat = BUILDINGS.filter((b) => b.combat)
  assert.ok(combat.length >= 10)
  for (const building of combat) {
    const doors = ENTRANCES.filter((e) => e.building === building.id)
    assert.ok(doors.length >= 2, `${building.id} has ${doors.length} entrance`)
    const a = approach(doors[0], -1, 0)
    const b = approach(doors[1], -1, 0)
    const via = [
      { x: (building.x0 + building.x1) / 2, z: building.z0 + 1.4 },
      { x: (building.x0 + building.x1) / 2, z: building.z1 - 1.4 },
      { x: building.x0 + 1.4, z: (building.z0 + building.z1) / 2 },
      { x: building.x1 - 1.4, z: (building.z0 + building.z1) / 2 },
    ]
    const direct = walk(a, b, 0.18, BODY.stand)
    let linked = direct.ok
    if (!linked) {
      for (const point of via) {
        const first = walk(a, point, 0.18, BODY.stand)
        if (!first.ok) continue
        const second = walk(point, b, 0.18, BODY.stand)
        if (second.ok) {
          linked = true
          break
        }
      }
    }
    assert.ok(linked, `${building.id} interiors do not connect (${direct.x.toFixed(1)},${direct.z.toFixed(1)})`)
  }
})

test('the north-house approach facing the inn is a clear walk', () => {
  const door = ENTRANCES.find((e) => e.building === 'north-house' && e.side === 's')!
  const inn = BUILDINGS.find((b) => b.id === 'inn')!
  assert.ok(door.z < inn.z0 - 6, `south door z ${door.z} is still against the inn at ${inn.z0}`)
  const from = { x: door.x, z: (door.z + inn.z0) / 2 }
  const into = approach(door, -1, 0)
  const crossed = walk(from, into, 0.2, BODY.stand)
  assert.ok(crossed.ok, `approach blocked at ${crossed.x.toFixed(2)},${crossed.z.toFixed(2)}`)
  const side = walk({ x: door.x + 0.35, z: from.z }, { x: door.x + 0.35, z: into.z }, 0.24, BODY.stand)
  assert.ok(side.ok, `off-center approach blocked at ${side.x.toFixed(2)},${side.z.toFixed(2)}`)
})

test('standing headroom holds under lofts, lintels, stairs, and open ground', () => {
  const shop = BUILDINGS.find((b) => b.id === 'shop')!
  const loft = headClearance(-12, 12, BODY.radius, shop.y)
  assert.ok(loft >= BODY.stand - 0.05, `shop loft clearance ${loft.toFixed(2)}`)
  assert.ok(loft < 3.4, `shop loft should be the ceiling, got ${loft.toFixed(2)}`)
  assert.ok(loft > BODY.crouch, 'crouch fits under the loft')

  const sky = headClearance(0, 30, BODY.radius, groundY(0, 30))
  assert.ok(sky > 6, `open street headroom ${sky.toFixed(2)}`)

  for (const door of ENTRANCES) {
    const room = headClearance(door.x, door.z, BODY.radius, groundY(door.x, door.z))
    assert.ok(room >= BODY.stand - 0.05, `${door.building} ${door.side} lintel clearance ${room.toFixed(2)}`)
  }

  const inn = BUILDINGS.find((b) => b.id === 'inn')!
  const underStair = headClearance(19.2, 10.75, BODY.radius, inn.y)
  assert.ok(underStair < BODY.stand, `stair underside should stop a standing body, clearance ${underStair.toFixed(2)}`)
  assert.ok(underStair + 0.05 >= BODY.crouch, `crouch should fit under that tread, clearance ${underStair.toFixed(2)}`)
  const ducked = moveBody(19.2, 10.75, BODY.radius, inn.y, BODY.crouch, 19.2, 9.6)
  assert.ok(Math.abs(ducked.z - 10.75) < 0.2, 'crouch cannot pass under the stair')
  const upright = moveBody(19.2, 10.75, BODY.radius, inn.y, BODY.stand, 19.2, 9.6)
  assert.ok(Math.abs(upright.z - 10.75) > 0.2, 'standing body walked through a low stair')

  let x = 19.2
  let z = 7.15
  let feet = inn.y
  let peak = feet
  for (let i = 0; i < 48; i++) {
    const destZ = z + 0.14
    const moved = moveBody(x, destZ, BODY.radius, feet, BODY.stand, x, z)
    assert.ok(Math.abs(moved.z - destZ) < 0.08, `inn stair ${i} rejected at z ${z.toFixed(2)}`)
    x = moved.x
    z = moved.z
    feet = standOn(x, z, feet)
    peak = Math.max(peak, feet)
    const room = headClearance(x, z, BODY.radius, feet)
    assert.ok(room >= BODY.stand - 0.05, `inn stair headroom ${room.toFixed(2)} at z ${z.toFixed(2)}`)
  }
  assert.ok(peak > inn.y + 2.2, `inn stair rise ${(peak - inn.y).toFixed(2)}`)
})

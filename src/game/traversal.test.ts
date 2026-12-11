import assert from 'node:assert/strict'
import test from 'node:test'
import { BALANCE } from '../data/balance.ts'
import { BUILDINGS, ENTRANCES, groundY, type Entrance } from '../data/bellhollow.ts'
import { BELLHOLLOW_SOLIDS, INSTANCES, STAIR_PLANS } from '../data/valley.ts'
import { BELLHOLLOW_VIEWS } from '../data/bellhollow.ts'
import { headClearance, lastBlocker, moveBody, shotBlocked, standOn, sweepBlocked } from '../data/map.ts'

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

function walk(from: { x: number; z: number }, to: { x: number; z: number }, step: number, body: number, startFeet?: number) {
  let x = from.x
  let z = from.z
  let feet = startFeet ?? standOn(x, z, groundY(x, z))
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
    if ((door.floor ?? 0) > 0) continue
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
    const doors = ENTRANCES.filter((e) => e.building === building.id && (e.floor ?? 0) === 0)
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

test('the zonkos approach north of the inn is a clear walk', () => {
  const door = ENTRANCES.find((e) => e.building === 'zonkos' && e.side === 's')!
  const inn = BUILDINGS.find((b) => b.id === 'inn')!
  assert.ok(door.z < inn.z0 - 2, `zonkos door z ${door.z} is still against the inn at ${inn.z0}`)
  const from = { x: door.x, z: (door.z + inn.z0) / 2 }
  const into = approach(door, 1, 0)
  const crossed = walk(from, into, 0.2, BODY.stand)
  assert.ok(crossed.ok, `approach blocked at ${crossed.x.toFixed(2)},${crossed.z.toFixed(2)}`)
})

test('standing headroom holds under the inn loft, lintels, stairs, and open ground', () => {
  const inn = BUILDINGS.find((b) => b.id === 'inn')!
  // East of the open well — solid gallery floor overhead.
  const loft = headClearance(18, 14, BODY.radius, inn.y)
  assert.ok(loft >= BODY.stand - 0.05, `inn loft clearance ${loft.toFixed(2)}`)
  assert.ok(loft < 3.4, `inn loft should be the ceiling, got ${loft.toFixed(2)}`)

  const sky = headClearance(5, 28, BODY.radius, groundY(5, 28))
  assert.ok(sky > 6, `open street headroom ${sky.toFixed(2)}`)

  for (const door of ENTRANCES) {
    if ((door.floor ?? 0) > 0) continue
    const room = headClearance(door.x, door.z, BODY.radius, groundY(door.x, door.z))
    assert.ok(room >= BODY.stand - 0.05, `${door.building} ${door.side} lintel clearance ${room.toFixed(2)}`)
  }

  const plan = STAIR_PLANS.find((item) => item.building === 'inn')!
  const low = plan.treads.find((tread) => Math.abs(tread.top - (plan.base + plan.rise * 9)) < 0.02)!
  const underStair = headClearance(low.x, low.z, BODY.radius, inn.y)
  assert.ok(underStair < BODY.stand, `stair underside should stop a standing body, clearance ${underStair.toFixed(2)}`)
  assert.ok(underStair + 0.05 >= BODY.crouch, `crouch should fit under that tread, clearance ${underStair.toFixed(2)}`)
  const ducked = moveBody(low.x, low.z, BODY.radius, inn.y, BODY.crouch, low.x, low.z - 0.7)
  assert.ok(Math.hypot(ducked.x - low.x, ducked.z - low.z) < 0.12, 'crouch cannot pass under the stair')
  const upright = moveBody(low.x, low.z, BODY.radius, inn.y, BODY.stand, low.x, low.z - 0.7)
  assert.ok(Math.hypot(upright.x - low.x, upright.z - low.z) > 0.05, 'standing body walked through a low stair')
  assert.equal(lastBlocker()?.stair, true)

  let x = plan.treads[0].x
  let z = plan.treads[0].z - plan.dir * 0.45
  let feet = inn.y
  let peak = feet
  const route = [...plan.treads.slice(0, 9), { x: plan.landing.x, z: plan.landing.z, top: plan.landing.top }, ...plan.treads.slice(9)]
  for (let i = 0; i < route.length; i++) {
    const step = route[i]
    const moved = moveBody(step.x, step.z, BODY.radius, feet, BODY.stand, x, z)
    assert.ok(Math.hypot(moved.x - step.x, moved.z - step.z) < 0.2, `inn stair ${i} rejected at ${step.x.toFixed(2)},${step.z.toFixed(2)}`)
    x = moved.x
    z = moved.z
    feet = standOn(x, z, feet)
    peak = Math.max(peak, feet)
    const room = headClearance(x, z, BODY.radius, feet)
    assert.ok(room >= BODY.stand - 0.05, `inn stair headroom ${room.toFixed(2)} at ${z.toFixed(2)}`)
  }
  assert.ok(peak > inn.y + 2.2, `inn stair rise ${(peak - inn.y).toFixed(2)}`)
})

test('the inn stair opening does not keep a loft tile', () => {
  const inn = BUILDINGS.find((b) => b.id === 'inn')!
  const plan = STAIR_PLANS.find((item) => item.building === 'inn')!
  const loft = inn.y + inn.storey
  const x = plan.landing.x
  const z = plan.landing.z
  const visual = INSTANCES.filter(
    (item) => item.asset === 'floor' && Math.abs(item.x - x) <= item.sx / 2 && Math.abs(item.z - z) <= item.sz / 2 && Math.abs(item.y + item.sy / 2 - loft) < 0.08,
  )
  assert.equal(visual.length, 0, 'the reproduced point still has a loft tile')
  const stood = standOn(x, z, loft)
  assert.ok(stood < loft - 1, `standOn returned ${stood.toFixed(3)} on a missing tile`)
  assert.ok(Math.abs(stood - inn.y) < 0.25, `standOn returned ${stood.toFixed(3)}, ground storey is ${inn.y.toFixed(3)}`)
})

test('upper floors and their collision use the same clipped rectangles', () => {
  const problems: string[] = []
  const tileTop = (item: (typeof INSTANCES)[number]) => item.y + item.sy / 2
  for (const item of INSTANCES) {
    if (item.asset !== 'floor' || item.sx < 0.14 || item.sz < 0.14) continue
    const top = tileTop(item)
    const host = BUILDINGS.find((b) => item.x > b.x0 - 0.05 && item.x < b.x1 + 0.05 && item.z > b.z0 - 0.05 && item.z < b.z1 + 0.05)
    if (!host || top < host.y + 1) continue
    if (Math.abs(top - (host.y + host.floors * host.storey)) < 0.08) continue
    const samples = [
      [item.x, item.z],
      [item.x - item.sx / 2 + 0.06, item.z - item.sz / 2 + 0.06],
      [item.x + item.sx / 2 - 0.06, item.z - item.sz / 2 + 0.06],
      [item.x - item.sx / 2 + 0.06, item.z + item.sz / 2 - 0.06],
      [item.x + item.sx / 2 - 0.06, item.z + item.sz / 2 - 0.06],
    ]
    for (const [x, z] of samples) {
      const stood = standOn(x, z, top)
      if (Math.abs(stood - top) > 0.04) problems.push(`tile ${x.toFixed(2)},${z.toFixed(2)} top ${top.toFixed(3)} stand ${stood.toFixed(3)}`)
    }
  }
  for (const solid of BELLHOLLOW_SOLIDS) {
    if (!solid.climb || solid.inset !== 0.02 || solid.stair) continue
    const indoors = BUILDINGS.some((b) => solid.x > b.x0 + 0.02 && solid.x < b.x1 - 0.02 && solid.z > b.z0 + 0.02 && solid.z < b.z1 - 0.02)
    if (!indoors) continue
    const covered = INSTANCES.some(
      (item) => item.asset === 'floor' && Math.abs(item.x - solid.x) <= item.sx / 2 && Math.abs(item.z - solid.z) <= item.sz / 2 && Math.abs(tileTop(item) - solid.h) < 0.04,
    )
    if (!covered) problems.push(`solid ${solid.x.toFixed(2)},${solid.z.toFixed(2)} h ${solid.h.toFixed(3)} has no tile`)
  }
  assert.deepEqual(problems.slice(0, 8), [])
})

test('a fast bolt still hits a thin wall between samples', () => {
  const inn = BUILDINGS.find((b) => b.id === 'inn')!
  const wall = BELLHOLLOW_SOLIDS.find(
    (solid) =>
      Math.min(solid.w, solid.d) < 0.7 &&
      Math.max(solid.w, solid.d) > 2 &&
      (solid.h ?? 0) - (solid.base ?? 0) > 2 &&
      !solid.pass &&
      !solid.stair &&
      !solid.climb &&
      solid.x > inn.x0 - 0.5 &&
      solid.x < inn.x1 + 0.5 &&
      solid.z > inn.z0 - 0.5 &&
      solid.z < inn.z1 + 0.5,
  )
  assert.ok(wall)
  const y = (wall!.base ?? 0) + 1.2
  const thinX = wall!.w < wall!.d
  const start = thinX ? wall!.x - wall!.w / 2 - 3 : wall!.x
  const end = thinX ? wall!.x + wall!.w / 2 + 3 : wall!.x
  const z0 = thinX ? wall!.z : wall!.z - wall!.d / 2 - 3
  const z1 = thinX ? wall!.z : wall!.z + wall!.d / 2 + 3
  const hit = sweepBlocked(start, y, z0, end, y, z1)
  assert.ok(hit, 'the segment missed the wall')
  assert.ok(hit!.t > 0.05 && hit!.t < 0.95)
  assert.ok(shotBlocked(hit!.x, hit!.z, hit!.y))
})

test('the docks inspection camera is not inside a wall', () => {
  const view = BELLHOLLOW_VIEWS.cloister
  const eye = (view.y ?? groundY(view.x, view.z)) + BALANCE.body.eye
  assert.equal(shotBlocked(view.x, view.z, eye), false)
})

test('named village shells keep two ground entrances', () => {
  for (const id of ['inn', 'ollivanders', 'honeydukes', 'hogs-head']) {
    const doors = ENTRANCES.filter((e) => e.building === id && (e.floor ?? 0) === 0)
    assert.ok(doors.length >= 2, `${id} doors ${doors.length}`)
  }
})

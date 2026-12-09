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

test('the north-house approach facing the inn is a clear walk', () => {
  const door = ENTRANCES.find((e) => e.building === 'north-house' && e.side === 's')!
  const inn = BUILDINGS.find((b) => b.id === 'inn')!
  assert.ok(door.z < inn.z0 - 6, `south door z ${door.z} is still against the inn at ${inn.z0}`)
  const from = { x: door.x, z: (door.z + inn.z0) / 2 }
  const into = approach(door, -1, 0)
  const crossed = walk(from, into, 0.2, BODY.stand)
  assert.ok(crossed.ok, `approach blocked at ${crossed.x.toFixed(2)},${crossed.z.toFixed(2)}`)
  const side = walk({ x: door.x + 0.18, z: from.z }, { x: door.x + 0.18, z: into.z }, 0.24, BODY.stand)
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
    if ((door.floor ?? 0) > 0) continue
    const room = headClearance(door.x, door.z, BODY.radius, groundY(door.x, door.z))
    assert.ok(room >= BODY.stand - 0.05, `${door.building} ${door.side} lintel clearance ${room.toFixed(2)}`)
  }

  const inn = BUILDINGS.find((b) => b.id === 'inn')!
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

test('the shop stair opening does not keep a loft tile', () => {
  const shop = BUILDINGS.find((b) => b.id === 'shop')!
  const plan = STAIR_PLANS.find((item) => item.building === 'shop')!
  const loft = shop.y + shop.storey
  const x = plan.landing.x
  const z = plan.landing.z
  const visual = INSTANCES.filter(
    (item) => item.asset === 'floor' && Math.abs(item.x - x) <= item.sx / 2 && Math.abs(item.z - z) <= item.sz / 2 && Math.abs(item.y + item.sy / 2 - loft) < 0.08,
  )
  assert.equal(visual.length, 0, 'the reproduced point still has a loft tile')
  const stood = standOn(x, z, loft)
  assert.ok(stood < loft - 1, `standOn returned ${stood.toFixed(3)} on a missing tile`)
  assert.ok(Math.abs(stood - shop.y) < 0.25, `standOn returned ${stood.toFixed(3)}, ground storey is ${shop.y.toFixed(3)}`)
  const onLoft = standOn(-12, 12, loft)
  assert.ok(Math.abs(onLoft - loft) < 0.04, `loft walk surface ${onLoft.toFixed(3)}`)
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

test('the shop loft door opens onto the balcony', () => {
  const door = ENTRANCES.find((e) => e.building === 'shop' && e.side === 'e' && e.floor === 1)
  assert.ok(door?.open, 'shop balcony door is missing')
  const shop = BUILDINGS.find((b) => b.id === 'shop')!
  const loft = shop.y + shop.storey
  const inside = approach(door!, -1, 0)
  const outside = approach(door!, 1, 0)
  const out = walk(inside, outside, 0.14, BODY.stand, loft)
  assert.ok(out.ok, `balcony exit blocked at ${out.x.toFixed(2)},${out.z.toFixed(2)} feet ${out.feet.toFixed(2)}`)
  assert.ok(Math.abs(out.feet - loft) < 0.2, `left the loft at ${out.feet.toFixed(2)}`)
  const back = walk(outside, inside, 0.14, BODY.stand, loft)
  assert.ok(back.ok, `balcony entry blocked at ${back.x.toFixed(2)},${back.z.toFixed(2)}`)
  assert.ok(Math.abs(back.feet - loft) < 0.2, `fell to ${back.feet.toFixed(2)}`)
})

test('a fast bolt still hits a thin wall between samples', () => {
  const wall = BELLHOLLOW_SOLIDS.find((solid) => solid.w < 0.7 && solid.d > 2 && (solid.h ?? 0) > 2 && !solid.pass)
  assert.ok(wall)
  const y = (wall!.base ?? 0) + 1.2
  const start = wall!.x - wall!.w / 2 - 3
  const end = wall!.x + wall!.w / 2 + 3
  const hit = sweepBlocked(start, y, wall!.z, end, y, wall!.z)
  assert.ok(hit, 'the segment missed the wall')
  assert.ok(hit!.t > 0.05 && hit!.t < 0.95)
  assert.ok(shotBlocked(hit!.x, hit!.z, hit!.y))
})

test('the cloister inspection camera is not inside a wall', () => {
  const view = BELLHOLLOW_VIEWS.cloister
  const eye = (view.y ?? groundY(view.x, view.z)) + BALANCE.body.eye
  assert.equal(shotBlocked(view.x, view.z, eye), false)
})

test('church doors stay centered and the watchtower passage keeps its width', () => {
  for (const door of ENTRANCES.filter((e) => e.building === 'church' && (e.floor ?? 0) === 0)) {
    assert.ok(Math.abs(door.at + 26) < 0.05, `${door.side} door at ${door.at}`)
  }
  const tower = ENTRANCES.find((e) => e.building === 'watchtower' && (e.floor ?? 0) === 0)
  assert.ok(tower && Math.abs((tower.gap ?? 0) - 2.2) < 0.05, `watchtower gap ${tower?.gap}`)
})

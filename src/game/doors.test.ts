import assert from 'node:assert/strict'
import test from 'node:test'
import { DOOR_SPECS, ENTRANCES } from '../data/bellhollow.ts'
import { moveBody, shotBlocked, sweepBlocked } from '../data/map.ts'
import { doorById, doorCenter, doorStates, openAllDoors, requestOpen, resetDoors, tickDoors, toggleDoor } from './doors.ts'

function pump(steps: number, actors: Parameters<typeof tickDoors>[1] = []) {
  for (let i = 0; i < steps; i++) tickDoors(1 / 60, actors)
}

function crossed(spec: (typeof DOOR_SPECS)[number], line: ReturnType<typeof across>) {
  let x = line.from.x
  let z = line.from.z
  for (let i = 0; i < 12; i++) {
    const nx = x + (line.to.x - line.from.x) / 12
    const nz = z + (line.to.z - line.from.z) / 12
    const moved = moveBody(nx, nz, 0.28, spec.hy, 1.65, x, z)
    if (Math.hypot(moved.x - nx, moved.z - nz) > 0.08) return false
    x = moved.x
    z = moved.z
  }
  return Math.hypot(x - line.to.x, z - line.to.z) < 0.25
}

function across(spec: (typeof DOOR_SPECS)[number]) {
  const yaw = spec.closed
  const ox = Math.sin(yaw)
  const oz = Math.cos(yaw)
  const door = doorById(spec.id)!
  const center = doorCenter(door)
  return {
    from: { x: center.x - ox * 0.85, z: center.z - oz * 0.85 },
    to: { x: center.x + ox * 0.85, z: center.z + oz * 0.85 },
    center,
    chest: spec.hy + 1.05,
  }
}

test('hinged leaves block, swing clear, reverse, and refuse a body', () => {
  resetDoors(DOOR_SPECS)
  try {
    const balcony = ENTRANCES.find((e) => e.building === 'shop' && (e.floor ?? 0) === 1)
    assert.equal(balcony?.open, true)
    assert.equal(
      DOOR_SPECS.some((d) => d.building === 'shop' && d.floor === 1),
      false,
    )
    assert.ok(DOOR_SPECS.length >= 8)

    const northSouth = DOOR_SPECS.find((d) => Math.abs(d.closed) < 0.01)
    const eastWest = DOOR_SPECS.find((d) => Math.abs(d.closed + Math.PI / 2) < 0.01)
    assert.ok(northSouth && eastWest)

    for (const spec of [northSouth, eastWest]) {
      const line = across(spec)
      assert.equal(shotBlocked(line.center.x, line.center.z, line.chest), true, `${spec.id} closed`)
      assert.equal(crossed(spec, line), false, `${spec.id} stops a body`)
      assert.ok(sweepBlocked(line.from.x, line.chest, line.from.z, line.to.x, line.chest, line.to.z), `${spec.id} stops a bolt`)

      requestOpen(spec.id)
      pump(50)
      const opened = doorById(spec.id)!
      assert.ok(Math.abs(opened.angle - spec.open) < 0.08, `${spec.id} opens`)
      assert.equal(shotBlocked(line.center.x, line.center.z, line.chest), false, `${spec.id} doorway`)
      assert.equal(crossed(spec, line), true, `${spec.id} can be walked`)
      assert.equal(sweepBlocked(line.from.x, line.chest, line.from.z, line.to.x, line.chest, line.to.z), null, `${spec.id} bolt`)

      toggleDoor(spec.id)
      pump(8)
      const closing = doorById(spec.id)!
      const mid = closing.angle
      toggleDoor(spec.id)
      pump(8)
      const reversed = doorById(spec.id)!
      assert.ok(Math.abs(reversed.target - spec.open) < 0.001, `${spec.id} reverses toward open`)
      assert.ok(Math.abs(reversed.angle - mid) > 0.01, `${spec.id} keeps moving after the reverse`)
    }

    const spec = northSouth
    resetDoors(DOOR_SPECS)
    const reach = spec.width * 0.55
    const body = {
      x: spec.hx + Math.cos(spec.open) * reach,
      z: spec.hz - Math.sin(spec.open) * reach,
      feet: spec.hy,
      body: 1.7,
      r: 0.34,
      alive: true,
    }
    requestOpen(spec.id)
    pump(60, [body])
    const stalled = doorById(spec.id)!
    assert.ok(Math.abs(stalled.angle - spec.open) > 0.25, 'a body in the swing pauses the leaf')
    assert.equal(stalled.blocked, true)

    resetDoors(DOOR_SPECS)
    assert.ok(doorStates().every((door) => Math.abs(door.angle - door.spec.closed) < 0.001))
  } finally {
    openAllDoors()
  }
})

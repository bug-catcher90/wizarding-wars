import assert from 'node:assert/strict'
import test from 'node:test'
import { BUILDINGS } from './valley.ts'
import { renderedTerrainY } from './terrainSeal.ts'

const spots = [
  { name: 'shop', x: -17.35, z: 6.65 },
  { name: 'lodge', x: -88.7, z: -89.35 },
  { name: 'storehouse', x: 111.9, z: 70.65 },
]

test('enclosed floors are not covered by terrain triangles', () => {
  for (const spot of spots) {
    const host = BUILDINGS.find((b) => b.id === spot.name || (spot.x > b.x0 && spot.x < b.x1 && spot.z > b.z0 && spot.z < b.z1))
    assert.ok(host, spot.name)
    const floor = host!.y + 0.02
    const y = renderedTerrainY(spot.x, spot.z)
    assert.ok(y == null || y < floor - 0.05, `${spot.name} terrain ${y} rises through floor ${floor.toFixed(2)}`)
    assert.ok(Math.hypot(spot.x - (host!.x0 + host!.x1) / 2, spot.z - (host!.z0 + host!.z1) / 2) > 0.65)
  }
})

test('the street outside a door still has terrain', () => {
  const y = renderedTerrainY(-12, 4.2)
  assert.ok(y != null && y > 0.2, `shop approach terrain ${y}`)
})

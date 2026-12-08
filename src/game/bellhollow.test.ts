import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ALIGN_POINTS,
  BELLHOLLOW_BOUND,
  BELLHOLLOW_EXITS,
  BELLHOLLOW_FINALS,
  BELLHOLLOW_LOADOUTS,
  BELLHOLLOW_LOOT,
  BELLHOLLOW_SOLIDS,
  BELLHOLLOW_SPAWNS,
  BRIDGES,
  PROBES,
  groundY,
  inWater,
  mapToPixel,
  pixelToMap,
  riverRoadFaults,
} from '../data/bellhollow.ts'
import { BALANCE } from '../data/balance.ts'
import { bindWorld, moveBody, shotBlocked, standOn } from '../data/map.ts'
import { GameEngine } from './engine.ts'

function clear(x: number, z: number, r = BALANCE.body.radius) {
  const feet = standOn(x, z, 0)
  const moved = moveBody(x, z, r, feet)
  return Math.hypot(moved.x - x, moved.z - z) < 0.05
}

function sees(ax: number, az: number, bx: number, bz: number) {
  const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.6)
  for (let i = 1; i < steps; i++) {
    const t = i / steps
    const x = ax + (bx - ax) * t
    const z = az + (bz - az) * t
    if (shotBlocked(x, z, standOn(x, z, 0) + 1.4)) return false
  }
  return true
}

test('Bellhollow spawns, exits, loot, and the veil are playable', () => {
  bindWorld(BELLHOLLOW_SOLIDS, BELLHOLLOW_BOUND)
  assert.equal(BELLHOLLOW_SPAWNS.length, 16)
  for (const spot of BELLHOLLOW_SPAWNS) {
    assert.ok(clear(spot.x, spot.z), `${spot.district} spawn ${spot.x},${spot.z} is inside a wall`)
    assert.ok(Math.abs(spot.x) < BELLHOLLOW_BOUND && Math.abs(spot.z) < BELLHOLLOW_BOUND)
  }
  for (const district of Object.keys(BELLHOLLOW_EXITS)) {
    const home = BELLHOLLOW_SPAWNS.find((s) => s.district === district)!
    for (const exit of BELLHOLLOW_EXITS[district]) {
      let x = home.x
      let z = home.z
      const dx = exit.x - x
      const dz = exit.z - z
      const len = Math.hypot(dx, dz)
      const steps = Math.ceil(len / 0.35)
      for (let i = 0; i < steps; i++) {
        const feet = standOn(x, z, 0)
        const next = moveBody(x + dx / steps, z + dz / steps, BALANCE.body.radius, feet, BALANCE.body.stand, x, z)
        x = next.x
        z = next.z
      }
      assert.ok(Math.hypot(x - exit.x, z - exit.z) < 2.2, `${district} cannot reach ${exit.x},${exit.z} (stuck ${x.toFixed(1)},${z.toFixed(1)})`)
    }
  }
  const groups = ['whisperwood', 'quarry', 'millbank', 'farm']
  for (let i = 0; i < groups.length; i++) {
    for (let j = i + 1; j < groups.length; j++) {
      const a = BELLHOLLOW_SPAWNS.find((s) => s.district === groups[i])!
      const b = BELLHOLLOW_SPAWNS.find((s) => s.district === groups[j])!
      assert.equal(sees(a.x, a.z, b.x, b.z), false, `${groups[i]} can see ${groups[j]}`)
    }
  }
  for (const site of BELLHOLLOW_LOADOUTS) {
    assert.ok(clear(site.x, site.z, 0.8), site.id)
    assert.ok(clear(site.x + 4, site.z, 0.4) && clear(site.x, site.z + 4, 0.4), `${site.id} needs two approaches`)
  }
  for (const spot of BELLHOLLOW_LOOT) assert.ok(clear(spot.x, spot.z, 0.3), spot.id)
  const starts = ['whisperwood', 'quarry', 'millbank', 'farm']
  const chests = starts.map((d) => BELLHOLLOW_LOOT.filter((s) => s.district === d && s.pool === 'chest').length)
  assert.ok(chests.every((n) => n === chests[0] && n >= 4), chests.join(','))
  assert.ok(shotBlocked(PROBES.stone.x, PROBES.stone.z, PROBES.stone.y), 'cloister stone stops a bolt')
  assert.equal(shotBlocked(PROBES.glass.x, PROBES.glass.z, PROBES.glass.y), false, 'greenhouse glass lets a bolt through')
  assert.ok(standOn(PROBES.gallery.x, PROBES.gallery.z, PROBES.gallery.feet) >= PROBES.gallery.feet - 0.05, 'the cloister gallery can be stood on')
  assert.equal(BRIDGES.length, 3)
  assert.equal(riverRoadFaults().length, 0)
  assert.ok(inWater(PROBES.river.x, PROBES.river.z))
  assert.ok(groundY(PROBES.river.x, PROBES.river.z) < 0.4)
  assert.equal(shotBlocked(PROBES.river.x, PROBES.river.z, 1.2), false)
  for (const point of ALIGN_POINTS) {
    const px = mapToPixel(point.x, point.z)
    const back = pixelToMap(px.x, px.y)
    assert.ok(Math.hypot(back.x - point.x, back.z - point.z) < 0.5, point.id)
  }
  for (const final of BELLHOLLOW_FINALS) assert.ok(clear(final.x, final.z, 0.8), final.id)

  const engine = new GameEngine({
    playerName: 'Adept',
    archetypeId: 'cinder-warden',
    teamId: 'vesperlyn',
    serverId: 'practice',
    mode: 'squads',
    players: 16,
  })
  assert.equal(engine.actors.length, 16)
  assert.equal(engine.mode, 'wardfall')
  const spots = new Set(engine.actors.map((a) => `${a.x},${a.z}`))
  assert.equal(spots.size, 16)
  for (const actor of engine.actors) assert.ok(clear(actor.x, actor.z), actor.name)
  assert.ok(engine.zone.radius >= 110)
  const outside = engine.actors.filter((a) => Math.hypot(a.x - engine.zone.x, a.z - engine.zone.z) > engine.zone.radius)
  assert.equal(outside.length, 0)
})

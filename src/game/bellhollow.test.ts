import assert from 'node:assert/strict'
import test from 'node:test'
import {
  BELLHOLLOW_BOUND,
  BELLHOLLOW_EXITS,
  BELLHOLLOW_FINALS,
  BELLHOLLOW_LOADOUTS,
  BELLHOLLOW_LOOT,
  BELLHOLLOW_SOLIDS,
  BELLHOLLOW_SPAWNS,
} from '../data/bellhollow.ts'
import { bindWorld, moveBody, shotBlocked, standOn } from '../data/map.ts'
import { GameEngine } from './engine.ts'

function clear(x: number, z: number, r = 0.45) {
  const moved = moveBody(x, z, r, 0)
  return Math.hypot(moved.x - x, moved.z - z) < 0.05
}

function sees(ax: number, az: number, bx: number, bz: number) {
  const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.6)
  for (let i = 1; i < steps; i++) {
    const t = i / steps
    if (shotBlocked(ax + (bx - ax) * t, az + (bz - az) * t, 1.5)) return false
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
        const next = moveBody(x + dx / steps, z + dz / steps, 0.35, standOn(x, z, 0))
        x = next.x
        z = next.z
      }
      assert.ok(Math.hypot(x - exit.x, z - exit.z) < 2.2, `${district} cannot reach ${exit.x},${exit.z} (stuck ${x.toFixed(1)},${z.toFixed(1)})`)
    }
  }
  const groups = ['orchard', 'workshops', 'gardens', 'mill']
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
  const starts = ['orchard', 'workshops', 'gardens', 'mill']
  const chests = starts.map((d) => BELLHOLLOW_LOOT.filter((s) => s.district === d && s.pool === 'chest').length)
  assert.ok(chests.every((n) => n === chests[0] && n >= 4), chests.join(','))
  assert.ok(shotBlocked(0, -86, 1.4), 'the perimeter wall stops a bolt')
  assert.equal(shotBlocked(60, -2, 1.4), false, 'greenhouse glass lets a bolt through')
  assert.ok(standOn(17.2, 0, 3) >= 3, 'the cloister gallery can be stood on')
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

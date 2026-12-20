import assert from 'node:assert/strict'
import test from 'node:test'
import {
  BUILDINGS,
  ENTRANCES,
  INSTANCES,
  RIVER,
  VILLAGE_EDGE_SITES,
  VILLAGE_LAKE,
  VILLAGE_LANDMARKS,
  VILLAGE_WINDMILL,
  groundY,
  inWater,
  pathDist,
  riverDist,
  valleyHeightAt,
} from '../data/valley.ts'
import { VILLAGE_LOTS } from '../data/villageLayout.ts'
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

test('the Hog\'s Head sits across the river on the far west bank', () => {
  const pub = BUILDINGS.find((item) => item.id === 'hogs-head')!
  assert.ok(pub.x1 < -80, 'pub should sit west of the docks bridge')
  assert.ok(pub.x0 < -90, 'pub should sit on the far bank')
  assert.ok(riverDist((pub.x0 + pub.x1) / 2, (pub.z0 + pub.z1) / 2) > 8, 'pub should be off the wash')
  const dock = walk(
    [
      [-70, 16],
      [-76, 16],
      [-80, 15],
      [-82, 15],
    ],
    groundY(-70, 16),
  )
  assert.ok(dock.x < -80, `dock walk stopped at ${dock.x.toFixed(2)},${dock.z.toFixed(2)}`)
})

test('Honeydukes sits on the northeast square road', () => {
  const sweets = BUILDINGS.find((item) => item.id === 'honeydukes')!
  assert.ok(sweets.x0 > 25 && sweets.z1 < -10)
  assert.ok(BUILDINGS.some((item) => item.id === 'steepley'))
})

test('crowded inn-side shops rise two and three storeys', () => {
  const floorsOf = (id: string) => BUILDINGS.find((item) => item.id === id)!.floors
  assert.equal(floorsOf('zonkos'), 3)
  assert.equal(floorsOf('gladrags'), 3)
  assert.equal(floorsOf('ollivanders'), 2)
  assert.equal(floorsOf('apothecary'), 2)
  assert.equal(floorsOf('post'), 2)
  assert.equal(floorsOf('quill'), 2)
})

test('High Street pilot maps inn, Ollivanders, and Pippin interiors with facade signs', () => {
  assert.ok(INSTANCES.some((item) => item.asset === 'bay_longbar'), 'inn bar placeholder')
  assert.ok(INSTANCES.some((item) => item.asset === 'bay_sign'), 'hanging shop signs')
  assert.ok(INSTANCES.some((item) => item.asset === 'bay_inn'), 'Three Broomsticks drawn shell')
  const wand = BUILDINGS.find((item) => item.id === 'ollivanders')!
  const apo = BUILDINGS.find((item) => item.id === 'apothecary')!
  assert.ok(
    !INSTANCES.some((item) => item.asset === 'bay_wand_counter' && item.x > wand.x0 && item.x < wand.x1),
    'old Ollivanders counter is gone',
  )
  assert.ok(
    !INSTANCES.some((item) => item.asset.startsWith('bay_wand_') && item.x > wand.x0 && item.x < wand.x1),
    'old Ollivanders kit furniture is gone',
  )
  assert.equal(INSTANCES.filter((item) => item.asset === 'bay_portrait' && item.z > 16).length, 0)
  assert.ok(INSTANCES.some((item) => item.asset === 'bay_bar' && item.x > apo.x0 && item.x < apo.x1), 'Pippin counter')
  // Ollivanders drawn shell present; Pippin mesh skipped while isolating the thin shop.
  assert.ok(INSTANCES.some((item) => item.asset === 'bay_ollivanders'), 'Ollivanders drawn shell')
  assert.ok(!INSTANCES.some((item) => item.asset === 'bay_pippin'), 'Pippin mesh skipped during isolation')
  assert.ok(
    ENTRANCES.filter((e) => e.building === 'ollivanders' || e.building === 'apothecary').every((e) => !e.open),
    'pilot shop doors start shut',
  )
})

test('the NE overlook cottage hides on the north-bank hill with a west window on the square', () => {
  const hide = BUILDINGS.find((item) => item.id === 'ne-overlook')!
  assert.ok(hide.x0 > 80 && hide.z1 < -40, 'should sit on the NE shelf north of the river')
  assert.ok(riverDist((hide.x0 + hide.x1) / 2, (hide.z0 + hide.z1) / 2) > 18, 'should stay off the wash')
  assert.ok(hide.y > BUILDINGS.find((item) => item.id === 'honeydukes')!.y + 8, 'should sit above the plaza terrace')
  const lot = VILLAGE_LOTS.find((item) => item.id === 'ne-overlook')!
  assert.ok(lot.windows?.w && lot.windows.w.length >= 2, 'west windows should face the square')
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
  // Approach stops on the bank; the stone bridge deck carries the river crossing.
  assert.ok(pathDist(12, -30) < 1.2, 'north bridge approach is on the road')
  assert.ok(pathDist(34, -8) < 2.5, 'roads meet at the fountain square')
  assert.ok(groundY(28, -44) < 0.4, 'river channel stays low')
})

test('village lots sit on stepped shelves, not one flat pad', () => {
  const inn = BUILDINGS.find((item) => item.id === 'inn')!
  const honey = BUILDINGS.find((item) => item.id === 'honeydukes')!
  const dogweed = BUILDINGS.find((item) => item.id === 'dogweed')!
  const tomes = BUILDINGS.find((item) => item.id === 'tomes')!
  const west = BUILDINGS.find((item) => item.id === 'square-house-a')!
  assert.ok(honey.y - inn.y > 1.4, `honeydukes only ${((honey.y - inn.y).toFixed(2))}m above the inn`)
  assert.ok(dogweed.y - inn.y > 4.5, `dogweed only ${((dogweed.y - inn.y).toFixed(2))}m above the inn`)
  assert.ok(inn.y - tomes.y > 0.4, 'south gate should sit below the inn shelf')
  assert.ok(groundY(34, -8) - groundY(5.5, 13) > 0.8, 'square shelf should rise above the inn street')
  // Plaza ring shares the terrace — no buried cottages under a fountain hill.
  assert.ok(Math.abs(honey.y - groundY(34, -8)) < 1.2, 'Honeydukes should sit on the plaza terrace')
  assert.ok(Math.abs(west.y - groundY(34, -8)) < 1.2, 'west cottage should sit on the plaza terrace')
})

test('terrace shops share party walls; outskirts stay detached', () => {
  const gap = (aId: string, bId: string) => {
    const a = BUILDINGS.find((item) => item.id === aId)!
    const b = BUILDINGS.find((item) => item.id === bId)!
    const ox = a.x1 < b.x0 ? b.x0 - a.x1 : b.x1 < a.x0 ? a.x0 - b.x1 : 0
    const oz = a.z1 < b.z0 ? b.z0 - a.z1 : b.z1 < a.z0 ? a.z0 - b.z1 : 0
    return ox === 0 || oz === 0 ? Math.max(ox, oz) : Math.hypot(ox, oz)
  }
  // Isolation gaps so thin Ollivanders can be judged alone (Pippin mesh skipped); re-terrace later.
  assert.ok(gap('ollivanders', 'apothecary') > 3.0, 'isolation gap south of Ollivanders')
  assert.ok(gap('ollivanders', 'cauldrons') > 2.5, 'isolation gap north of Ollivanders')
  assert.ok(gap('snelling', 'gladrags') < 0.35, 'riverbank shops should terrace')
  assert.ok(gap('post', 'quill') < 0.35, 'post and quill should terrace')
  assert.ok(gap('honeydukes', 'square-house-a') > 3, 'plaza opens between Honeydukes and the west cottage')
  assert.ok(BUILDINGS.some((item) => item.id === 'square-house-c'), 'east square cottage rings the plaza')
  assert.ok(BUILDINGS.some((item) => item.id === 'square-house-d'), 'southeast square cottage rings the plaza')
  assert.ok(gap('inn', 'zonkos') > 3.5, 'Zonko keeps a court north of the inn')
  assert.ok(gap('hogs-head', 'west-cottage') > 5, 'Hog\'s Head stands free of the west cottage')
  assert.ok(gap('dogweed', 'brood') > 8, 'Dogweed stays detached up the north shelf')
  assert.ok(BUILDINGS.some((item) => item.id === 'honeydukes-wing-0'), 'Honeydukes keeps an L-wing')
  assert.ok(BUILDINGS.some((item) => item.id === 'hogs-head-wing-0'), 'Hog\'s Head keeps a docks wing')
})

test('the map rim keeps fringe shacks, rock caves, wells, and few camps', () => {
  assert.ok(VILLAGE_EDGE_SITES.filter((site) => site.kind === 'shack').length >= 7)
  assert.ok(VILLAGE_EDGE_SITES.filter((site) => site.kind === 'cave').length >= 5)
  assert.ok(VILLAGE_EDGE_SITES.filter((site) => site.kind === 'well').length >= 3)
  assert.ok(VILLAGE_EDGE_SITES.filter((site) => site.kind === 'camp').length <= 3)
  for (const site of VILLAGE_EDGE_SITES) {
    assert.ok(Math.max(Math.abs(site.x), Math.abs(site.z)) > 70, `${site.id} sits too close to the village`)
    assert.ok(riverDist(site.x, site.z) > 8, `${site.id} sits in the river`)
    assert.ok(groundY(site.x, site.z) > groundY(12, -36) + 2.5, `${site.id} should sit up on the rim`)
  }
})

test('the river rises from the NE mountains and ends in a south rim lake', () => {
  const spring = RIVER[0]
  const mouth = RIVER[RIVER.length - 1]
  assert.ok(spring[0] > 95 && spring[1] < -100, 'spring should sit in the NE mountains')
  assert.ok(mouth[0] > -20 && mouth[1] > 70, 'mouth should enter the south lake')
  assert.ok(Math.hypot(mouth[0] - VILLAGE_LAKE.x, mouth[1] - VILLAGE_LAKE.z) < VILLAGE_LAKE.r + 4, 'river mouth reaches the lake')
  // Channel itself is carved to the wash; the cliffs beside the spring should tower over the village.
  assert.ok(
    valleyHeightAt(spring[0] - 8, spring[1] + 4) > valleyHeightAt(15, 13) + 6,
    'NE spring cliffs should rise above the inn shelf',
  )
  assert.ok(valleyHeightAt(mouth[0], mouth[1]) < valleyHeightAt(spring[0] - 8, spring[1] + 4) - 4, 'river should finish downhill of the spring')
  assert.ok(inWater(VILLAGE_LAKE.x, VILLAGE_LAKE.z), 'lake centre should be wet')
  assert.ok(riverDist(VILLAGE_WINDMILL.x, VILLAGE_WINDMILL.z) < 28, 'windmill should sit near the river course')
  assert.ok(Math.hypot(VILLAGE_WINDMILL.x, VILLAGE_WINDMILL.z - 13) > 40, 'windmill should stay off High Street')
})

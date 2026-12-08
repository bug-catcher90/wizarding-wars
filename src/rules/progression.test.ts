import assert from 'node:assert/strict'
import test from 'node:test'
import { BALANCE } from '../data/balance.ts'
import { GEAR, GEAR_BY_ID, GEAR_SLOTS, STARTER_IDS } from '../data/gearCatalog.ts'
import { DEFAULT_SPELLS, readSpellLoadout } from '../data/spellKit.ts'
import {
  assignSpells,
  claimPickup,
  compareEquip,
  directDamage,
  equipOwned,
  freshAccount,
  grantPurchasedBox,
  openBox,
  resolveStats,
  settleMatch,
  sumGear,
} from './progression.ts'
import { ARRIVE_EVERY_MS, HOLD_AFTER_EIGHTH_MS, LAUNCH_COUNTDOWN_MS, shouldLaunch, sidePlan, stepQueue } from './queue.ts'

test('catalog has two different builds in every slot and tier', () => {
  assert.equal(GEAR.length, 42)
  for (const slot of GEAR_SLOTS) {
    for (const tier of [1, 2, 3] as const) {
      const pair = GEAR.filter((g) => g.slot === slot && g.tier === tier)
      assert.equal(pair.length, 2)
      assert.equal(pair[0].level, BALANCE.tiers[tier].level)
      const spent = Object.values(pair[0].points).reduce((n, v) => n + v, 0)
      assert.equal(spent, BALANCE.tiers[tier].budget)
      const used = Object.values(pair[0].points).filter((v) => v > 0).length
      if (used > 1) assert.notDeepEqual(pair[0].stats, pair[1].stats)
      assert.notEqual(pair[0].effect, pair[1].effect)
    }
  }
})

test('stats cap defense, offense, and gear speed', () => {
  const wand = GEAR.find((g) => g.slot === 'wand' && g.tier === 3)!
  const resolved = resolveStats(sumGear(Array.from({ length: 12 }, () => wand)))
  assert.equal(resolved.offense, BALANCE.caps.offense)
  assert.ok((resolved.capped.offense ?? 0) > 0)
  assert.ok(resolved.defense <= BALANCE.caps.defense)
  assert.ok(resolved.speed <= BALANCE.caps.speed)
  assert.equal(directDamage(20, 0, 1, 0), 20)
  assert.equal(Math.round(directDamage(20, 10, 1, 0) * 10) / 10, 22)
})

test('owned gear can be equipped and level-locked gear cannot', () => {
  const account = freshAccount(STARTER_IDS, DEFAULT_SPELLS)
  const starter = GEAR_BY_ID[STARTER_IDS[0]]
  const other = GEAR.find((g) => g.slot === starter.slot && g.id !== starter.id && g.tier === 1)!
  const missing = equipOwned(account, other.id, other.slot)
  assert.equal(missing.ok, false)
  const lockedItem = GEAR.find((g) => g.tier === 3)!
  const holding = { ...account, owned: [...account.owned, lockedItem.id] }
  const locked = equipOwned(holding, lockedItem.id, lockedItem.slot)
  assert.equal(locked.ok, false)
  assert.match(locked.reason ?? '', /level/i)
  const owned = { ...account, owned: [...account.owned, other.id] }
  const equipped = equipOwned(owned, other.id, other.slot)
  assert.equal(equipped.ok, true)
  assert.equal(equipped.account.equipped[other.slot], other.id)
  const notes = compareEquip([starter], starter.slot, other)
  assert.ok(notes.after.health >= BALANCE.base.health)
})

test('each carried wand has four free slots and a duplicate wand is rejected', () => {
  const account = { ...freshAccount(STARTER_IDS, DEFAULT_SPELLS), owned: [...freshAccount(STARTER_IDS, DEFAULT_SPELLS).owned, 'thorn-wand'] }
  const bad = assignSpells(account, { wands: [{ instanceId: 'a', gearId: 'ember-wand', slots: ['ember', 'not-a-spell', null, null] }, null] })
  assert.equal(bad.ok, false)
  const good = assignSpells(account, {
    wands: [
      { instanceId: 'a', gearId: 'ember-wand', slots: ['arc', 'skybind', 'gale-leap', 'prism-wall'] },
      { instanceId: 'b', gearId: 'thorn-wand', slots: ['rime', 'rift-step', null, null] },
    ],
  })
  assert.equal(good.ok, true)
  assert.equal(good.account.spells.wands[0]?.slots[0], 'arc')
  assert.equal(good.account.spells.wands[0]?.slots[3], 'prism-wall')
  assert.equal(good.account.spells.wands[1]?.slots[0], 'rime')
  assert.equal(good.account.equipped.wand, 'ember-wand')
  const same = assignSpells(good.account, {
    wands: [
      good.account.spells.wands[0],
      { instanceId: 'c', gearId: 'ember-wand', slots: [null, null, null, null] },
    ],
  })
  assert.equal(same.ok, false)
})

test('an older shared save is copied onto both carried wands', () => {
  const read = readSpellLoadout({
    sets: [
      ['ember-lance', 'frost-shard', 'skybind', 'rift-step'],
      ['thunder-orb', 'downfall', 'repulse', 'gale-leap'],
    ],
  })
  assert.equal(read.changed, true)
  assert.equal(read.loadout.wands[0]?.slots[0], 'ember')
  assert.equal(read.loadout.wands[0]?.slots[1], 'rime')
  assert.equal(read.loadout.wands[1]?.slots[0], 'ember')
  assert.equal(read.loadout.wands[1]?.slots[2], 'skybind')
  assert.notEqual(read.loadout.wands[0]?.instanceId, read.loadout.wands[1]?.instanceId)
  assert.ok(read.notice.length > 0)
})

test('match rewards grant once and ignore a repeat', () => {
  const account = freshAccount(STARTER_IDS, DEFAULT_SPELLS)
  const report = { grantId: 'match-a', placement: 1 as const, eliminations: 2, assists: 1, revives: 1, participated: true }
  const first = settleMatch(account, report)
  const second = settleMatch(first.account, report)
  assert.equal(second.already, true)
  assert.equal(second.account.gold, first.account.gold)
  assert.equal(second.account.xp, first.account.xp)
  assert.ok(first.receipt.xp > 0)
  assert.ok(first.receipt.gold > 0)
  const idle = settleMatch(account, { ...report, grantId: 'match-b', participated: false, eliminations: 0, assists: 0, revives: 0 })
  assert.equal(idle.receipt.xp, 0)
  assert.equal(idle.receipt.gold, 0)
})

test('opening a box is idempotent and duplicates pay currency', () => {
  const account = { ...freshAccount(STARTER_IDS, DEFAULT_SPELLS), boxes: 2 }
  const rng = () => 0
  const first = openBox(account, 'open-1', rng, GEAR)
  assert.equal(first.ok, true)
  assert.equal(first.receipt?.tier, 1)
  const retry = openBox(first.account, 'open-1', rng, GEAR)
  assert.equal(retry.account.boxes, first.account.boxes)
  assert.equal(retry.account.gold, first.account.gold)
  const owned = first.receipt?.itemId
  const again = openBox({ ...first.account, boxes: first.account.boxes }, 'open-2', () => 0, GEAR.filter((g) => g.id === owned))
  assert.equal(again.receipt?.duplicate, true)
  assert.equal(again.account.gold, first.account.gold + BALANCE.gold.duplicate[0])
  assert.equal(again.account.owned.filter((id) => id === owned).length, 1)
})

test('a purchase charges once and refuses a negative balance', () => {
  const poor = freshAccount(STARTER_IDS, DEFAULT_SPELLS)
  poor.gold = 10
  const refused = grantPurchasedBox(poor, 'buy-1')
  assert.equal(refused.ok, false)
  assert.equal(refused.account.gold, 10)
  const rich = { ...poor, gold: 300 }
  const bought = grantPurchasedBox(rich, 'buy-2')
  assert.equal(bought.ok, true)
  assert.equal(bought.account.gold, 0)
  assert.equal(bought.account.boxes, 1)
  const retry = grantPurchasedBox(bought.account, 'buy-2')
  assert.equal(retry.ok, true)
  assert.equal(retry.account.gold, 0)
  assert.equal(retry.account.boxes, 1)
})

test('two actors cannot collect the same pickup', () => {
  const pickups = [{ id: 'gem', claimedBy: null as string | null }]
  assert.equal(claimPickup(pickups, 'gem', 'a'), true)
  assert.equal(claimPickup(pickups, 'gem', 'b'), false)
  assert.equal(pickups[0].claimedBy, 'a')
})

test('a lobby launches at 16, or after the eighth has waited once nine are in', () => {
  assert.equal(shouldLaunch(16, null), true)
  assert.equal(shouldLaunch(8, HOLD_AFTER_EIGHTH_MS), false)
  assert.equal(shouldLaunch(9, HOLD_AFTER_EIGHTH_MS - 1), false)
  assert.equal(shouldLaunch(9, HOLD_AFTER_EIGHTH_MS), true)
  let clock = { arrived: 1, lastArrivalAt: 0, eighthAt: null as number | null, countdownEndsAt: null as number | null }
  clock = stepQueue(clock, ARRIVE_EVERY_MS - 1)
  assert.equal(clock.arrived, 1)
  for (let i = 1; i <= 7; i++) clock = stepQueue(clock, i * ARRIVE_EVERY_MS)
  assert.equal(clock.arrived, 8)
  assert.equal(clock.eighthAt, 7 * ARRIVE_EVERY_MS)
  assert.equal(clock.countdownEndsAt, null)
  clock = stepQueue(clock, clock.eighthAt! + HOLD_AFTER_EIGHTH_MS - 1)
  assert.equal(clock.countdownEndsAt, null)
  clock = stepQueue(clock, clock.eighthAt! + HOLD_AFTER_EIGHTH_MS)
  assert.ok(clock.arrived > 8 && clock.arrived < 16)
  assert.equal(clock.countdownEndsAt, clock.eighthAt! + HOLD_AFTER_EIGHTH_MS + LAUNCH_COUNTDOWN_MS)
  assert.equal(clock.launch, false)
  const go = stepQueue(clock, clock.countdownEndsAt!)
  assert.equal(go.launch, true)
})

test('1v1, 2v2 and 4v4 sort a short or full lobby into the right number of sides', () => {
  assert.equal(sidePlan('solos', 16).teamCount, 16)
  assert.equal(new Set(sidePlan('solos', 16).sides).size, 16)
  const duos = sidePlan('duos', 8)
  assert.equal(duos.teamCount, 4)
  assert.deepEqual(duos.sides, [0, 0, 1, 1, 2, 2, 3, 3])
  assert.equal(sidePlan('duos', 16).teamCount, 8)
  const squads = sidePlan('squads', 8)
  assert.equal(squads.teamCount, 2)
  assert.deepEqual(squads.sides, [0, 0, 0, 0, 1, 1, 1, 1])
  assert.equal(sidePlan('squads', 16).teamCount, 4)
  assert.deepEqual(sidePlan('squads', 9).sides, [0, 0, 0, 0, 1, 1, 1, 1, 2])
})

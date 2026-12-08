import { BALANCE, MAX_LEVEL } from '../data/balance'
import { CATALOG_BY_ID, type SpellLoadout, type SpellSet } from '../data/spellKit'
import { BRANCH_TALENTS, TALENT_BY_ID, type TalentBranch } from '../data/branches'
import { GEAR_BY_ID, type EffectId, type GearItem, type GearSlotId, type StatKey } from '../data/gearCatalog'

export type StatBlock = Record<StatKey, number>

export type ResolvedStats = StatBlock & {
  /** Amount of each stat that the cap discarded. */
  capped: Partial<Record<StatKey, number>>
}

const ZERO: StatBlock = { health: 0, defense: 0, offense: 0, speed: 0 }

export function emptyStats(): StatBlock {
  return { ...ZERO }
}

export function addStats(a: StatBlock, b: StatBlock): StatBlock {
  return {
    health: a.health + b.health,
    defense: a.defense + b.defense,
    offense: a.offense + b.offense,
    speed: a.speed + b.speed,
  }
}

/** Strongest magnitude wins for a repeated effect name. */
export function bestEffects(items: GearItem[]): Partial<Record<EffectId, number>> {
  const out: Partial<Record<EffectId, number>> = {}
  for (const item of items) {
    const prev = out[item.effect] ?? 0
    if (item.magnitude > prev) out[item.effect] = item.magnitude
  }
  return out
}

export function sumGear(items: GearItem[]): StatBlock {
  return items.reduce((acc, item) => addStats(acc, item.stats), emptyStats())
}

export function resolveStats(gear: StatBlock, extra: StatBlock = ZERO): ResolvedStats {
  const raw = addStats(addStats({ ...BALANCE.base }, gear), extra)
  const capped: ResolvedStats['capped'] = {}
  const defense = Math.min(BALANCE.caps.defense, raw.defense)
  const offense = Math.min(BALANCE.caps.offense, raw.offense)
  const speed = Math.min(BALANCE.caps.speed, raw.speed)
  if (raw.defense > defense) capped.defense = raw.defense - defense
  if (raw.offense > offense) capped.offense = raw.offense - offense
  if (raw.speed > speed) capped.speed = raw.speed - speed
  return { health: raw.health, defense, offense, speed, capped }
}

export function formatStat(key: StatKey, value: number) {
  if (key === 'health') return `${Math.round(value)}`
  const n = Math.round(value * 10) / 10
  return `${n}%`
}

export type CompareNote = { key: StatKey; applied: number; discarded: number }

export function compareEquip(current: GearItem[], slot: GearSlotId, next: GearItem | null) {
  const beforeItems = current
  const afterItems = current.filter((g) => g.slot !== slot)
  if (next) afterItems.push(next)
  const before = resolveStats(sumGear(beforeItems))
  const after = resolveStats(sumGear(afterItems))
  const notes: CompareNote[] = []
  for (const key of ['defense', 'offense', 'speed'] as StatKey[]) {
    const discarded = after.capped[key] ?? 0
    if (discarded > 0 && (next?.stats[key] ?? 0) > 0) {
      notes.push({ key, applied: after[key] - before[key], discarded })
    }
  }
  return { before, after, notes, effects: bestEffects(afterItems) }
}

export type { SpellLoadout } from '../data/spellKit'
export type TalentPicks = Record<TalentBranch, string | null>

export type Account = {
  level: number
  xp: number
  gold: number
  boxes: number
  owned: string[]
  equipped: Record<GearSlotId, string | null>
  spells: SpellLoadout
  talents: TalentPicks
  matchesPlayed: number
  cosmetics: string[]
  grants: Record<string, RewardReceipt>
  boxOpens: Record<string, BoxReceipt>
  purchases: Record<string, { boxes: number }>
}

export type RewardReceipt = {
  xp: number
  gold: number
  boxes: number
  level: number
  xpInto: number
  unlockedGearTier: number | null
  unlockedTalent: string | null
  cosmetic: string | null
}

export type BoxReceipt = {
  itemId: string
  tier: number
  duplicate: boolean
  gold: number
}

export type MatchReport = {
  grantId: string
  placement: 1 | 2 | 3 | 4
  eliminations: number
  assists: number
  revives: number
  participated: boolean
}

const SLOTS: GearSlotId[] = ['headwear', 'facewear', 'handwear', 'outfit', 'robes', 'shoes', 'wand']

export function freshAccount(starters: string[], spells: SpellLoadout): Account {
  const equipped = {} as Record<GearSlotId, string | null>
  for (const id of starters) {
    const item = GEAR_BY_ID[id]
    if (item) equipped[item.slot] = id
  }
  for (const slot of SLOTS) if (!(slot in equipped)) equipped[slot] = null
  return {
    level: 1,
    xp: 0,
    gold: 250,
    boxes: 0,
    owned: [...starters],
    equipped,
    spells,
    talents: { combat: null, survival: null, teamwork: null },
    matchesPlayed: 0,
    cosmetics: [],
    grants: {},
    boxOpens: {},
    purchases: {},
  }
}

function addXp(level: number, xp: number, amount: number) {
  let nextLevel = level
  let nextXp = xp + Math.max(0, amount)
  const crossed: number[] = []
  let need = xpTo(nextLevel)
  while (nextXp >= need && nextLevel < MAX_LEVEL) {
    nextXp -= need
    nextLevel += 1
    crossed.push(nextLevel)
    need = xpTo(nextLevel)
  }
  if (nextLevel >= MAX_LEVEL) {
    nextLevel = MAX_LEVEL
    nextXp = 0
  }
  return { level: nextLevel, xp: nextXp, crossed }
}

function xpTo(level: number) {
  return BALANCE.xp.base + level * BALANCE.xp.perLevel
}

export function equippedItems(account: Account): GearItem[] {
  const out: GearItem[] = []
  for (const slot of SLOTS) {
    const id = account.equipped[slot]
    const item = id ? GEAR_BY_ID[id] : undefined
    if (item) out.push(item)
  }
  return out
}

export function canEquip(account: Account, item: GearItem) {
  if (!account.owned.includes(item.id)) return 'You do not own this.'
  if (account.level < item.level) return `Requires level ${item.level}.`
  return null
}

export function equipOwned(account: Account, itemId: string | null, slot: GearSlotId): { ok: boolean; reason?: string; account: Account } {
  if (itemId == null) {
    return { ok: true, account: { ...account, equipped: { ...account.equipped, [slot]: null } } }
  }
  const item = GEAR_BY_ID[itemId]
  if (!item || item.slot !== slot) return { ok: false, reason: 'That does not fit this slot.', account }
  const reason = canEquip(account, item)
  if (reason) return { ok: false, reason, account }
  return { ok: true, account: { ...account, equipped: { ...account.equipped, [slot]: itemId } } }
}

export function selectTalent(account: Account, id: string | null, branch: TalentBranch): { ok: boolean; reason?: string; account: Account } {
  const talents = { ...account.talents }
  if (id == null) {
    talents[branch] = null
    return { ok: true, account: { ...account, talents } }
  }
  const talent = TALENT_BY_ID[id]
  if (!talent || talent.branch !== branch) return { ok: false, reason: 'Unknown talent.', account }
  if (account.level < talent.level) return { ok: false, reason: `Unlocks at level ${talent.level}.`, account }
  const replacing = account.talents[branch] != null
  const others = (Object.keys(talents) as TalentBranch[]).filter((b) => b !== branch && talents[b]).length
  if (!replacing && others >= BALANCE.talents.points) {
    return { ok: false, reason: 'No talent points left.', account }
  }
  talents[branch] = id
  return { ok: true, account: { ...account, talents } }
}

function cleanSlots(row: SpellLoadout['wands'][number], account: Account): { ok: true; slots: SpellSet } | { ok: false; reason: string } {
  const source = row?.slots ?? [null, null, null, null]
  const slots: SpellSet = [null, null, null, null]
  for (let i = 0; i < 4; i++) {
    const id = source[i]
    if (id == null || id === '') continue
    if (!CATALOG_BY_ID[id]) return { ok: false, reason: 'Unknown spell.' }
    slots[i] = id
  }
  if (!row) return { ok: true, slots }
  const item = GEAR_BY_ID[row.gearId]
  if (!item || item.slot !== 'wand') return { ok: false, reason: 'That is not a wand.' }
  const reason = canEquip(account, item)
  if (reason) return { ok: false, reason }
  return { ok: true, slots }
}

export function assignSpells(account: Account, spells: SpellLoadout): { ok: boolean; reason?: string; account: Account } {
  const wands = spells.wands
  if (!wands || wands.length !== 2) return { ok: false, reason: 'Carry up to two wands.', account }
  const next: SpellLoadout['wands'] = [null, null]
  const seen = new Set<string>()
  for (let i = 0; i < 2; i++) {
    const wand = wands[i]
    if (!wand) continue
    if (seen.has(wand.gearId)) return { ok: false, reason: 'That wand is already carried.', account }
    const cleaned = cleanSlots(wand, account)
    if (!cleaned.ok) return { ok: false, reason: cleaned.reason, account }
    seen.add(wand.gearId)
    next[i] = {
      instanceId: wand.instanceId || `wand-${wand.gearId}-${i}`,
      gearId: wand.gearId,
      slots: cleaned.slots,
    }
  }
  return {
    ok: true,
    account: {
      ...account,
      equipped: { ...account.equipped, wand: next[0]?.gearId ?? null },
      spells: { wands: next },
    },
  }
}

export function clearTalents(account: Account): Account {
  return { ...account, talents: { combat: null, survival: null, teamwork: null } }
}

export function settleMatch(account: Account, report: MatchReport): { account: Account; receipt: RewardReceipt; already: boolean } {
  const prior = account.grants[report.grantId]
  if (prior) return { account, receipt: prior, already: true }
  const place = Math.min(4, Math.max(1, report.placement)) - 1
  let xp = 0
  let gold = 0
  let boxes = 0
  if (report.participated) {
    xp += BALANCE.xp.completion
    xp += report.eliminations * BALANCE.xp.elimination
    xp += report.assists * BALANCE.xp.assist
    xp += report.revives * BALANCE.xp.revive
    xp += BALANCE.xp.placement[place]
    gold += BALANCE.gold.completion
    gold += BALANCE.gold.placement[place]
  }
  const progressed = addXp(account.level, account.xp, xp)
  const matchesPlayed = account.matchesPlayed + (report.participated ? 1 : 0)
  const beforeBoxes = Math.floor(account.matchesPlayed / BALANCE.gold.matchesPerBox)
  const afterBoxes = Math.floor(matchesPlayed / BALANCE.gold.matchesPerBox)
  boxes += Math.max(0, afterBoxes - beforeBoxes)
  const cosmetics = [...account.cosmetics]
  let cosmetic: string | null = null
  if (progressed.crossed.includes(BALANCE.cosmeticLevel) && !cosmetics.includes(BALANCE.cosmeticId)) {
    cosmetics.push(BALANCE.cosmeticId)
    cosmetic = BALANCE.cosmeticId
  }
  let unlockedGearTier: number | null = null
  for (const tier of [2, 3] as const) {
    const need = BALANCE.tiers[tier].level
    if (account.level < need && progressed.level >= need) unlockedGearTier = tier
  }
  let unlockedTalent: string | null = null
  for (const talent of BRANCH_TALENTS) {
    if (!talent.starter && account.level < talent.level && progressed.level >= talent.level) unlockedTalent = talent.id
  }
  const receipt: RewardReceipt = {
    xp,
    gold,
    boxes,
    level: progressed.level,
    xpInto: progressed.xp,
    unlockedGearTier,
    unlockedTalent,
    cosmetic,
  }
  const next: Account = {
    ...account,
    level: progressed.level,
    xp: progressed.xp,
    gold: account.gold + gold,
    boxes: account.boxes + boxes,
    matchesPlayed,
    cosmetics,
    grants: { ...account.grants, [report.grantId]: receipt },
  }
  // Drop talents the new level can no longer hold (should not happen on gain).
  return { account: stripLockedTalents(next), receipt, already: false }
}

function stripLockedTalents(account: Account): Account {
  const talents = { ...account.talents }
  for (const branch of Object.keys(talents) as TalentBranch[]) {
    const id = talents[branch]
    const talent = id ? TALENT_BY_ID[id] : null
    if (talent && account.level < talent.level) talents[branch] = null
  }
  return { ...account, talents }
}

export function rollTier(rng: () => number): 1 | 2 | 3 {
  const n = rng()
  if (n < BALANCE.boxes.tierWeights[0]) return 1
  if (n < BALANCE.boxes.tierWeights[0] + BALANCE.boxes.tierWeights[1]) return 2
  return 3
}

export function openBox(
  account: Account,
  openId: string,
  rng: () => number,
  pool: GearItem[],
): { ok: boolean; reason?: string; account: Account; receipt?: BoxReceipt } {
  const prior = account.boxOpens[openId]
  if (prior) return { ok: true, account, receipt: prior }
  if (account.boxes < 1) return { ok: false, reason: 'No boxes to open.', account }
  const tier = rollTier(rng)
  const choices = pool.filter((g) => g.tier === tier)
  const item = choices[Math.floor(rng() * choices.length) % choices.length]
  if (!item) return { ok: false, reason: 'The box was empty.', account }
  const duplicate = account.owned.includes(item.id)
  const gold = duplicate ? BALANCE.gold.duplicate[tier - 1] : 0
  const receipt: BoxReceipt = { itemId: item.id, tier, duplicate, gold }
  return {
    ok: true,
    receipt,
    account: {
      ...account,
      boxes: account.boxes - 1,
      gold: account.gold + gold,
      owned: duplicate ? account.owned : [...account.owned, item.id],
      boxOpens: { ...account.boxOpens, [openId]: receipt },
    },
  }
}

export function grantPurchasedBox(account: Account, purchaseId: string): { ok: boolean; reason?: string; account: Account } {
  if (account.purchases[purchaseId]) return { ok: true, account }
  if (account.gold < BALANCE.gold.boxCost) return { ok: false, reason: 'Not enough currency.', account }
  return {
    ok: true,
    account: {
      ...account,
      gold: account.gold - BALANCE.gold.boxCost,
      boxes: account.boxes + 1,
      purchases: { ...account.purchases, [purchaseId]: { boxes: 1 } },
    },
  }
}

/** Direct damage, then offense, then a caller-supplied modifier, then defense. */
export function directDamage(base: number, offensePct: number, modifier: number, defensePct: number) {
  const scaled = base * (1 + offensePct / 100) * modifier
  const reduced = scaled * (1 - Math.min(BALANCE.caps.defense, Math.max(0, defensePct)) / 100)
  return Math.max(0, reduced)
}

export type Pickup = { id: string; claimedBy: string | null }

export function claimPickup(pickups: Pickup[], pickupId: string, actorId: string) {
  const node = pickups.find((p) => p.id === pickupId)
  if (!node || node.claimedBy) return false
  node.claimedBy = actorId
  return true
}

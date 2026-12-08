import { BALANCE } from '../data/balance'
import { GEAR_BY_ID, type EffectId, type GearSlotId } from '../data/gearCatalog'
import { CATALOG_BY_ID, type SpellRole } from '../data/spellKit'
import { bestEffects, directDamage, resolveStats, sumGear, type Account } from '../rules/progression'

export type SupplyKey = 'heal' | 'haste' | 'cleanse' | 'spore' | 'snare' | 'blast'

export type PlayerKit = {
  level: number
  gear: Record<GearSlotId, { id: string; owned: boolean }>
  offense: number
  defense: number
  gearSpeed: number
  maxHealth: number
  effects: Partial<Record<EffectId, number>>
  talents: string[]
  ammo: Record<SpellRole, number>
  /** Rounds shared by every carried wand of that pattern. Magazines are not stored here. */
  reserves: Record<'flicker' | 'spire' | 'briar' | 'astral', number>
  supplies: Record<SupplyKey, number>
  burnUntil: number
  burnDps: number
  burnFrom: string
  liftUntil: number
  liftImmuneUntil: number
  liftBase: number
  slowUntil: number
  slowPct: number
  invisibleUntil: number
  veilReady: number
  wardAbsorb: number
  wardReady: number
  channel: null | { kind: 'heal' | 'place' | 'revive'; until: number; x: number; z: number; trap?: 'snare' | 'blast'; targetId?: string }
  assists: number
  revives: number
  participated: boolean
  hits: { id: string; time: number }[]
  downedUntil: number
  elements: { element: string; time: number }[]
  elementalistReady: number
  escapeReady: number
  escapeUntil: number
  boltReady: number
  hasteUntil: number
  cleanseUntil: number
  revealUntil: number
  shieldUntil: number
  shieldHp: number
}

const SLOTS: GearSlotId[] = ['headwear', 'facewear', 'handwear', 'outfit', 'robes', 'shoes', 'wand']

export function makeKit(account: Account): PlayerKit {
  const items = SLOTS.map((slot) => {
    const id = account.equipped[slot]
    return id ? GEAR_BY_ID[id] : undefined
  }).filter((g) => !!g)
  const stats = resolveStats(sumGear(items))
  const gear = {} as PlayerKit['gear']
  for (const slot of SLOTS) {
    const id = account.equipped[slot]
    gear[slot] = { id: id ?? '', owned: true }
  }
  return {
    level: account.level,
    gear,
    offense: stats.offense,
    defense: stats.defense,
    gearSpeed: stats.speed,
    maxHealth: stats.health,
    effects: bestEffects(items),
    talents: Object.values(account.talents).filter((id): id is string => !!id),
    ammo: {
      attack: 0,
      control: BALANCE.ammo.control.start,
      movement: BALANCE.ammo.movement.start,
    },
    reserves: { flicker: 0, spire: 0, briar: 0, astral: 0 },
    supplies: { heal: 0, haste: 0, cleanse: 0, spore: 0, snare: 0, blast: 0 },
    burnUntil: 0,
    burnDps: 0,
    burnFrom: '',
    liftUntil: 0,
    liftImmuneUntil: 0,
    liftBase: 0,
    slowUntil: 0,
    slowPct: 0,
    invisibleUntil: 0,
    veilReady: 0,
    wardAbsorb: 0,
    wardReady: 0,
    channel: null,
    assists: 0,
    revives: 0,
    participated: false,
    hits: [],
    downedUntil: 0,
    elements: [],
    elementalistReady: 0,
    escapeReady: 0,
    escapeUntil: 0,
    boltReady: 0,
    hasteUntil: 0,
    cleanseUntil: 0,
    revealUntil: 0,
    shieldUntil: 0,
    shieldHp: 0,
  }
}

export function refreshKitStats(kit: PlayerKit) {
  const items = SLOTS.map((slot) => GEAR_BY_ID[kit.gear[slot]?.id ?? '']).filter((g) => !!g)
  const stats = resolveStats(sumGear(items))
  kit.offense = stats.offense
  kit.defense = stats.defense
  kit.gearSpeed = stats.speed
  kit.maxHealth = stats.health
  kit.effects = bestEffects(items)
}

export function effectMag(kit: PlayerKit | null | undefined, id: EffectId) {
  return kit?.effects[id] ?? 0
}

export function spellDamage(base: number, kit: PlayerKit | null | undefined, defender: PlayerKit | null | undefined, modifier = 1) {
  return directDamage(base, kit?.offense ?? 0, modifier, defender?.defense ?? 0)
}

export function addAmmo(kit: PlayerKit, role: SpellRole, amount: number) {
  const cap = BALANCE.ammo[role].max
  kit.ammo[role] = Math.min(cap, kit.ammo[role] + amount)
}

const RESERVE_CAP = 120

export function addReserve(kit: PlayerKit, pattern: keyof PlayerKit['reserves'], amount: number) {
  kit.reserves[pattern] = Math.min(RESERVE_CAP, kit.reserves[pattern] + amount)
}

export function spendAmmo(kit: PlayerKit, role: SpellRole, cost: number) {
  if (kit.ammo[role] < cost) return false
  kit.ammo[role] -= cost
  return true
}

export function catalogOf(id: string) {
  return CATALOG_BY_ID[id]
}

export function giveSupply(kit: PlayerKit, key: SupplyKey, amount = 1) {
  kit.supplies[key] = Math.min(BALANCE.supplies.stack, kit.supplies[key] + amount)
}

export function takeSupply(kit: PlayerKit, key: SupplyKey) {
  if (kit.supplies[key] <= 0) return false
  kit.supplies[key] -= 1
  return true
}

export function noteElement(kit: PlayerKit, element: string, time: number) {
  if (!kit.talents.includes('elementalist')) return false
  if (time < kit.elementalistReady) return false
  const recent = kit.elements.find((e) => e.element !== element && time - e.time <= 4)
  kit.elements = kit.elements.filter((e) => time - e.time <= 4)
  kit.elements.push({ element, time })
  if (!recent) return false
  kit.elementalistReady = time + 8
  kit.elements = []
  addAmmo(kit, 'attack', 1)
  return true
}

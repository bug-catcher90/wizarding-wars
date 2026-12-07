import { BALANCE, type GearTier } from './balance'

export const GEAR_SLOTS = ['headwear', 'facewear', 'handwear', 'outfit', 'robes', 'shoes', 'wand'] as const
export type GearSlotId = (typeof GEAR_SLOTS)[number]

export type StatKey = 'health' | 'defense' | 'offense' | 'speed'

export type EffectId =
  | 'burnResist'
  | 'slowResist'
  | 'liftResist'
  | 'projectileSpeed'
  | 'potionSpeed'
  | 'reviveSpeed'
  | 'quietSteps'
  | 'moveDistance'
  | 'trapDetect'
  | 'reveal'
  | 'fireVsBurn'
  | 'reviveShield'
  | 'veilweave'

export type GearItem = {
  id: string
  name: string
  slot: GearSlotId
  tier: GearTier
  level: number
  /** Whole budget, already converted into stat amounts. */
  stats: Record<StatKey, number>
  points: Record<StatKey, number>
  effect: EffectId
  magnitude: number
  /** Existing wardrobe mesh. Wand has none; the held wand is shared. */
  visual: string | null
  active: 'veilweave' | null
  blurb: string
}

const PREFERRED: Record<GearSlotId, [StatKey, StatKey]> = {
  headwear: ['health', 'defense'],
  facewear: ['defense', 'offense'],
  handwear: ['offense', 'speed'],
  outfit: ['health', 'defense'],
  robes: ['defense', 'health'],
  shoes: ['speed', 'health'],
  wand: ['offense', 'offense'],
}

const VISUAL: Record<GearSlotId, string | null> = {
  headwear: 'pointed-hat',
  facewear: 'scholar-lenses',
  handwear: 'hearth-gloves',
  outfit: 'scholar-set',
  robes: 'school-robe',
  shoes: 'leather-boots',
  wand: null,
}

const NAMES: Record<GearSlotId, [string, string][]> = {
  headwear: [
    ['Ash Cap', 'Iron Brow'],
    ['Cinder Hood', 'Bastion Circlet'],
    ['Pyre Crown', 'Aegis Helm'],
  ],
  facewear: [
    ['Scholar Lens', 'Ember Specs'],
    ['Ward Glass', 'Hex Monocle'],
    ['Veil Spectacles', 'Storm Lenses'],
  ],
  handwear: [
    ['Spark Mitts', 'Quick Cuffs'],
    ['Ember Gloves', 'Swift Gauntlets'],
    ['Pyre Gauntlets', 'Gale Grips'],
  ],
  outfit: [
    ['Hearth Vest', 'Oak Doublet'],
    ['Cinder Tunic', 'Bastion Coat'],
    ['Pyre Uniform', 'Aegis Mail'],
  ],
  robes: [
    ['Ashguard Cloak', 'Veilweave Wrap'],
    ['Ashguard Coat', 'Veilweave Mantle'],
    ['Ashguard Robe', 'Veilweave Shroud'],
  ],
  shoes: [
    ['Path Boots', 'Hearth Soles'],
    ['Gale Boots', 'Oak Treads'],
    ['Storm Striders', 'Aegis Greaves'],
  ],
  wand: [
    ['Ember Wand', 'Thorn Wand'],
    ['Cinder Rod', 'Hex Rod'],
    ['Pyre Staff', 'Veil Staff'],
  ],
}

const LINE_EFFECT: Record<GearSlotId, [EffectId, EffectId]> = {
  headwear: ['reviveShield', 'burnResist'],
  facewear: ['reveal', 'liftResist'],
  handwear: ['projectileSpeed', 'slowResist'],
  outfit: ['potionSpeed', 'reviveSpeed'],
  robes: ['burnResist', 'veilweave'],
  shoes: ['quietSteps', 'moveDistance'],
  wand: ['fireVsBurn', 'trapDetect'],
}

const EFFECT_BLURB: Record<EffectId, string> = {
  burnResist: 'Reduces burn damage taken.',
  slowResist: 'Shortens slows applied to you.',
  liftResist: 'Shortens lifts applied to you.',
  projectileSpeed: 'Your projectiles travel faster.',
  potionSpeed: 'Healing potions are drunk faster.',
  reviveSpeed: 'You revive teammates faster.',
  quietSteps: 'Your footsteps are quieter.',
  moveDistance: 'Movement spells carry you farther.',
  trapDetect: 'You sense enemy traps at close range.',
  reveal: 'A qualifying hit outlines that enemy briefly.',
  fireVsBurn: 'Fire deals more damage to a burning target.',
  reviveShield: 'Finishing a revive grants a short shield.',
  veilweave: 'Active: vanish for a few seconds. Ends if you attack, cast, use an offensive item, or take damage. Footsteps stay audible, and a shimmer shows at close range.',
}

function slug(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
}

function splitBudget(budget: number, slot: GearSlotId, primaryFirst: boolean) {
  const [a, b] = PREFERRED[slot]
  const points: Record<StatKey, number> = { health: 0, defense: 0, offense: 0, speed: 0 }
  if (a === b) {
    points[a] = budget
    return points
  }
  const major = Math.ceil(budget / 2)
  const minor = budget - major
  points[primaryFirst ? a : b] = major
  points[primaryFirst ? b : a] = minor
  return points
}

function toStats(points: Record<StatKey, number>): Record<StatKey, number> {
  return {
    health: points.health * BALANCE.pointValue.health,
    defense: points.defense * BALANCE.pointValue.defense,
    offense: points.offense * BALANCE.pointValue.offense,
    speed: points.speed * BALANCE.pointValue.speed,
  }
}

function magnitude(effect: EffectId, tier: GearTier) {
  if (effect === 'veilweave') return BALANCE.veil.duration[tier]
  const row = BALANCE.effects[effect]
  return row[tier - 1]
}

function build(slot: GearSlotId, tier: GearTier, choice: 0 | 1): GearItem {
  const name = NAMES[slot][tier - 1][choice]
  const effect = LINE_EFFECT[slot][choice]
  const points = splitBudget(BALANCE.tiers[tier].budget, slot, choice === 0)
  const robeName = slot === 'robes' && choice === 0 ? 'Ashguard' : slot === 'robes' ? 'Veilweave' : null
  return {
    id: slug(name),
    name,
    slot,
    tier,
    level: BALANCE.tiers[tier].level,
    points,
    stats: toStats(points),
    effect,
    magnitude: magnitude(effect, tier),
    visual: VISUAL[slot],
    active: effect === 'veilweave' ? 'veilweave' : null,
    blurb: robeName === 'Ashguard'
      ? `Ashguard cloth. ${EFFECT_BLURB.burnResist}`
      : robeName === 'Veilweave'
        ? EFFECT_BLURB.veilweave
        : EFFECT_BLURB[effect],
  }
}

export const GEAR: GearItem[] = GEAR_SLOTS.flatMap((slot) =>
  ([1, 2, 3] as GearTier[]).flatMap((tier) => [build(slot, tier, 0), build(slot, tier, 1)]),
)

export const GEAR_BY_ID = Object.fromEntries(GEAR.map((g) => [g.id, g])) as Record<string, GearItem>

export const STARTER_IDS = GEAR_SLOTS.map((slot) => GEAR.find((g) => g.slot === slot && g.tier === 1 && g.effect === LINE_EFFECT[slot][0])!.id)

export function gearForSlot(slot: GearSlotId) {
  return GEAR.filter((g) => g.slot === slot)
}

export function gearOfTier(tier: GearTier) {
  return GEAR.filter((g) => g.tier === tier)
}

export const SLOT_LABEL: Record<GearSlotId, string> = {
  headwear: 'Headwear',
  facewear: 'Facewear',
  handwear: 'Handwear',
  outfit: 'Outfit',
  robes: 'Robes',
  shoes: 'Shoes',
  wand: 'Wand',
}

/** Mechanical effect line. No flavor text. */
export function effectSentence(effect: EffectId, magnitude: number) {
  const pct = Math.round(magnitude * 100)
  switch (effect) {
    case 'burnResist':
      return `Increases resistance to fire by ${pct}%.`
    case 'slowResist':
      return `Reduces slow duration by ${pct}%.`
    case 'liftResist':
      return `Reduces lift duration by ${pct}%.`
    case 'projectileSpeed':
      return `Increases projectile speed by ${pct}%.`
    case 'potionSpeed':
      return `Healing potions are used ${pct}% faster.`
    case 'reviveSpeed':
      return `Revives finish ${pct}% faster.`
    case 'quietSteps':
      return `Footsteps are ${pct}% quieter.`
    case 'moveDistance':
      return `Movement spells travel ${pct}% farther.`
    case 'trapDetect':
      return `Reveals enemy traps within ${magnitude} meters.`
    case 'reveal':
      return `A qualifying hit reveals that enemy for ${magnitude} seconds.`
    case 'fireVsBurn':
      return `Increases fire damage against a burning target by ${pct}%.`
    case 'reviveShield':
      return `Finishing a revive grants a shield of ${magnitude}.`
    case 'veilweave':
      return `Vanish for ${magnitude} seconds. Ends if you attack, cast, use an offensive item, or take damage.`
  }
}

export const EFFECT_LABEL: Record<EffectId, string> = {
  burnResist: 'Burn resistance',
  slowResist: 'Slow resistance',
  liftResist: 'Lift resistance',
  projectileSpeed: 'Projectile speed',
  potionSpeed: 'Faster healing draught',
  reviveSpeed: 'Faster revive',
  quietSteps: 'Quiet footsteps',
  moveDistance: 'Movement-spell distance',
  trapDetect: 'Trap sense',
  reveal: 'Reveal on hit',
  fireVsBurn: 'Fire against the burning',
  reviveShield: 'Shield after revive',
  veilweave: 'Veilweave',
}

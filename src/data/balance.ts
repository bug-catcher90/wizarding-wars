/**
 * Every combat and economy number the demo is allowed to tune.
 * Matchmaking code reads brackets from here and does not hard-code them.
 */

export const MAX_LEVEL = 10

export function xpToNext(level: number) {
  return BALANCE.xp.base + level * BALANCE.xp.perLevel
}

export const BALANCE = {
  xp: {
    base: 100,
    perLevel: 40,
    completion: 100,
    elimination: 50,
    assist: 25,
    revive: 40,
    /** First through fourth. */
    placement: [200, 120, 60, 0] as const,
    /** A hit counts toward an assist for this long. */
    assistWindow: 8,
  },
  gold: {
    completion: 50,
    placement: [100, 60, 30, 0] as const,
    boxCost: 300,
    duplicate: [30, 60, 120] as const,
    matchesPerBox: 3,
  },
  boxes: {
    tierWeights: [0.7, 0.25, 0.05] as const,
  },
  brackets: [
    { id: 'novice', name: 'Levels 1–4', min: 1, max: 4, gearTier: 1 as const },
    { id: 'adept', name: 'Levels 5–9', min: 5, max: 9, gearTier: 2 as const },
    { id: 'master', name: 'Levels 10+', min: 10, max: 99, gearTier: 3 as const },
  ],
  tiers: {
    1: { level: 1, budget: 3 },
    2: { level: 5, budget: 5 },
    3: { level: 10, budget: 7 },
  } as const,
  /** One budget point converts to these stat amounts. */
  pointValue: {
    health: 2,
    defense: 0.5,
    offense: 0.75,
    speed: 0.5,
  },
  base: { health: 100, defense: 0, offense: 0, speed: 0 },
  caps: { defense: 30, offense: 30, speed: 15 },
  talents: {
    points: 3,
    /** Alternative in each branch unlocks at this level. Starters are level 1. */
    alternativeLevel: { combat: 2, survival: 3, teamwork: 4 } as const,
  },
  ammo: {
    attack: { start: 16, max: 40, pack: 8 },
    control: { start: 3, max: 6, pack: 2 },
    movement: { start: 2, max: 4, pack: 1 },
  },
  bolt: { damage: 8, interval: 0.6, speed: 32, range: 18 },
  ward: { absorb: 40, duration: 1, cooldown: 8 },
  spells: {
    ember: { damage: 20, burn: 6, burnTime: 3, cooldown: 0.8, cost: 1 },
    frost: { damage: 18, slow: 0.2, slowTime: 1.5, cooldown: 0.9, cost: 1 },
    thunder: { center: 28, edge: 12, radius: 2.5, cooldown: 1.5, cost: 2 },
    skybind: { lift: 1.2, cooldown: 10, cost: 1, liftImmune: 3 },
    downfall: { damage: 16, slam: 12, warn: 0.7, radius: 2.2, cooldown: 10, cost: 1 },
    repulse: { damage: 8, wall: 8, cooldown: 8, cost: 1, push: 4.5 },
    rift: { distance: 6, cooldown: 7, cost: 1 },
    gale: { cooldown: 7, cost: 1, lift: 7.2, forward: 5.5 },
  },
  supplies: {
    stack: 2,
    heal: { amount: 35, duration: 3 },
    haste: { bonus: 0.15, duration: 5 },
    cleanse: { duration: 2 },
    spore: { duration: 5, radius: 4.5 },
    snare: { slow: 0.4, duration: 2 },
    blast: { warn: 0.5, damage: 25, radius: 2.4 },
    placeTime: 1.5,
    maxTraps: 2,
  },
  veil: {
    duration: { 1: 2, 2: 2.5, 3: 3 } as const,
    cooldown: 30,
  },
  /** Percentage-style effects. Identical names keep the strongest magnitude. */
  effects: {
    burnResist: [0.1, 0.15, 0.2],
    slowResist: [0.1, 0.15, 0.2],
    liftResist: [0.1, 0.15, 0.2],
    projectileSpeed: [0.1, 0.15, 0.2],
    potionSpeed: [0.1, 0.15, 0.2],
    reviveSpeed: [0.1, 0.15, 0.2],
    quietSteps: [0.1, 0.15, 0.2],
    moveDistance: [0.1, 0.15, 0.2],
    trapDetect: [5, 6, 7],
    reveal: [1.5, 2, 2.5],
    fireVsBurn: [0.1, 0.15, 0.2],
    reviveShield: [16, 22, 30],
  },
  revive: { duration: 4, health: 40, shieldTime: 4 },
  downed: { bleed: 18 },
  cosmeticLevel: 5,
  cosmeticId: 'gilded-hair',
} as const

export type GearTier = 1 | 2 | 3

export function bracketForLevel(level: number) {
  return (
    BALANCE.brackets.find((b) => level >= b.min && level <= b.max) ?? BALANCE.brackets[0]
  )
}

export function bracketForLevels(levels: number[]) {
  const top = levels.length ? Math.max(...levels) : 1
  return bracketForLevel(top)
}

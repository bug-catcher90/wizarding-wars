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
  bolt: { damage: 10, interval: 0.4, speed: 100, range: 40 },
  ward: { absorb: 50, duration: 0.8, cooldown: 8, raise: 0.05, arc: 120, recover: 0.2 },
  /**
   * One capsule for movement, headroom, and traversal tests.
   * Eye height sits below the top of the capsule.
   */
  body: {
    radius: 0.3,
    stand: 1.8,
    crouch: 1.2,
    eye: 1.62,
    crouchEye: 1.05,
  },
  /** Initial playtest locomotion. Distances are meters and times are seconds. */
  move: {
    walk: 4.5,
    sprint: 7,
    crouch: 2.3,
    aim: 3,
    back: 0.85,
    side: 1,
    accel: 35,
    brake: 45,
    airAccel: 8,
    sprintBlend: 0.15,
    crouchBlend: 0.18,
    chargeMove: 0.6,
    standHeight: 1.8,
    crouchHeight: 1.2,
  },
  jump: { apex: 0.85, gravity: 32, coyote: 0.1, buffer: 0.12, takeoffBlend: 0.1, landRecovery: 0.12 },
  /** Drop is the highest point this airborne trip, in meters. Under `safe` there is no damage. */
  fall: { safe: 1.45, lethal: 7.5, landAt: 0.7, hardAt: 2.4 },
  /** Glimmer outlines rivals and items. Reveal gear adds its own seconds on top. */
  glimmer: { time: 4, cooldown: 8, range: 16 },
  roll: { distance: 3, duration: 0.32, recovery: 0.08, cooldown: 2 },
  look: { pitch: 85, yawPerPx: 0.0024, bob: 0.015, aimSmooth: 0 },
  turn: { feet: 0.25 },
  cast: { buffer: 0.1 },
  wandSwitch: { time: 0.4, lower: 0.15 },
  loadoutDrop: { delay: 8 },
  /**
   * Local match clock, in seconds.
   * 0–8s: opening loot with the training wand. The satchel can be collected at 8s.
   * The veil holds for `zone.pause`, warns in the last 8s, then walks inward.
   * Sandbox skips the wait so the satchel can be taken immediately.
   */
  match: { loot: 8, delivery: 8, veilWarn: 8 },
  /** Bellhollow veil. Distances are meters. The last phase recenters on a tested courtyard. */
  zone: { pause: 40, shrink: 8, start: 180, targets: [130, 88, 52, 30] },
  /**
   * Firing patterns. Damage, range, and spread are the playtest defaults for each wand.
   * `reserve` is the shared pool for that pattern. Magazines stay on the carried instance.
   * The training wand has no magazine and no reserve.
   */
  wands: {
    default: { auto: false, windup: 0.05, recovery: 0.35, interval: 0.4, charge: 0, chargeHold: 0, magazine: 0, reload: 0, reserve: 0, damage: 10, range: 40, spread: 0, speed: 100, move: 1 },
    flicker: { auto: true, windup: 0, recovery: 0, interval: 0.1, charge: 0, chargeHold: 0, magazine: 35, reload: 1.6, reserve: 70, damage: 7, range: 28, spread: 0.035, speed: 90, move: 1 },
    spire: { auto: false, windup: 0.08, recovery: 0.32, interval: 0.4, charge: 0, chargeHold: 0, magazine: 8, reload: 1.5, reserve: 24, damage: 18, range: 48, spread: 0, speed: 120, move: 1 },
    briar: { auto: false, windup: 0.12, recovery: 0.73, interval: 0.85, charge: 0, chargeHold: 0, magazine: 4, reload: 1.8, reserve: 12, damage: 26, range: 14, spread: 0.16, speed: 70, move: 1 },
    astral: { auto: false, windup: 0, recovery: 1, interval: 0, charge: 0.8, chargeHold: 2, magazine: 3, reload: 2.2, reserve: 9, damage: 44, range: 36, spread: 0, speed: 60, move: 0.6 },
  },
  elements: {
    arc: { direct: 1, burn: 0, burnTime: 0, slow: 0, slowTime: 0, ward: 1 },
    ember: { direct: 0.85, burn: 6, burnTime: 3, slow: 0, slowTime: 0, ward: 1 },
    rime: { direct: 0.85, burn: 0, burnTime: 0, slow: 0.15, slowTime: 1, ward: 1 },
    rend: { direct: 0.9, burn: 0, burnTime: 0, slow: 0, slowTime: 0, ward: 1.5 },
  },
  spells: {
    ember: { damage: 20, burn: 6, burnTime: 3, cooldown: 0.8, cost: 1 },
    frost: { damage: 18, slow: 0.15, slowTime: 1, cooldown: 0.9, cost: 1 },
    thunder: { center: 28, edge: 12, radius: 2.5, cooldown: 1.5, cost: 2 },
    skybind: { windup: 0.25, recovery: 0.2, cooldown: 12, speed: 35, range: 25, lift: 1.2, liftTime: 0.9, immune: 3 },
    downfall: { windup: 0.2, recovery: 0.25, cooldown: 10, range: 20, radius: 2, warn: 0.65, damage: 20, slam: 15 },
    repulse: { windup: 0.12, recovery: 0.25, cooldown: 9, length: 5, angle: 70, push: 4, pushTime: 0.35, damage: 10, wall: 10 },
    frostbind: { windup: 0.18, recovery: 0.2, cooldown: 10, speed: 40, range: 25, damage: 10, slow: 0.3, slowTime: 1.5 },
    prism: { windup: 0.35, recovery: 0.25, cooldown: 18, range: 6, width: 3, height: 2.5, health: 100, life: 4 },
    echo: { windup: 0.2, recovery: 0.2, cooldown: 14, speed: 50, range: 35, reveal: 4 },
    rift: { windup: 0.12, recovery: 0.15, cooldown: 10, distance: 6, cost: 1 },
    gale: { windup: 0.15, recovery: 0.15, cooldown: 9, apex: 3, distance: 5, cost: 1 },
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

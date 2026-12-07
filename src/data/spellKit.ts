import { BALANCE } from './balance'
import type { ElementKind, SpellKind } from './types'

export type SpellRole = 'attack' | 'control' | 'movement'

export type CatalogSpell = {
  id: string
  name: string
  role: SpellRole
  element: ElementKind
  kind: SpellKind
  description: string
  damage: number
  cooldown: number
  cost: number
  speed: number
  range: number
  radius: number
  color: string
}

export const CATALOG_SPELLS: CatalogSpell[] = [
  {
    id: 'ember-lance',
    name: 'Ember Lance',
    role: 'attack',
    element: 'fire',
    kind: 'projectile',
    description: 'A fast lance. 20 damage, then 6 burn over 3 seconds. Burn refreshes and does not stack.',
    damage: BALANCE.spells.ember.damage,
    cooldown: BALANCE.spells.ember.cooldown,
    cost: BALANCE.spells.ember.cost,
    speed: 36,
    range: 24,
    radius: 0.28,
    color: '#ff6a2a',
  },
  {
    id: 'frost-shard',
    name: 'Frost Shard',
    role: 'attack',
    element: 'ice',
    kind: 'projectile',
    description: '18 damage and a 20% slow for 1.5 seconds.',
    damage: BALANCE.spells.frost.damage,
    cooldown: BALANCE.spells.frost.cooldown,
    cost: BALANCE.spells.frost.cost,
    speed: 32,
    range: 22,
    radius: 0.28,
    color: '#7fd7ff',
  },
  {
    id: 'thunder-orb',
    name: 'Thunder Orb',
    role: 'attack',
    element: 'lightning',
    kind: 'projectile',
    description: 'A slower orb. 28 damage at the center, 12 at the edge of 2.5 meters. Costs 2 charges.',
    damage: BALANCE.spells.thunder.center,
    cooldown: BALANCE.spells.thunder.cooldown,
    cost: BALANCE.spells.thunder.cost,
    speed: 14,
    range: 18,
    radius: BALANCE.spells.thunder.radius,
    color: '#ffe566',
  },
  {
    id: 'skybind',
    name: 'Skybind',
    role: 'control',
    element: 'force',
    kind: 'control',
    description: 'Lifts one enemy for 1.2 seconds. They can still aim, cast, and ward. A lift cannot be reapplied for 3 seconds after it ends.',
    damage: 0,
    cooldown: BALANCE.spells.skybind.cooldown,
    cost: BALANCE.spells.skybind.cost,
    speed: 22,
    range: 16,
    radius: 0.35,
    color: '#c4b5fd',
  },
  {
    id: 'downfall',
    name: 'Downfall',
    role: 'control',
    element: 'force',
    kind: 'control',
    description: 'Marks a small area. After a 0.7-second warning it deals 16 damage, interrupts casting, and slams a suspended target for 12 more.',
    damage: BALANCE.spells.downfall.damage,
    cooldown: BALANCE.spells.downfall.cooldown,
    cost: BALANCE.spells.downfall.cost,
    speed: 0,
    range: 14,
    radius: 2.2,
    color: '#8b6cff',
  },
  {
    id: 'repulse',
    name: 'Repulse',
    role: 'control',
    element: 'air',
    kind: 'control',
    description: 'A short cone. 8 damage and a push, plus 8 if they hit a wall.',
    damage: BALANCE.spells.repulse.damage,
    cooldown: BALANCE.spells.repulse.cooldown,
    cost: BALANCE.spells.repulse.cost,
    speed: 0,
    range: 4.2,
    radius: 0.7,
    color: '#b8f0d8',
  },
  {
    id: 'rift-step',
    name: 'Rift Step',
    role: 'movement',
    element: 'air',
    kind: 'dash',
    description: 'Teleport up to 6 meters along your aim, stopping before solid ground. The destination flashes.',
    damage: 0,
    cooldown: BALANCE.spells.rift.cooldown,
    cost: BALANCE.spells.rift.cost,
    speed: 0,
    range: BALANCE.spells.rift.distance,
    radius: 0,
    color: '#e8fff4',
  },
  {
    id: 'gale-leap',
    name: 'Gale Leap',
    role: 'movement',
    element: 'air',
    kind: 'dash',
    description: 'Launch upward and forward on a visible trail of air.',
    damage: 0,
    cooldown: BALANCE.spells.gale.cooldown,
    cost: BALANCE.spells.gale.cost,
    speed: 0,
    range: BALANCE.spells.gale.forward,
    radius: 0,
    color: '#d7fff0',
  },
]

export const CATALOG_BY_ID = Object.fromEntries(CATALOG_SPELLS.map((s) => [s.id, s])) as Record<string, CatalogSpell>

/** One Hogwarts-style wheel: four slots, any of which may be empty. */
export type SpellSet = [string | null, string | null, string | null, string | null]
/** Four wheels. A match shows one wheel, and Tab steps to the next. */
export type SpellLoadout = { sets: [SpellSet, SpellSet, SpellSet, SpellSet] }

const emptySet = (): SpellSet => [null, null, null, null]

export const DEFAULT_SPELLS: SpellLoadout = {
  sets: [
    ['ember-lance', 'frost-shard', 'skybind', 'rift-step'],
    emptySet(),
    emptySet(),
    emptySet(),
  ],
}

function knownSpell(id: unknown) {
  return typeof id === 'string' && CATALOG_BY_ID[id] ? id : null
}

function asSet(value: unknown): SpellSet {
  const list = Array.isArray(value) ? value : []
  return [knownSpell(list[0]), knownSpell(list[1]), knownSpell(list[2]), knownSpell(list[3])]
}

/** Accept the four-wheel loadout, and the older two-attack loadout saved before it. */
export function normalizeSpellLoadout(raw: unknown): SpellLoadout {
  if (raw && typeof raw === 'object' && Array.isArray((raw as { sets?: unknown }).sets)) {
    const sets = (raw as { sets: unknown[] }).sets
    return { sets: [asSet(sets[0]), asSet(sets[1]), asSet(sets[2]), asSet(sets[3])] }
  }
  if (raw && typeof raw === 'object' && 'attacks' in raw) {
    const old = raw as { attacks?: unknown[]; control?: unknown; movement?: unknown }
    return {
      sets: [
        [
          knownSpell(old.attacks?.[0]) ?? 'ember-lance',
          knownSpell(old.attacks?.[1]) ?? 'frost-shard',
          knownSpell(old.control) ?? 'skybind',
          knownSpell(old.movement) ?? 'rift-step',
        ],
        emptySet(),
        emptySet(),
        emptySet(),
      ],
    }
  }
  return { sets: [asSet(DEFAULT_SPELLS.sets[0]), emptySet(), emptySet(), emptySet()] }
}

export function spellsOfRole(role: SpellRole) {
  return CATALOG_SPELLS.filter((s) => s.role === role)
}

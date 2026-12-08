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
  attack('arc', 'Arc', 'force', 'Full direct damage. The wand decides the firing pattern.', '#f4efe2'),
  attack('ember', 'Ember', 'fire', '85% direct damage, then 6 burn over 3 seconds.', '#ff6a2a'),
  attack('rime', 'Rime', 'ice', '85% direct damage and a 15% slow for 1 second.', '#7fd7ff'),
  attack('rend', 'Rend', 'lightning', '90% direct damage, and half again against wards, barriers, and traps.', '#e7d2ff'),
  utility('skybind', 'Skybind', 'control', 'force', 'control', 'Lifts a target about 1.2 meters for 0.9 seconds. They can still aim, cast, and ward.', BALANCE.spells.skybind),
  utility('downfall', 'Downfall', 'control', 'force', 'aoe', 'A marked circle strikes 0.65 seconds after release.', BALANCE.spells.downfall),
  utility('repulse', 'Repulse', 'control', 'air', 'control', 'A short cone that pushes and can add a wall hit.', BALANCE.spells.repulse),
  utility('frostbind', 'Frostbind', 'control', 'ice', 'projectile', '10 damage and a 30% slow for 1.5 seconds.', BALANCE.spells.frostbind),
  utility('prism-wall', 'Prism Wall', 'control', 'utility', 'control', 'A short barrier. It stops bolts from both teams and lets people through.', BALANCE.spells.prism),
  utility('echo-mark', 'Echo Mark', 'control', 'utility', 'projectile', 'Reveals a target to the squad. Invisibility ends the mark.', BALANCE.spells.echo),
  utility('rift-step', 'Rift Step', 'movement', 'air', 'dash', 'Step up to 6 meters along aim. The path is checked and the arrival is visible.', BALANCE.spells.rift),
  utility('gale-leap', 'Gale Leap', 'movement', 'air', 'dash', 'A high leap with its own arc. Attacks are legal again after recovery, even in the air.', BALANCE.spells.gale),
]

function attack(id: string, name: string, element: CatalogSpell['element'], description: string, color: string): CatalogSpell {
  return { id, name, role: 'attack', element, kind: 'projectile', description, damage: 0, cooldown: 0, cost: 1, speed: 0, range: 0, radius: 0.3, color }
}

function utility(
  id: string,
  name: string,
  role: SpellRole,
  element: CatalogSpell['element'],
  kind: CatalogSpell['kind'],
  description: string,
  spec: { cooldown: number; speed?: number; range?: number; distance?: number; length?: number; damage?: number; radius?: number },
): CatalogSpell {
  return {
    id,
    name,
    role,
    element,
    kind,
    description,
    damage: spec.damage ?? 0,
    cooldown: spec.cooldown,
    cost: 0,
    speed: spec.speed ?? 0,
    range: spec.range ?? spec.distance ?? spec.length ?? 0,
    radius: spec.radius ?? 0.4,
    color: '#d4b15a',
  }
}

export const CATALOG_BY_ID = Object.fromEntries(CATALOG_SPELLS.map((s) => [s.id, s])) as Record<string, CatalogSpell>

/** Four unrestricted slots on one carried wand. */
export type SpellSet = [string | null, string | null, string | null, string | null]

/** A wand the player has chosen to carry. Instance id keeps magazines apart when two wands share a pattern. */
export type CarriedWand = {
  instanceId: string
  gearId: string
  slots: SpellSet
}

/** Up to two carried wands. Each one keeps its own four slots. */
export type SpellLoadout = {
  wands: [CarriedWand | null, CarriedWand | null]
}

const OPENING: SpellSet = ['ember', 'rime', 'skybind', 'rift-step']

export const DEFAULT_SPELLS: SpellLoadout = {
  wands: [{ instanceId: 'starter-ember-wand', gearId: 'ember-wand', slots: [...OPENING] }, null],
}

export function emptySlots(): SpellSet {
  return [null, null, null, null]
}

export function carriedWand(gearId: string, slots: SpellSet, instanceId?: string): CarriedWand {
  return { instanceId: instanceId || `wand-${gearId}`, gearId, slots: [slots[0], slots[1], slots[2], slots[3]] }
}

const LEGACY_SPELL: Record<string, string> = {
  'ember-lance': 'ember',
  'frost-shard': 'rime',
  'thunder-orb': 'arc',
}

export type LoadoutRead = { loadout: SpellLoadout; changed: boolean; notice: string }

export type LoadoutContext = {
  equippedWand?: string | null
  ownedWands?: string[]
}

const MIGRATION = 'Saved spells were copied onto each carried wand. Each wand now keeps its own four slots.'

function knownSpell(id: unknown, changed: { value: boolean }) {
  if (typeof id !== 'string' || id === '') return null
  const mapped = LEGACY_SPELL[id] ?? id
  if (mapped !== id) changed.value = true
  return CATALOG_BY_ID[mapped] ? mapped : null
}

function asSet(value: unknown, changed: { value: boolean }): SpellSet {
  const list = Array.isArray(value) ? value : []
  return [knownSpell(list[0], changed), knownSpell(list[1], changed), knownSpell(list[2], changed), knownSpell(list[3], changed)]
}

const NOTICE = 'Your saved spells were updated. Only the first four slots were kept, and older spell names were matched to the current list.'

function pairFromSlots(slots: SpellSet, notice: string, ctx: LoadoutContext): LoadoutRead {
  const owned = (ctx.ownedWands ?? []).filter((id) => id)
  const primary = ctx.equippedWand && (owned.length === 0 || owned.includes(ctx.equippedWand)) ? ctx.equippedWand : owned[0] ?? 'ember-wand'
  const spare = owned.find((id) => id !== primary) ?? (ctx.equippedWand ? null : 'thorn-wand')
  const wands: SpellLoadout['wands'] = [
    carriedWand(primary, slots, `migrated-${primary}-a`),
    spare ? carriedWand(spare, slots, `migrated-${spare}-b`) : null,
  ]
  return { loadout: { wands }, changed: true, notice: notice || MIGRATION }
}

function readCarried(raw: unknown, changed: { value: boolean }): CarriedWand | null {
  if (!raw || typeof raw !== 'object') return null
  const row = raw as { instanceId?: unknown; gearId?: unknown; slots?: unknown }
  if (typeof row.gearId !== 'string' || !row.gearId) return null
  const slots = asSet(row.slots, changed)
  const instanceId = typeof row.instanceId === 'string' && row.instanceId ? row.instanceId : `wand-${row.gearId}`
  return carriedWand(row.gearId, slots, instanceId)
}

/** Read a two-wand loadout. An older shared four-slot save is copied onto each carried wand. */
export function readSpellLoadout(raw: unknown, ctx: LoadoutContext = {}): LoadoutRead {
  const changed = { value: false }
  if (raw && typeof raw === 'object' && Array.isArray((raw as { wands?: unknown }).wands)) {
    const list = (raw as { wands: unknown[] }).wands
    const first = readCarried(list[0], changed)
    const second = readCarried(list[1], changed)
    if (second && first && second.gearId === first.gearId) {
      changed.value = true
      return { loadout: { wands: [first, null] }, changed: true, notice: 'The spare wand matched the first, so only one was kept.' }
    }
    return { loadout: { wands: [first, second] }, changed: changed.value, notice: changed.value ? NOTICE : '' }
  }
  if (raw && typeof raw === 'object' && Array.isArray((raw as { slots?: unknown }).slots)) {
    return pairFromSlots(asSet((raw as { slots: unknown }).slots, changed), changed.value ? `${NOTICE} ${MIGRATION}` : MIGRATION, ctx)
  }
  if (raw && typeof raw === 'object' && Array.isArray((raw as { sets?: unknown }).sets)) {
    const sets = (raw as { sets: unknown[] }).sets
    return pairFromSlots(asSet(sets[0], changed), `${NOTICE} ${MIGRATION}`, ctx)
  }
  if (raw && typeof raw === 'object' && 'attacks' in raw) {
    const old = raw as { attacks?: unknown[]; control?: unknown; movement?: unknown }
    const slots: SpellSet = [
      knownSpell(old.attacks?.[0], changed) ?? 'ember',
      knownSpell(old.attacks?.[1], changed) ?? 'rime',
      knownSpell(old.control, changed) ?? 'skybind',
      knownSpell(old.movement, changed) ?? 'rift-step',
    ]
    return pairFromSlots(slots, `${NOTICE} ${MIGRATION}`, ctx)
  }
  return { loadout: { wands: [carriedWand('ember-wand', OPENING, 'starter-ember-wand'), null] }, changed: false, notice: '' }
}

export function normalizeSpellLoadout(raw: unknown): SpellLoadout {
  return readSpellLoadout(raw).loadout
}

export function spellsOfRole(role: SpellRole) {
  return CATALOG_SPELLS.filter((s) => s.role === role)
}

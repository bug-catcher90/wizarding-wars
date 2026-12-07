export type Phase =
  | 'title'
  | 'menu'
  | 'appearance'
  | 'gear'
  | 'spells'
  | 'skills'
  | 'settings'
  | 'gameSelect'
  | 'serverSelect'
  | 'characterSelect'
  | 'teamSorting'
  | 'lookingGlass'
  | 'match'
  | 'lobby'
  | 'rewards'
  | 'results'

export type ElementKind = 'fire' | 'ice' | 'lightning' | 'force' | 'air' | 'utility'

export type SpellKind =
  | 'projectile'
  | 'aoe'
  | 'dash'
  | 'heal'
  | 'buff'
  | 'control'
  | 'shield'

export type ItemKind = 'material' | 'potion' | 'trap' | 'scroll' | 'accessory'

export type ActorStatus = {
  slowUntil: number
  rootUntil: number
  shockUntil: number
  wardUntil: number
  speedUntil: number
}

export type InventoryItem = {
  id: string
  defId: string
  qty: number
}

export type SpellDef = {
  id: string
  name: string
  element: ElementKind
  kind: SpellKind
  description: string
  damage: number
  heal: number
  stamina: number
  cooldown: number
  speed: number
  radius: number
  range: number
  control: number
  color: string
}

export type ArchetypeDef = {
  id: string
  name: string
  title: string
  role: string
  element: ElementKind
  blurb: string
  spells: string[]
  stats: {
    damage: number
    defense: number
    recovery: number
    control: number
    mobility: number
  }
  maxHp: number
  maxStamina: number
  resists: Partial<Record<ElementKind, number>>
  cloak: string
  accent: string
  playable: boolean
  skin: string
  hair: string
  hat: boolean
}

export type TeamDef = {
  id: string
  name: string
  epithet: string
  colors: { primary: string; secondary: string; cloth: string }
  crest: string
  dorm: string
  spawn: { x: number; z: number }
  lore: string
}

export type LootDef = {
  id: string
  name: string
  kind: ItemKind
  element?: ElementKind
  description: string
  color: string
}

export type RecipeDef = {
  id: string
  name: string
  station: 'alchemy' | 'enchant'
  inputs: [string, string]
  output: string
  description: string
}

export type ServerDef = {
  id: string
  name: string
  region: string
  ping: number
  listedPlayers: number
  maxPlayers: number
  mode: string
  flavor: string
}

export type GameModeDef = {
  id: string
  name: string
  tag: string
  description: string
  locked: boolean
}

import type { LootDef, RecipeDef } from './types'

export const LOOT: LootDef[] = [
  { id: 'embercap', name: 'Embercap', kind: 'material', element: 'fire', description: 'A cap mushroom that smolders without burning.', color: '#ff6a2a' },
  { id: 'frostroot', name: 'Frostroot', kind: 'material', element: 'ice', description: 'Pale root that numbs the tongue.', color: '#7fd7ff' },
  { id: 'sparkreed', name: 'Sparkreed', kind: 'material', element: 'lightning', description: 'Hollow reed that ticks with static.', color: '#ffe566' },
  { id: 'gravemoss', name: 'Gravemoss', kind: 'material', element: 'force', description: 'Heavy moss that pulls slightly downward.', color: '#8b6cff' },
  { id: 'windthistle', name: 'Windthistle', kind: 'material', element: 'air', description: 'Down that never quite settles.', color: '#e8fff4' },
  { id: 'wardcrystal', name: 'Wardcrystal', kind: 'material', element: 'utility', description: 'A chip of the conservatory’s old veil.', color: '#f0d48a' },
  { id: 'vital-draught', name: 'Vital Draught', kind: 'potion', description: 'Restores a generous measure of vitality.', color: '#e05a6a' },
  { id: 'ward-tonic', name: 'Ward Tonic', kind: 'potion', description: 'Briefly thickens the Aegis around you.', color: '#f0d48a' },
  { id: 'swift-ichor', name: 'Swift Ichor', kind: 'potion', description: 'Wind in a vial. You run like rumor.', color: '#b8f0d8' },
  { id: 'binding-snare', name: 'Binding Snare', kind: 'trap', description: 'A floor-rune that roots the next rival to cross it.', color: '#8b6cff' },
  { id: 'cinder-mine', name: 'Cinder Mine', kind: 'trap', description: 'A buried bloom of fire, waiting for a step.', color: '#ff6a2a' },
  { id: 'rimebloom', name: 'Rimebloom', kind: 'trap', description: 'Frost enchantment that slows a whole stride.', color: '#7fd7ff' },
  { id: 'scroll-emberlash', name: 'Scroll of Emberlash', kind: 'scroll', description: 'Inscribe Emberlash into an empty spell slot.', color: '#ff6a2a' },
  { id: 'scroll-rimebind', name: 'Scroll of Rimebind', kind: 'scroll', description: 'Inscribe Rimebind into an empty spell slot.', color: '#7fd7ff' },
  { id: 'copper-circlet', name: 'Copper Circlet', kind: 'accessory', description: 'A humble band that hardens the brow. +8 defense.', color: '#b87333' },
  { id: 'ember-band', name: 'Ember Band', kind: 'accessory', description: 'Warms the wand-hand. Fire casts bite harder.', color: '#ff6a2a' },
]

export const LOOT_BY_ID = Object.fromEntries(LOOT.map((l) => [l.id, l]))

export const RECIPES: RecipeDef[] = [
  { id: 'r-vital', name: 'Vital Draught', station: 'alchemy', inputs: ['embercap', 'frostroot'], output: 'vital-draught', description: 'Embercap + Frostroot' },
  { id: 'r-ward', name: 'Ward Tonic', station: 'alchemy', inputs: ['sparkreed', 'wardcrystal'], output: 'ward-tonic', description: 'Sparkreed + Wardcrystal' },
  { id: 'r-swift', name: 'Swift Ichor', station: 'alchemy', inputs: ['windthistle', 'embercap'], output: 'swift-ichor', description: 'Windthistle + Embercap' },
  { id: 'r-snare', name: 'Binding Snare', station: 'enchant', inputs: ['gravemoss', 'sparkreed'], output: 'binding-snare', description: 'Gravemoss + Sparkreed' },
  { id: 'r-mine', name: 'Cinder Mine', station: 'enchant', inputs: ['embercap', 'gravemoss'], output: 'cinder-mine', description: 'Embercap + Gravemoss' },
  { id: 'r-rime', name: 'Rimebloom', station: 'enchant', inputs: ['frostroot', 'windthistle'], output: 'rimebloom', description: 'Frostroot + Windthistle' },
]

export const SCROLL_TO_SPELL: Record<string, string> = {
  'scroll-emberlash': 'emberlash',
  'scroll-rimebind': 'rimebind',
}

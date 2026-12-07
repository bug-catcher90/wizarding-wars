import { BALANCE } from './balance'
import { GEAR_BY_ID } from './gearCatalog'

export type WandPatternId = keyof typeof BALANCE.wands

const BY_NAME: Record<string, WandPatternId> = {
  'Ember Wand': 'flicker',
  'Pyre Staff': 'flicker',
  'Thorn Wand': 'spire',
  'Cinder Rod': 'briar',
  'Hex Rod': 'astral',
  'Veil Staff': 'astral',
}

export function patternForWand(id: string | null | undefined): WandPatternId {
  if (!id) return 'default'
  const item = GEAR_BY_ID[id]
  if (!item || item.slot !== 'wand') return 'default'
  return BY_NAME[item.name] ?? 'spire'
}

export function wandStats(id: WandPatternId) {
  return BALANCE.wands[id]
}

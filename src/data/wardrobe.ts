export const WARDROBE_SLOTS = [
  'hair',
  'handwear',
  'facewear',
  'headwear',
  'robes',
  'outfit',
  'shoes',
] as const

export type WardrobeSlot = (typeof WARDROBE_SLOTS)[number]

export type WardrobeLoadout = Record<WardrobeSlot, string | null>

/** The six gear slots the character build fits and the gear menu shows. */
export const GEAR_SLOTS = ['headwear', 'facewear', 'handwear', 'robes', 'outfit', 'shoes'] as const

export type GearSlot = (typeof GEAR_SLOTS)[number]

export type WardrobeAsset = {
  id: string
  slot: WardrobeSlot
  name: string
  blurb: string
  /** 1 is worn on the body, 2 goes over layer 1. Hair has no layer. */
  layer: 0 | 1 | 2
  icon?: string
  defence: number
  offence: number
  weight: number
}

export const WARDROBE_ASSETS: WardrobeAsset[] = [
  {
    id: 'short-crop',
    slot: 'hair',
    name: 'Short Crop',
    blurb: 'Close MakeHuman hair, fitted to the skull so every body can wear it. More cuts later.',
    layer: 0,
    defence: 0,
    offence: 0,
    weight: 0,
  },
  {
    id: 'pointed-hat',
    slot: 'headwear',
    name: 'Pointed Hat',
    blurb: 'Black felt with a slumped peak and a wide waved brim, banded in house colour. Built round this head and its hair.',
    layer: 1,
    icon: '/ui/wardrobe/headwear.png',
    defence: 4,
    offence: 0,
    weight: 2,
  },
  {
    id: 'scholar-lenses',
    slot: 'facewear',
    name: 'Scholar Lenses',
    blurb: 'Round gold-wire spectacles. They rest on the bridge of the nose and hook behind the ears.',
    layer: 1,
    icon: '/ui/wardrobe/facewear.png',
    defence: 1,
    offence: 0,
    weight: 0,
  },
  {
    id: 'hearth-gloves',
    slot: 'handwear',
    name: 'Hearth Gloves',
    blurb: 'Short tan leather gloves, a stall for every finger, the cuff closing over the shirt cuff.',
    layer: 1,
    icon: '/ui/wardrobe/handwear.png',
    defence: 6,
    offence: 2,
    weight: 1,
  },
  {
    id: 'school-robe',
    slot: 'robes',
    name: 'Conservatory Robe',
    blurb: 'Open black wool robe with bell sleeves, a hood, gold piping and clasp, lined in house colour.',
    layer: 2,
    icon: '/ui/wardrobe/robes.png',
    defence: 22,
    offence: 4,
    weight: 8,
  },
  {
    id: 'scholar-set',
    slot: 'outfit',
    name: 'Scholar Uniform',
    blurb: 'White collared shirt, striped tie, cable-knit vest trimmed in house colours, and chalk-stripe wool trousers.',
    layer: 1,
    icon: '/ui/wardrobe/outfit.png',
    defence: 8,
    offence: 1,
    weight: 4,
  },
  {
    id: 'leather-boots',
    slot: 'shoes',
    name: 'Cuffed Leather Boots',
    blurb: 'Brown calf boots with a folded cuff. The trousers tuck inside.',
    layer: 1,
    icon: '/ui/wardrobe/shoes.png',
    defence: 5,
    offence: 0,
    weight: 3,
  },
]

export const ASSET_BY_ID = Object.fromEntries(WARDROBE_ASSETS.map((a) => [a.id, a])) as Record<string, WardrobeAsset>

export const ASSETS_BY_SLOT = WARDROBE_SLOTS.reduce(
  (acc, slot) => {
    acc[slot] = WARDROBE_ASSETS.filter((a) => a.slot === slot)
    return acc
  },
  {} as Record<WardrobeSlot, WardrobeAsset[]>,
)

export const SLOT_LABEL: Record<WardrobeSlot, string> = {
  hair: 'Hair',
  handwear: 'Handwear',
  facewear: 'Facewear',
  headwear: 'Headwear',
  robes: 'Cloaks and robes',
  outfit: 'Outfit',
  shoes: 'Shoes',
}

export const SLOT_SIDE: Record<WardrobeSlot, 'left' | 'right'> = {
  hair: 'left',
  headwear: 'left',
  facewear: 'left',
  handwear: 'left',
  robes: 'right',
  outfit: 'right',
  shoes: 'right',
}

export function emptyLoadout(): WardrobeLoadout {
  return {
    hair: null,
    handwear: null,
    facewear: null,
    headwear: null,
    robes: null,
    outfit: null,
    shoes: null,
  }
}

/** Looking-glass inspects the nude base: hair on, clothes off. */
export function inspectLoadout(): WardrobeLoadout {
  return {
    ...emptyLoadout(),
    hair: 'short-crop',
  }
}

export function defaultLoadout(_hat = false): WardrobeLoadout {
  return inspectLoadout()
}

/** Every slot filled with its item. */
export function fullLoadout(hat = true): WardrobeLoadout {
  const out = inspectLoadout()
  for (const slot of GEAR_SLOTS) out[slot] = ASSETS_BY_SLOT[slot][0]?.id ?? null
  if (!hat) out.headwear = null
  return out
}

export function combatLoadout(hat = false): WardrobeLoadout {
  return {
    ...fullLoadout(hat),
    facewear: null,
  }
}

/** Which gear slots a loadout wears, as the character runtime wants it. */
export function wornSlots(loadout: WardrobeLoadout): Record<GearSlot, boolean> {
  const out = {} as Record<GearSlot, boolean>
  for (const slot of GEAR_SLOTS) out[slot] = loadout[slot] != null
  return out
}

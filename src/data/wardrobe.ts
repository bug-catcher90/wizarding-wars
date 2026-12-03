export const WARDROBE_SLOTS = [
  'handwear',
  'facewear',
  'headwear',
  'robes',
  'outfit',
  'shoes',
] as const

export type WardrobeSlot = (typeof WARDROBE_SLOTS)[number]

export type WardrobeLoadout = Record<WardrobeSlot, string | null>

export type WardrobeAsset = {
  id: string
  slot: WardrobeSlot
  name: string
  blurb: string
  defence: number
  offence: number
  weight: number
}

export const WARDROBE_ASSETS: WardrobeAsset[] = [
  {
    id: 'hearth-gloves',
    slot: 'handwear',
    name: 'Hearth Gloves',
    blurb: 'Short leather gloves cut to the wrist, with stalls for each finger.',
    defence: 6,
    offence: 2,
    weight: 1,
  },
  {
    id: 'scholar-lenses',
    slot: 'facewear',
    name: 'Scholar Lenses',
    blurb: 'Wire spectacles. More theatre than ward, but they sit on the bridge as they should.',
    defence: 1,
    offence: 0,
    weight: 0,
  },
  {
    id: 'pointed-hat',
    slot: 'headwear',
    name: 'Pointed Hat',
    blurb: 'A tall academic peak. Sits on the skull and turns with the head.',
    defence: 4,
    offence: 0,
    weight: 2,
  },
  {
    id: 'open-coat',
    slot: 'robes',
    name: 'Open Conservatory Coat',
    blurb: 'A long open coat over the shirt and trousers. Third layer, cut to the shin.',
    defence: 22,
    offence: 4,
    weight: 8,
  },
  {
    id: 'scholar-set',
    slot: 'outfit',
    name: 'Scholar Shirt & Trousers',
    blurb: 'White long-sleeve shirt and black trousers. Second layer over the nude.',
    defence: 8,
    offence: 1,
    weight: 4,
  },
  {
    id: 'leather-boots',
    slot: 'shoes',
    name: 'Leather Boots',
    blurb: 'Leather shoes fitted to the feet, worn over the nude as the second layer.',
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
  handwear: 'Handwear',
  facewear: 'Facewear',
  headwear: 'Headwear',
  robes: 'Cloaks and robes',
  outfit: 'Outfit',
  shoes: 'Shoes',
}

export const SLOT_SIDE: Record<WardrobeSlot, 'left' | 'right'> = {
  handwear: 'left',
  facewear: 'left',
  headwear: 'left',
  robes: 'right',
  outfit: 'right',
  shoes: 'right',
}

export function emptyLoadout(): WardrobeLoadout {
  return {
    handwear: null,
    facewear: null,
    headwear: null,
    robes: null,
    outfit: null,
    shoes: null,
  }
}

export function defaultLoadout(hat = false): WardrobeLoadout {
  return {
    handwear: 'hearth-gloves',
    facewear: 'scholar-lenses',
    headwear: hat ? 'pointed-hat' : null,
    robes: 'open-coat',
    outfit: 'scholar-set',
    shoes: 'leather-boots',
  }
}

export function combatLoadout(hat = false): WardrobeLoadout {
  return {
    handwear: null,
    facewear: null,
    headwear: hat ? 'pointed-hat' : null,
    robes: 'open-coat',
    outfit: 'scholar-set',
    shoes: 'leather-boots',
  }
}

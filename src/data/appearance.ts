export type Gender = 'male' | 'female'
export type WandHand = 'left' | 'right'

/** What a player can change about the wizard itself. Ids match the character build. */
export type Appearance = {
  gender: Gender
  skin: string
  hair: string
  hairColor: string
  eyes: string
  hand: WandHand
}

export const GENDERS: { id: Gender; name: string }[] = [
  { id: 'female', name: 'Witch' },
  { id: 'male', name: 'Wizard' },
]

export const WAND_HANDS: { id: WandHand; name: string }[] = [
  { id: 'right', name: 'Right' },
  { id: 'left', name: 'Left' },
]

export type SkinTone = {
  id: string
  name: string
  /** Which painted skin the tone starts from. */
  base: 'light' | 'dark'
  /** Linear multiplier laid over the picture. */
  tint: [number, number, number]
  swatch: string
}

export const SKIN_TONES: SkinTone[] = [
  { id: 'porcelain', name: 'Porcelain', base: 'light', tint: [1.0, 1.0, 1.0], swatch: '#f0d2c0' },
  { id: 'fair', name: 'Fair', base: 'light', tint: [1.0, 0.9, 0.8], swatch: '#e9c3a6' },
  { id: 'honey', name: 'Honey', base: 'light', tint: [0.9, 0.74, 0.58], swatch: '#d9ab82' },
  { id: 'olive', name: 'Olive', base: 'light', tint: [0.74, 0.6, 0.44], swatch: '#c2966a' },
  { id: 'bronze', name: 'Bronze', base: 'light', tint: [0.58, 0.42, 0.29], swatch: '#a87650' },
  { id: 'umber', name: 'Umber', base: 'dark', tint: [1.9, 1.75, 1.6], swatch: '#8a5a3c' },
  { id: 'walnut', name: 'Walnut', base: 'dark', tint: [1.25, 1.2, 1.15], swatch: '#6b422b' },
  { id: 'ebony', name: 'Ebony', base: 'dark', tint: [0.8, 0.78, 0.78], swatch: '#4a2c1d' },
]

export type HairStyle = { id: string; name: string }

export const HAIR_STYLES: HairStyle[] = [
  { id: 'bald', name: 'Bare' },
  { id: 'buzz', name: 'Cropped' },
  { id: 'short01', name: 'Brushed back' },
  { id: 'short02', name: 'Tousled' },
  { id: 'short03', name: 'Side sweep' },
  { id: 'short04', name: 'Scholar cut' },
  { id: 'afro01', name: 'Curls' },
  { id: 'bob01', name: 'Fringed bob' },
  { id: 'bob02', name: 'Long bob' },
  { id: 'ponytail01', name: 'Ponytail' },
  { id: 'braid01', name: 'Braid' },
  { id: 'long01', name: 'Long' },
]

export const hairIcon = (id: string, gender: Gender = 'female') => `/ui/appearance/hair-${id}-${gender}.png`

export type Swatch = { id: string; name: string; color: string }

export const HAIR_COLORS: Swatch[] = [
  { id: 'raven', name: 'Raven', color: '#16110f' },
  { id: 'espresso', name: 'Espresso', color: '#2e1c13' },
  { id: 'chestnut', name: 'Chestnut', color: '#53301c' },
  { id: 'auburn', name: 'Auburn', color: '#73301a' },
  { id: 'copper', name: 'Copper', color: '#a84d1f' },
  { id: 'honey', name: 'Honey', color: '#9a6f3a' },
  { id: 'wheat', name: 'Wheat', color: '#c9a566' },
  { id: 'platinum', name: 'Platinum', color: '#ded3bd' },
  { id: 'ash', name: 'Ash', color: '#7d7a78' },
  { id: 'silver', name: 'Silver', color: '#c6c9cf' },
  { id: 'plum', name: 'Plum', color: '#4a2147' },
  { id: 'midnight', name: 'Midnight', color: '#1a2a4d' },
  { id: 'gilded-hair', name: 'Gilded', color: '#e4c56a' },
]

export const EYE_COLORS: Swatch[] = [
  { id: 'brown', name: 'Brown', color: '#5a3018' },
  { id: 'brownlight', name: 'Hazel', color: '#8a5a2a' },
  { id: 'green', name: 'Green', color: '#4f7a3a' },
  { id: 'bluegreen', name: 'Sea', color: '#3f7f7a' },
  { id: 'blue', name: 'Blue', color: '#3f6fa8' },
  { id: 'lightblue', name: 'Sky', color: '#7fb0d8' },
  { id: 'deepblue', name: 'Deep blue', color: '#27408a' },
  { id: 'grey', name: 'Grey', color: '#7f8a94' },
  { id: 'ice', name: 'Ice', color: '#b9d3e0' },
]

export const DEFAULT_APPEARANCE: Appearance = {
  gender: 'female',
  skin: 'fair',
  hair: 'bob02',
  hairColor: 'chestnut',
  eyes: 'green',
  hand: 'right',
}

const byId = <T extends { id: string }>(list: T[], id: string) => list.find((x) => x.id === id) ?? list[0]

export const skinTone = (id: string) => byId(SKIN_TONES, id)
export const hairColor = (id: string) => byId(HAIR_COLORS, id)
export const eyeColor = (id: string) => byId(EYE_COLORS, id)
export const hairStyle = (id: string) => byId(HAIR_STYLES, id)

/** Keep a stored appearance usable after the option lists change. */
export function cleanAppearance(a: Partial<Appearance> | undefined): Appearance {
  const d = DEFAULT_APPEARANCE
  return {
    gender: a?.gender === 'male' || a?.gender === 'female' ? a.gender : d.gender,
    skin: SKIN_TONES.some((s) => s.id === a?.skin) ? a!.skin! : d.skin,
    hair: HAIR_STYLES.some((s) => s.id === a?.hair) ? a!.hair! : d.hair,
    hairColor: HAIR_COLORS.some((s) => s.id === a?.hairColor) ? a!.hairColor! : d.hairColor,
    eyes: EYE_COLORS.some((s) => s.id === a?.eyes) ? a!.eyes! : d.eyes,
    hand: a?.hand === 'left' || a?.hand === 'right' ? a.hand : d.hand,
  }
}

/** A repeatable look for a bot, so the same rival always looks the same. */
export function appearanceFor(seed: string): Appearance {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  const pick = <T,>(list: T[]) => {
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    return list[(h >>> 0) % list.length]
  }
  const gender = pick(GENDERS).id
  const styles = HAIR_STYLES.filter((s) => s.id !== 'bald')
  return {
    gender,
    skin: pick(SKIN_TONES).id,
    hair: pick(styles).id,
    hairColor: pick(HAIR_COLORS.slice(0, 10)).id,
    eyes: pick(EYE_COLORS).id,
    hand: pick(WAND_HANDS).id,
  }
}

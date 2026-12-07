import type { TeamDef } from './types'

export const TEAMS: TeamDef[] = [
  {
    id: 'vesperlyn',
    name: 'Vesperlyn',
    epithet: 'House of the Ember Wyvern',
    colors: { primary: '#8c1c24', secondary: '#d4b15a', cloth: '#5a1016' },
    crest: 'wyvern',
    dorm: 'Ember Cloister',
    spawn: { x: -32, z: 0 },
    lore: 'West-wing wardens who keep the hearth-runes lit through the long dusk.',
  },
  {
    id: 'caelith',
    name: 'Caelith',
    epithet: 'House of the Tide Heron',
    colors: { primary: '#1c4a7a', secondary: '#c9d6e8', cloth: '#0e2a48' },
    crest: 'heron',
    dorm: 'Tide Gallery',
    spawn: { x: 32, z: 0 },
    lore: 'East-wing scholars of still water, frost-script, and patient counters.',
  },
  {
    id: 'briarholt',
    name: 'Briarholt',
    epithet: 'House of the Copper Stag',
    colors: { primary: '#2f5a32', secondary: '#b87333', cloth: '#1a331c' },
    crest: 'stag',
    dorm: 'Root Hall',
    spawn: { x: 0, z: 32 },
    lore: 'South-wing keepers of living stone, roots, and stubborn wards.',
  },
  {
    id: 'noxara',
    name: 'Noxara',
    epithet: 'House of the Pearl Moth',
    colors: { primary: '#4b2a78', secondary: '#e8d9f0', cloth: '#26143f' },
    crest: 'moth',
    dorm: 'Spire Loft',
    spawn: { x: 0, z: -32 },
    lore: 'North-spire dreamers who stitch lightning into silk and starlight.',
  },
]

export const TEAM_BY_ID = Object.fromEntries(TEAMS.map((t) => [t.id, t])) as Record<string, TeamDef>

/** House colours for a side, including generated solo and duo ids. */
export function teamLook(id: string): TeamDef {
  if (TEAM_BY_ID[id]) return TEAM_BY_ID[id]
  const n = Number(id.replace(/\D/g, '')) || 0
  return TEAMS[n % TEAMS.length]
}

import type { GameModeDef, ServerDef } from './types'

export const GAME_MODES: GameModeDef[] = [
  {
    id: 'solos',
    name: '1v1',
    tag: 'Up to 16 students',
    description: 'Everyone for themselves. The courtyard holds sixteen. A short lobby starts once nine are in and the eighth has waited ten seconds.',
    locked: false,
  },
  {
    id: 'duos',
    name: '2v2',
    tag: 'Up to 8 teams',
    description: 'Pairs. Eight students make four teams, and a full lobby is eight teams. Same start: sixteen in, or nine after the eighth has waited ten seconds.',
    locked: false,
  },
  {
    id: 'squads',
    name: '4v4',
    tag: 'Up to 4 teams',
    description: 'Fours. Eight students make two teams, and a full lobby is four. Same start rule as the other modes.',
    locked: false,
  },
]

export const DUEL_YARD: ServerDef = {
  id: 'duel-yard',
  name: 'Bellhollow',
  region: 'Local Veil',
  ping: 3,
  listedPlayers: 0,
  maxPlayers: 2,
  mode: 'Duel Circle',
  flavor: 'The hillside village. One rival, on the cobbles by the canal.',
}

export const SERVERS: ServerDef[] = [
  {
    id: 'practice',
    name: 'Bellhollow',
    region: 'Local Veil',
    ping: 4,
    listedPlayers: 0,
    maxPlayers: 16,
    mode: 'Wardfall',
    flavor: 'The hillside village. Four squads, one cloister, and a veil that closes.',
  },
  {
    id: 'atrium-1',
    name: 'Aetherhold Atrium',
    region: 'Westreach',
    ping: 18,
    listedPlayers: 3,
    maxPlayers: 16,
    mode: 'Wardfall',
    flavor: 'Warm lamps, busy footsteps, a kind room for a first fall.',
  },
  {
    id: 'spire-eu',
    name: 'Spire Loft Ring',
    region: 'Eastrune',
    ping: 42,
    listedPlayers: 11,
    maxPlayers: 16,
    mode: 'Wardfall',
    flavor: 'High wind, moth-banners snapping. Expect aggressive Noxara.',
  },
  {
    id: 'veil-na',
    name: 'Veilstorm Annex',
    region: 'Southmere',
    ping: 67,
    listedPlayers: 14,
    maxPlayers: 16,
    mode: 'Wardfall',
    flavor: 'The Aegis is already shivering. A late join is a brave join.',
  },
  {
    id: 'root-oc',
    name: 'Root Hall Hearth',
    region: 'Copper Coast',
    ping: 91,
    listedPlayers: 7,
    maxPlayers: 16,
    mode: 'Wardfall',
    flavor: 'Damp stone and stag-lanterns. Briarholt hosts tonight.',
  },
]

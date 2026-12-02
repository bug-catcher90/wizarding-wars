import type { GameModeDef, ServerDef } from './types'

export const GAME_MODES: GameModeDef[] = [
  {
    id: 'wardfall',
    name: 'Wardfall',
    tag: '16 students · shrinking Aegis',
    description:
      'Four wings of four. Loot the conservatory, brew, lay snares, and outlast the collapsing veil. Last house with a living student claims the courtyard.',
    locked: false,
  },
  {
    id: 'duel-circle',
    name: 'Duel Circle',
    tag: 'Coming later',
    description: 'Formal one-on-one under the Rune Circle. Not in this demonstration.',
    locked: true,
  },
  {
    id: 'skirmish',
    name: 'Conservatory Skirmish',
    tag: 'Coming later',
    description: 'Team deathmatch among the cloisters. Not in this demonstration.',
    locked: true,
  },
]

export const SERVERS: ServerDef[] = [
  {
    id: 'practice',
    name: 'Candletrial Yard',
    region: 'Local Veil',
    ping: 4,
    listedPlayers: 0,
    maxPlayers: 16,
    mode: 'Wardfall',
    flavor: 'Empty practice ring. Bots fill the wings the moment you join.',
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

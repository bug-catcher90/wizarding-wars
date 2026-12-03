import { create } from 'zustand'
import { ARCHETYPES, ARCHETYPE_TEAM_BIAS } from '../data/archetypes'
import { SERVERS } from '../data/servers'
import { TEAMS } from '../data/teams'
import type { Phase } from '../data/types'

export type MatchResult = {
  won: boolean
  title: string
  detail: string
  kills: number
  placed: number
  teamId: string
  aliveCount: number
}

type Store = {
  phase: Phase
  playerName: string
  selectedGame: string
  selectedServer: string
  selectedArchetype: string
  assignedTeam: string
  sortingDone: boolean
  matchResult: MatchResult | null
  helpOpen: boolean
  setPhase: (phase: Phase) => void
  setName: (name: string) => void
  selectGame: (id: string) => void
  selectServer: (id: string) => void
  selectArchetype: (id: string) => void
  beginSorting: () => void
  finishSorting: () => void
  startMatch: () => void
  endMatch: (result: MatchResult) => void
  playAgain: () => void
  toggleHelp: (open?: boolean) => void
}

export const useGame = create<Store>((set, get) => ({
  phase: 'title',
  playerName: 'Adept',
  selectedGame: 'wardfall',
  selectedServer: 'practice',
  selectedArchetype: ARCHETYPES[0].id,
  assignedTeam: 'vesperlyn',
  sortingDone: false,
  matchResult: null,
  helpOpen: true,
  setPhase: (phase) => set({ phase }),
  setName: (playerName) => set({ playerName: playerName.slice(0, 18) }),
  selectGame: (id) => set({ selectedGame: id }),
  selectServer: (id) => set({ selectedServer: id }),
  selectArchetype: (id) => set({ selectedArchetype: id }),
  beginSorting: () => {
    const arch = get().selectedArchetype
    const bias = ARCHETYPE_TEAM_BIAS[arch] ?? TEAMS[0].id
    set({ phase: 'teamSorting', assignedTeam: bias, sortingDone: false })
  },
  finishSorting: () => set({ sortingDone: true }),
  startMatch: () =>
    set({ phase: 'match', matchResult: null, helpOpen: get().selectedGame !== 'duel-circle' }),
  endMatch: (matchResult) => set({ phase: 'results', matchResult }),
  playAgain: () =>
    set({
      phase: 'title',
      sortingDone: false,
      matchResult: null,
      helpOpen: true,
    }),
  toggleHelp: (open) => set({ helpOpen: open ?? !get().helpOpen }),
}))

export function selectedServerDef() {
  const id = useGame.getState().selectedServer
  return SERVERS.find((s) => s.id === id) ?? SERVERS[0]
}

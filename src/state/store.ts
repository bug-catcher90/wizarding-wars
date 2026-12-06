import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { cleanAppearance, DEFAULT_APPEARANCE, type Appearance } from '../data/appearance'
import { ARCHETYPES, ARCHETYPE_BY_ID, ARCHETYPE_TEAM_BIAS } from '../data/archetypes'
import { SERVERS } from '../data/servers'
import { cleanSettings, DEFAULT_SETTINGS, type Settings } from '../data/settings'
import { canUnlock, matchXp, MAX_LEVEL, TALENT_BY_ID, talentPointsOf, xpToNext } from '../data/talents'
import { TEAMS } from '../data/teams'
import type { Phase } from '../data/types'
import { defaultLoadout, type WardrobeLoadout, type WardrobeSlot } from '../data/wardrobe'
import { setMasterVolume } from '../game/audio'

export type MatchResult = {
  won: boolean
  title: string
  detail: string
  kills: number
  placed: number
  teamId: string
  aliveCount: number
  xpGained?: number
}

type Store = {
  phase: Phase
  playerName: string
  level: number
  xp: number
  appearance: Appearance
  gold: number
  talents: Record<string, boolean>
  settings: Settings
  selectedGame: string
  selectedServer: string
  selectedArchetype: string
  assignedTeam: string
  sortingDone: boolean
  matchResult: MatchResult | null
  helpOpen: boolean
  wardrobe: WardrobeLoadout
  setPhase: (phase: Phase) => void
  setName: (name: string) => void
  setAppearance: (patch: Partial<Appearance>) => void
  setSettings: (patch: Partial<Settings>) => void
  unlockTalent: (id: string) => boolean
  respecTalents: () => void
  setLevel: (level: number) => void
  selectGame: (id: string) => void
  selectServer: (id: string) => void
  selectArchetype: (id: string) => void
  beginSorting: () => void
  finishSorting: () => void
  startMatch: () => void
  endMatch: (result: MatchResult) => void
  playAgain: () => void
  toggleHelp: (open?: boolean) => void
  openLookingGlass: () => void
  setWardrobeSlot: (slot: WardrobeSlot, id: string | null) => void
  setWardrobe: (loadout: WardrobeLoadout) => void
  resetWardrobe: (hat?: boolean) => void
}

function addXp(level: number, xp: number, amount: number) {
  let nextLevel = level
  let nextXp = xp + amount
  let need = xpToNext(nextLevel)
  while (nextXp >= need && nextLevel < MAX_LEVEL) {
    nextXp -= need
    nextLevel += 1
    need = xpToNext(nextLevel)
  }
  if (nextLevel >= MAX_LEVEL) {
    nextLevel = MAX_LEVEL
    nextXp = Math.min(nextXp, xpToNext(MAX_LEVEL))
  }
  return { level: nextLevel, xp: nextXp }
}

export const useGame = create<Store>()(
  persist(
    (set, get) => ({
      phase: 'title',
      playerName: '',
      level: 1,
      xp: 0,
      appearance: DEFAULT_APPEARANCE,
      gold: 250,
      talents: {},
      settings: DEFAULT_SETTINGS,
      selectedGame: 'wardfall',
      selectedServer: 'practice',
      selectedArchetype: ARCHETYPES[0].id,
      assignedTeam: 'vesperlyn',
      sortingDone: false,
      matchResult: null,
      helpOpen: true,
      wardrobe: defaultLoadout(false),
      setPhase: (phase) => set({ phase }),
      setName: (playerName) => set({ playerName: playerName.slice(0, 18) }),
      setAppearance: (patch) => set({ appearance: cleanAppearance({ ...get().appearance, ...patch }) }),
      setSettings: (patch) => {
        const settings = cleanSettings({ ...get().settings, ...patch })
        setMasterVolume(settings.volume)
        set({ settings })
      },
      unlockTalent: (id) => {
        const talent = TALENT_BY_ID[id]
        if (!talent) return false
        const { level, talents } = get()
        const points = talentPointsOf(level, talents)
        if (!canUnlock(talent, level, talents, points)) return false
        set({ talents: { ...talents, [id]: true } })
        return true
      },
      respecTalents: () => set({ talents: {} }),
      setLevel: (raw) => {
        const level = Math.min(MAX_LEVEL, Math.max(1, Math.round(raw)))
        const spent = Object.keys(get().talents).filter((id) => get().talents[id] && TALENT_BY_ID[id]).length
        set({ level, xp: 0, talents: spent > level ? {} : get().talents })
      },
      selectGame: (id) => set({ selectedGame: id }),
      selectServer: (id) => set({ selectedServer: id }),
      selectArchetype: (id) => set({ selectedArchetype: id }),
      beginSorting: () => {
        const arch = get().selectedArchetype
        const bias = ARCHETYPE_TEAM_BIAS[arch] ?? TEAMS[0].id
        set({ phase: 'teamSorting', assignedTeam: bias, sortingDone: false })
      },
      finishSorting: () => set({ sortingDone: true }),
      startMatch: () => {
        const game = get().selectedGame
        set({
          phase: 'match',
          selectedServer: game === 'duel-circle' ? 'duel-yard' : 'practice',
          matchResult: null,
          helpOpen: game !== 'duel-circle',
        })
      },
      endMatch: (matchResult) => {
        const gained = matchXp(matchResult.won, matchResult.kills)
        const next = addXp(get().level, get().xp, gained)
        set({ phase: 'results', matchResult: { ...matchResult, xpGained: gained }, ...next })
      },
      playAgain: () =>
        set({
          phase: 'menu',
          sortingDone: false,
          matchResult: null,
          helpOpen: true,
        }),
      toggleHelp: (open) => set({ helpOpen: open ?? !get().helpOpen }),
      openLookingGlass: () => set({ phase: 'gear' }),
      setWardrobeSlot: (slot, id) => set({ wardrobe: { ...get().wardrobe, [slot]: id } }),
      setWardrobe: (loadout) => set({ wardrobe: loadout }),
      resetWardrobe: (hat) => {
        const useHat = hat ?? ARCHETYPE_BY_ID[get().selectedArchetype]?.hat ?? false
        set({ wardrobe: defaultLoadout(useHat) })
      },
    }),
    {
      name: 'ww-profile',
      partialize: (s) => ({
        playerName: s.playerName,
        level: s.level,
        xp: s.xp,
        appearance: s.appearance,
        gold: s.gold,
        talents: s.talents,
        settings: s.settings,
        wardrobe: s.wardrobe,
        selectedGame: s.selectedGame,
        selectedServer: s.selectedServer,
        selectedArchetype: s.selectedArchetype,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<Store>
        return {
          ...current,
          ...p,
          appearance: cleanAppearance(p.appearance),
          gold: typeof p.gold === 'number' ? Math.max(0, Math.round(p.gold)) : current.gold,
          settings: cleanSettings(p.settings),
          talents: p.talents && typeof p.talents === 'object' ? p.talents : {},
          wardrobe: p.wardrobe ?? current.wardrobe,
          playerName: p.playerName === 'Adept' ? '' : (p.playerName ?? current.playerName),
        }
      },
      onRehydrateStorage: () => (state) => {
        if (state) setMasterVolume(state.settings.volume)
      },
    },
  ),
)

export function selectedServerDef() {
  const id = useGame.getState().selectedServer
  return SERVERS.find((s) => s.id === id) ?? SERVERS[0]
}

export function talentPoints() {
  const { level, talents } = useGame.getState()
  return talentPointsOf(level, talents)
}

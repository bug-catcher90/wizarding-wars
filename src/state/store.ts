import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { cleanAppearance, DEFAULT_APPEARANCE, type Appearance } from '../data/appearance'
import { setMasterVolume, sfx } from '../game/audio'
import { ARCHETYPES, ARCHETYPE_TEAM_BIAS } from '../data/archetypes'
import { MAX_LEVEL } from '../data/balance'
import { BRANCH_TALENTS, type TalentBranch } from '../data/branches'
import { GEAR_BY_ID, STARTER_IDS, type GearSlotId } from '../data/gearCatalog'
import { DEFAULT_SPELLS, readSpellLoadout } from '../data/spellKit'
import { SERVERS } from '../data/servers'
import { cleanSettings, DEFAULT_SETTINGS, type Settings } from '../data/settings'
import { TEAMS } from '../data/teams'
import type { Phase } from '../data/types'
import { GEAR_SLOTS, inspectLoadout, type WardrobeLoadout, type WardrobeSlot } from '../data/wardrobe'
import { talentPointsOf } from '../data/talents'
import { stepQueue } from '../rules/queue'
import { devPurchaseAdapter } from '../authority/purchase'
import {
  clearTalents,
  assignSpells,
  equipOwned,
  equippedItems,
  freshAccount,
  grantPurchasedBox,
  openBox,
  resolveStats,
  selectTalent,
  settleMatch,
  sumGear,
  type Account,
  type BoxReceipt,
  type MatchReport,
  type SpellLoadout,
  type TalentPicks,
} from '../rules/progression'

export type MatchResult = {
  won: boolean
  title: string
  detail: string
  kills: number
  placed: number
  teamId: string
  aliveCount: number
  xpGained?: number
  assists?: number
  revives?: number
  goldGained?: number
  boxesGained?: number
  unlockedGearTier?: number | null
  unlockedTalent?: string | null
  cosmetic?: string | null
  grantId?: string
  participated?: boolean
}

type Store = {
  phase: Phase
  /** Where Gear and Talents return when opened from the lobby. */
  hub: Phase
  playerName: string
  level: number
  xp: number
  appearance: Appearance
  gold: number
  boxes: number
  owned: string[]
  equipped: Record<GearSlotId, string | null>
  spells: SpellLoadout
  loadoutNotice: string
  talentPicks: TalentPicks
  matchesPlayed: number
  cosmetics: string[]
  grants: Account['grants']
  boxOpens: Account['boxOpens']
  purchases: Account['purchases']
  /** Branch picks mirrored for the level badge. */
  talents: Record<string, boolean>
  settings: Settings
  selectedGame: string
  /** Students already in the practice lobby. Not saved. */
  queueArrived: number
  /** When the player signed up. Not saved, so leaving the lobby does not reset it. */
  queueStartedAt: number | null
  /** When the latest student walked in. Not saved. */
  lastArrivalAt: number | null
  /** When the eighth student arrived. Not saved. */
  eighthAt: number | null
  /** When the 10 second launch countdown reaches zero. Not saved. */
  countdownEndsAt: number | null
  /** How many students the next match should spawn. */
  matchPlayers: number
  selectedServer: string
  selectedArchetype: string
  assignedTeam: string
  sortingDone: boolean
  ready: boolean
  matchResult: MatchResult | null
  helpOpen: boolean
  wardrobe: WardrobeLoadout
  setPhase: (phase: Phase) => void
  setName: (name: string) => void
  setAppearance: (patch: Partial<Appearance>) => void
  setSettings: (patch: Partial<Settings>) => void
  unlockTalent: (id: string) => boolean
  refundTalent: (branch: TalentBranch) => void
  respecTalents: () => void
  setLevel: (level: number) => void
  selectGame: (id: string) => void
  beginQueue: () => void
  cancelQueue: () => void
  selectServer: (id: string) => void
  selectArchetype: (id: string) => void
  beginSorting: () => void
  finishSorting: () => void
  setReady: (ready: boolean) => void
  startMatch: () => void
  startSandbox: () => void
  endMatch: (result: MatchResult) => void
  playAgain: () => void
  toggleHelp: (open?: boolean) => void
  openLookingGlass: () => void
  setWardrobeSlot: (slot: WardrobeSlot, id: string | null) => void
  setWardrobe: (loadout: WardrobeLoadout) => void
  resetWardrobe: (hat?: boolean) => void
  equipGear: (slot: GearSlotId, id: string | null) => string | null
  setCarriedWand: (index: 0 | 1, id: string | null) => string | null
  setSpellLoadout: (spells: SpellLoadout) => string | null
  openMysteryBox: (openId: string) => { ok: boolean; reason?: string; receipt?: BoxReceipt }
  buyBox: (purchaseId: string) => Promise<{ ok: boolean; reason?: string }>
}

function starterAccount() {
  const account = freshAccount(STARTER_IDS, DEFAULT_SPELLS)
  const tier1 = Object.values(GEAR_BY_ID).filter((g) => g.tier === 1).map((g) => g.id)
  return { ...account, owned: [...new Set([...account.owned, ...tier1])] }
}

function picksRecord(picks: TalentPicks): Record<string, boolean> {
  const out: Record<string, boolean> = {}
  for (const id of Object.values(picks)) if (id) out[id] = true
  return out
}

function visuals(equipped: Record<GearSlotId, string | null>, wardrobe: WardrobeLoadout): WardrobeLoadout {
  const next = { ...wardrobe }
  for (const slot of GEAR_SLOTS) {
    const id = equipped[slot]
    const item = id ? GEAR_BY_ID[id] : undefined
    next[slot] = item?.visual ?? null
  }
  return next
}

export function accountOf(s: {
  level: number
  xp: number
  gold: number
  boxes: number
  owned: string[]
  equipped: Record<GearSlotId, string | null>
  spells: SpellLoadout
  talentPicks: TalentPicks
  matchesPlayed: number
  cosmetics: string[]
  grants: Account['grants']
  boxOpens: Account['boxOpens']
  purchases: Account['purchases']
}): Account {
  return {
    level: s.level,
    xp: s.xp,
    gold: s.gold,
    boxes: s.boxes,
    owned: s.owned,
    equipped: s.equipped,
    spells: s.spells,
    talents: s.talentPicks,
    matchesPlayed: s.matchesPlayed,
    cosmetics: s.cosmetics,
    grants: s.grants,
    boxOpens: s.boxOpens,
    purchases: s.purchases,
  }
}

function fromAccount(account: Account, wardrobe: WardrobeLoadout) {
  return {
    level: account.level,
    xp: account.xp,
    gold: account.gold,
    boxes: account.boxes,
    owned: account.owned,
    equipped: account.equipped,
    spells: account.spells,
    talentPicks: account.talents,
    matchesPlayed: account.matchesPlayed,
    cosmetics: account.cosmetics,
    grants: account.grants,
    boxOpens: account.boxOpens,
    purchases: account.purchases,
    talents: picksRecord(account.talents),
    wardrobe: visuals(account.equipped, wardrobe),
  }
}

const INITIAL = starterAccount()

export const useGame = create<Store>()(
  persist(
    (set, get) => ({
      phase: 'title',
      hub: 'menu',
      playerName: '',
      level: INITIAL.level,
      xp: INITIAL.xp,
      appearance: DEFAULT_APPEARANCE,
      gold: INITIAL.gold,
      boxes: INITIAL.boxes,
      owned: INITIAL.owned,
      equipped: INITIAL.equipped,
      spells: INITIAL.spells,
      loadoutNotice: '',
      talentPicks: INITIAL.talents,
      matchesPlayed: INITIAL.matchesPlayed,
      cosmetics: INITIAL.cosmetics,
      grants: {},
      boxOpens: {},
      purchases: {},
      talents: {},
      settings: DEFAULT_SETTINGS,
      selectedGame: 'squads',
      queueArrived: 1,
      queueStartedAt: null,
      lastArrivalAt: null,
      eighthAt: null,
      countdownEndsAt: null,
      matchPlayers: 16,
      selectedServer: 'practice',
      selectedArchetype: ARCHETYPES[0].id,
      assignedTeam: 'vesperlyn',
      sortingDone: false,
      ready: false,
      matchResult: null,
      helpOpen: true,
      wardrobe: visuals(INITIAL.equipped, { ...inspectLoadout(), hair: 'short-crop' }),
      setPhase: (phase) =>
        set({
          phase,
          hub: phase === 'lobby' ? 'lobby' : phase === 'menu' || phase === 'gameSelect' || phase === 'title' ? 'menu' : get().hub,
        }),
      setName: (playerName) => set({ playerName: playerName.slice(0, 18) }),
      setAppearance: (patch) => set({ appearance: cleanAppearance({ ...get().appearance, ...patch }) }),
      setSettings: (patch) => {
        const settings = cleanSettings({ ...get().settings, ...patch })
        setMasterVolume(settings.volume)
        set({ settings })
      },
      unlockTalent: (id) => {
        const talent = BRANCH_TALENTS.find((t) => t.id === id)
        if (!talent) return false
        const next = selectTalent(accountOf(get()), id, talent.branch)
        if (!next.ok) return false
        set(fromAccount(next.account, get().wardrobe))
        return true
      },
      refundTalent: (branch) => {
        const next = selectTalent(accountOf(get()), null, branch)
        if (next.ok) set(fromAccount(next.account, get().wardrobe))
      },
      respecTalents: () => set(fromAccount(clearTalents(accountOf(get())), get().wardrobe)),
      setLevel: (raw) => {
        const level = Math.min(MAX_LEVEL, Math.max(1, Math.round(raw)))
        const account = stripLevel(accountOf(get()), level)
        set(fromAccount(account, get().wardrobe))
      },
      selectGame: (id) => set({ selectedGame: id }),
      beginQueue: () => {
        const cur = get()
        if (cur.queueStartedAt != null) {
          set({ phase: 'lobby', hub: 'lobby' })
          return
        }
        const now = Date.now()
        set({
          phase: 'lobby',
          hub: 'lobby',
          queueStartedAt: now,
          lastArrivalAt: now,
          eighthAt: null,
          queueArrived: 1,
          countdownEndsAt: null,
        })
      },
      cancelQueue: () =>
        set({
          phase: 'gameSelect',
          hub: 'menu',
          queueStartedAt: null,
          lastArrivalAt: null,
          eighthAt: null,
          countdownEndsAt: null,
          queueArrived: 1,
        }),
      selectServer: (id) => set({ selectedServer: id }),
      selectArchetype: (id) => set({ selectedArchetype: id }),
      beginSorting: () => {
        const arch = get().selectedArchetype
        const bias = ARCHETYPE_TEAM_BIAS[arch] ?? TEAMS[0].id
        set({ phase: 'teamSorting', assignedTeam: bias, sortingDone: false })
      },
      finishSorting: () => set({ sortingDone: true }),
      setReady: (ready) => set({ ready }),
      startMatch: () => {
        const cur = get()
        const game = cur.selectedGame === 'solos' || cur.selectedGame === 'duos' || cur.selectedGame === 'squads' ? cur.selectedGame : 'squads'
        const players = cur.queueStartedAt != null ? Math.max(1, cur.queueArrived) : 16
        set({
          phase: 'match',
          selectedGame: game,
          selectedServer: 'practice',
          matchPlayers: players,
          queueStartedAt: null,
          lastArrivalAt: null,
          eighthAt: null,
          countdownEndsAt: null,
          matchResult: null,
          helpOpen: true,
          ready: false,
        })
      },
      startSandbox: () =>
        set({
          phase: 'match',
          hub: 'menu',
          selectedGame: 'sandbox',
          selectedServer: 'practice',
          matchPlayers: 2,
          queueStartedAt: null,
          lastArrivalAt: null,
          eighthAt: null,
          countdownEndsAt: null,
          matchResult: null,
          helpOpen: true,
          ready: false,
        }),
      endMatch: (matchResult) => {
        const grantId = matchResult.grantId || `match-${matchResult.teamId}-${matchResult.kills}-${matchResult.placed}`
        const report: MatchReport = {
          grantId,
          placement: (Math.min(4, Math.max(1, matchResult.placed)) || 4) as 1 | 2 | 3 | 4,
          eliminations: matchResult.kills,
          assists: matchResult.assists ?? 0,
          revives: matchResult.revives ?? 0,
          participated:
            matchResult.participated ??
            (matchResult.kills > 0 || (matchResult.assists ?? 0) > 0 || (matchResult.revives ?? 0) > 0 || matchResult.won),
        }
        const settled = settleMatch(accountOf(get()), report)
        set({
          phase: 'results',
          matchResult: {
            ...matchResult,
            grantId,
            xpGained: settled.receipt.xp,
            goldGained: settled.receipt.gold,
            boxesGained: settled.receipt.boxes,
            unlockedGearTier: settled.receipt.unlockedGearTier,
            unlockedTalent: settled.receipt.unlockedTalent,
            cosmetic: settled.receipt.cosmetic,
          },
          ...fromAccount(settled.account, get().wardrobe),
        })
      },
      playAgain: () => {
        set({
          sortingDone: false,
          matchResult: null,
          helpOpen: true,
          ready: false,
          queueStartedAt: null,
          lastArrivalAt: null,
          eighthAt: null,
          countdownEndsAt: null,
          queueArrived: 1,
        })
        get().beginQueue()
      },
      toggleHelp: (open) => set({ helpOpen: open ?? !get().helpOpen }),
      openLookingGlass: () => set({ phase: 'gear' }),
      setWardrobeSlot: (slot, id) => set({ wardrobe: { ...get().wardrobe, [slot]: id } }),
      setWardrobe: (loadout) => set({ wardrobe: loadout }),
      resetWardrobe: () => {
        let account = accountOf(get())
        for (const id of STARTER_IDS) {
          const item = GEAR_BY_ID[id]
          if (!item || !account.owned.includes(id) || account.level < item.level) continue
          const next = equipOwned(account, id, item.slot)
          if (next.ok) account = next.account
        }
        set(fromAccount(account, get().wardrobe))
      },
      equipGear: (slot, id) => {
        const current = accountOf(get())
        if (slot === 'wand') return get().setCarriedWand(0, id)
        const next = equipOwned(current, id, slot)
        if (!next.ok) return next.reason ?? 'Cannot equip.'
        set(fromAccount(next.account, get().wardrobe))
        return null
      },
      setCarriedWand: (index, gearId) => {
        const account = accountOf(get())
        const wands: SpellLoadout['wands'] = [account.spells.wands[0], account.spells.wands[1]]
        if (gearId == null) {
          wands[index] = null
          if (index === 0) {
            wands[0] = wands[1]
            wands[1] = null
          }
        } else {
          const other = index === 0 ? 1 : 0
          if (wands[other]?.gearId === gearId) return 'That wand is already carried.'
          const prev = wands[index]
          const slots = prev?.slots ?? wands[0]?.slots ?? ['ember', 'rime', 'skybind', 'rift-step']
          wands[index] = {
            instanceId: prev?.gearId === gearId ? prev.instanceId : `carry-${gearId}-${index}`,
            gearId,
            slots: [slots[0], slots[1], slots[2], slots[3]],
          }
        }
        const next = assignSpells(account, { wands })
        if (!next.ok) return next.reason ?? 'Cannot carry that wand.'
        set(fromAccount(next.account, get().wardrobe))
        return null
      },
      setSpellLoadout: (spells) => {
        const next = assignSpells(accountOf(get()), spells)
        if (!next.ok) return next.reason ?? 'That spell does not fit.'
        set({ spells: next.account.spells, loadoutNotice: '' })
        return null
      },
      openMysteryBox: (openId) => {
        const next = openBox(accountOf(get()), openId, Math.random, Object.values(GEAR_BY_ID))
        if (!next.ok || !next.receipt) return { ok: false, reason: next.reason }
        set(fromAccount(next.account, get().wardrobe))
        return { ok: true, receipt: next.receipt }
      },
      buyBox: async (purchaseId) => {
        const confirmed = await devPurchaseAdapter.confirm('mystery-box', purchaseId)
        if (!confirmed.confirmed) return { ok: false, reason: confirmed.reason }
        const next = grantPurchasedBox(accountOf(get()), confirmed.grantId)
        if (!next.ok) return { ok: false, reason: next.reason }
        set(fromAccount(next.account, get().wardrobe))
        return { ok: true }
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
        boxes: s.boxes,
        owned: s.owned,
        equipped: s.equipped,
        spells: s.spells,
        talentPicks: s.talentPicks,
        matchesPlayed: s.matchesPlayed,
        cosmetics: s.cosmetics,
        grants: s.grants,
        boxOpens: s.boxOpens,
        purchases: s.purchases,
        settings: s.settings,
        wardrobe: s.wardrobe,
        selectedGame: s.selectedGame,
        selectedServer: s.selectedServer,
        selectedArchetype: s.selectedArchetype,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<Store>
        const base = starterAccount()
        const owned = Array.isArray(p.owned) && p.owned.length ? p.owned.filter((id) => GEAR_BY_ID[id]) : [...base.owned]
        for (const item of Object.values(GEAR_BY_ID)) {
          if (item.tier === 1 && !owned.includes(item.id)) owned.push(item.id)
        }
        const equipped = { ...base.equipped, ...(p.equipped ?? {}) }
        for (const slot of Object.keys(equipped) as GearSlotId[]) {
          const id = equipped[slot]
          const item = id ? GEAR_BY_ID[id] : undefined
          if (!item || item.slot !== slot || !owned.includes(item.id)) equipped[slot] = base.equipped[slot]
        }
        const level = Math.min(MAX_LEVEL, Math.max(1, Math.round(p.level ?? 1)))
        const talentPicks = sanitizePicks(p.talentPicks, level)
        const ownedWands = owned.filter((id) => GEAR_BY_ID[id]?.slot === 'wand')
        const savedSpells = readSpellLoadout(p.spells, { equippedWand: equipped.wand, ownedWands })
        return {
          ...current,
          ...p,
          level,
          xp: typeof p.xp === 'number' ? Math.max(0, p.xp) : 0,
          appearance: cleanAppearance(p.appearance),
          gold: typeof p.gold === 'number' ? Math.max(0, Math.round(p.gold)) : current.gold,
          boxes: typeof p.boxes === 'number' ? Math.max(0, Math.round(p.boxes)) : 0,
          owned,
          equipped,
          spells: savedSpells.loadout,
          loadoutNotice: savedSpells.notice,
          talentPicks,
          talents: picksRecord(talentPicks),
          matchesPlayed: typeof p.matchesPlayed === 'number' ? p.matchesPlayed : 0,
          cosmetics: Array.isArray(p.cosmetics) ? p.cosmetics : [],
          grants: p.grants && typeof p.grants === 'object' ? p.grants : {},
          boxOpens: p.boxOpens && typeof p.boxOpens === 'object' ? p.boxOpens : {},
          purchases: p.purchases && typeof p.purchases === 'object' ? p.purchases : {},
          settings: cleanSettings(p.settings),
          wardrobe: p.wardrobe ?? visuals(equipped, current.wardrobe),
          playerName: p.playerName === 'Adept' ? '' : (p.playerName ?? current.playerName),
          selectedGame: p.selectedGame === 'solos' || p.selectedGame === 'duos' || p.selectedGame === 'squads' ? p.selectedGame : 'squads',
          queueStartedAt: null,
          lastArrivalAt: null,
          eighthAt: null,
          countdownEndsAt: null,
          queueArrived: 1,
        }
      },
      onRehydrateStorage: () => (state) => {
        if (state) setMasterVolume(state.settings.volume)
      },
    },
  ),
)

function sanitizePicks(picks: TalentPicks | undefined, level: number): TalentPicks {
  const out: TalentPicks = { combat: null, survival: null, teamwork: null }
  if (!picks) return out
  for (const branch of ['combat', 'survival', 'teamwork'] as TalentBranch[]) {
    const id = picks[branch]
    const talent = BRANCH_TALENTS.find((t) => t.id === id && t.branch === branch)
    if (talent && level >= talent.level) out[branch] = talent.id
  }
  return out
}

function stripLevel(account: Account, level: number): Account {
  const next = { ...account, level, xp: 0, talents: { ...account.talents } }
  for (const branch of ['combat', 'survival', 'teamwork'] as TalentBranch[]) {
    const id = next.talents[branch]
    const talent = id ? BRANCH_TALENTS.find((t) => t.id === id) : undefined
    if (talent && level < talent.level) next.talents[branch] = null
  }
  for (const slot of Object.keys(next.equipped) as GearSlotId[]) {
    const id = next.equipped[slot]
    const item = id ? GEAR_BY_ID[id] : undefined
    if (item && level < item.level) next.equipped[slot] = null
  }
  return next
}

export function selectedServerDef() {
  const id = useGame.getState().selectedServer
  return SERVERS.find((s) => s.id === id) ?? SERVERS[0]
}

export function talentPoints() {
  const { level, talents } = useGame.getState()
  return talentPointsOf(level, talents)
}

export function playerStats() {
  return resolveStats(sumGear(equippedItems(accountOf(useGame.getState()))))
}

const QUEUE_PHASES = new Set(['lobby', 'appearance', 'gear', 'lookingGlass', 'spells', 'skills', 'settings'])

/** Keeps the practice lobby moving while the player is on Gear, Appearance, Talents or Spells. */
export function tickQueue(now = Date.now()) {
  const cur = useGame.getState()
  if (cur.queueStartedAt == null) return
  if (cur.hub !== 'lobby' || !QUEUE_PHASES.has(cur.phase)) return
  const next = stepQueue(
    {
      arrived: cur.queueArrived,
      lastArrivalAt: cur.lastArrivalAt ?? cur.queueStartedAt,
      eighthAt: cur.eighthAt,
      countdownEndsAt: cur.countdownEndsAt,
    },
    now,
  )
  if (next.launch) {
    useGame.setState({ queueArrived: next.arrived, lastArrivalAt: next.lastArrivalAt, eighthAt: next.eighthAt })
    sfx.confirm()
    useGame.getState().startMatch()
    return
  }
  if (
    next.arrived !== cur.queueArrived ||
    next.countdownEndsAt !== cur.countdownEndsAt ||
    next.eighthAt !== cur.eighthAt ||
    next.lastArrivalAt !== cur.lastArrivalAt
  ) {
    useGame.setState({
      queueArrived: next.arrived,
      lastArrivalAt: next.lastArrivalAt,
      eighthAt: next.eighthAt,
      countdownEndsAt: next.countdownEndsAt,
    })
  }
}

if (import.meta.env.DEV) {
  ;(globalThis as { __WW__?: typeof useGame }).__WW__ = useGame
}

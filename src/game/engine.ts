import { ARCHETYPE_BY_ID, PLAYABLE_IDS } from '../data/archetypes'
import {
  CHEST_POOL,
  CRYSTAL_POOL,
  PLANT_POOL,
  bindWorld,
  blockLabel,
  headClearance,
  lastBlocker,
  moveBody,
  shotBlocked,
  standOn,
  sweepBlocked,
  terrainAt,
  worldSolids,
} from '../data/map'
import {
  BELLHOLLOW_BOUND,
  BELLHOLLOW_EXITS,
  BELLHOLLOW_FINALS,
  BELLHOLLOW_LOADOUTS,
  BELLHOLLOW_LOOT,
  BELLHOLLOW_SOLIDS,
  BELLHOLLOW_SPAWNS,
  BELLHOLLOW_STATIONS,
  DOOR_SPECS,
  groundY,
  inWater,
} from '../data/bellhollow'
import { LOOT_BY_ID, RECIPES, SCROLL_TO_SPELL } from '../data/loot'
import { SPELL_BY_ID } from '../data/spells'
import { DEFAULT_KEYBOARD, DEFAULT_PAD, keyLabel, normCode, padLabel, type KeyboardBindings, type PadBindings } from '../data/controls'
import { TEAM_BY_ID, teamLook } from '../data/teams'
import { sidePlan, type MatchKind } from '../rules/queue'
import { BALANCE } from '../data/balance'
import { GEAR_BY_ID, gearOfTier, type GearSlotId } from '../data/gearCatalog'
import { CATALOG_SPELLS, type CarriedWand } from '../data/spellKit'
import type { Account } from '../rules/progression'
import type { ElementKind, InventoryItem, SpellDef } from '../data/types'
import { sfx } from './audio'
import { counterLidOpen, nearCounterLid, resetCounterLid, tickCounterLid, toggleCounterLid } from './counterLid'
import { doorCenter, doorIsOpen, doorOnPath, doorStates, openAway, requestOpen, resetDoors, tickDoors, type DoorState } from './doors'
import { addAmmo, addReserve, catalogOf, effectMag, giveSupply, makeKit, noteElement, refreshKitStats, spellDamage, spendAmmo, takeSupply, type PlayerKit, type SupplyKey } from './playerKit'
import { advanceClock, beginCast, beginSwitch, beginWard, cancelReload, clearCombat, freshClock, releaseButton, specFor, startReload, type CastSpec, type Clock } from './combatClock'
import { feetRate, galeLaunch, integrateVelocity, jumpSpeed, targetVelocity, type Stance } from './locomotion'
import { castGesture, castRelease, gestureDuration, type CastAnim } from './castGesture'
import { patternForWand, wandStats, type WandPatternId } from '../data/wands'
import { readGamepad } from './pads'

const BOT_NAMES = [
  'Alaric', 'Briony', 'Cressida', 'Dorian', 'Elowen', 'Fenwick', 'Gisele',
  'Hadrian', 'Isolde', 'Jorah', 'Kael', 'Liora', 'Maelis', 'Nerin', 'Orin',
  'Phelix', 'Quill', 'Rowan', 'Sable', 'Tamsin', 'Ulric', 'Vesper', 'Wynn',
]

const ELEMENT_BEATS: Record<ElementKind, ElementKind> = {
  fire: 'ice',
  ice: 'air',
  air: 'force',
  force: 'lightning',
  lightning: 'fire',
  utility: 'utility',
}

export type Actor = {
  id: string
  name: string
  isPlayer: boolean
  alive: boolean
  teamId: string
  archetypeId: string
  x: number
  y: number
  z: number
  yaw: number
  hp: number
  maxHp: number
  stamina: number
  maxStamina: number
  combo: number
  comboUntil: number
  blocking: boolean
  dodgeUntil: number
  invulnUntil: number
  attackCd: number
  heavyCharge: number
  spells: string[]
  spellIndex: number
  /** Which of the four loadout wheels is in hand. */
  spellSet: number
  spellSets: string[][]
  cds: Record<string, number>
  inventory: InventoryItem[]
  accessory: string | null
  kills: number
  lastHitBy: string | null
  slowUntil: number
  rootUntil: number
  shockUntil: number
  wardUntil: number
  speedUntil: number
  speed: number
  action:
    | 'idle'
    | 'walk'
    | 'run'
    | 'cast'
    | 'combo'
    | 'dodge'
    | 'block'
    | 'duck'
    | 'jump'
    | 'climb'
    | 'land'
    | 'hitHigh'
    | 'hitLow'
    | 'hitHeavy'
    | 'dead'
  actionUntil: number
  actionStart: number
  castStyle: number
  castAnim: 'spell1' | 'spell2' | 'spell3' | 'levioso' | 'descendo'
  rollDir: 'forward' | 'back' | 'left' | 'right'
  /** Seconds of jump crouch still to play before the body leaves the ground. */
  jumpWind: number
  climbKind: 'high' | 'vault'
  pendingCast: { spell: SpellDef; releaseAt: number; fired: boolean } | null
  ducking: boolean
  airY: number
  vy: number
  ai: { kind: 'loot' | 'fight' | 'zone' | 'wander' | 'support'; tx: number; tz: number; think: number; stuck: number; sx: number; sz: number }
  kit: PlayerKit | null
}

export type Projectile = {
  id: string
  ownerId: string
  teamId: string
  spellId: string
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  life: number
  radius: number
  color: string
  element: ElementKind
  height: 'high' | 'mid' | 'low'
  heavy: boolean
  power?: number
  burn?: number
  slow?: number
  slowTime?: number
  wardMult?: number
}

export type LootNode = {
  id: string
  x: number
  z: number
  defId: string
  taken: boolean
  kind: 'plant' | 'chest' | 'crystal'
}

export type Trap = {
  id: string
  x: number
  z: number
  defId: string
  teamId: string
  ownerId: string
  life: number
}

export type FloatText = {
  id: string
  x: number
  z: number
  y: number
  text: string
  color: string
  life: number
}

export type Zone = {
  x: number
  z: number
  radius: number
  target: number
  pause: number
  shrinking: boolean
  dps: number
  phase: number
}

export type Toast = { id: string; text: string; life: number }

export type ImpactFx = {
  id: string
  x: number
  y: number
  z: number
  color: string
  life: number
}

export type EngineConfig = {
  playerName: string
  archetypeId: string
  teamId: string
  serverId: string
  mode?: 'wardfall' | 'duel' | 'solos' | 'duos' | 'squads' | 'sandbox'
  players?: number
  account?: Account
  bracketTier?: 1 | 2 | 3
}

export type HudSnap = {
  hp: number
  maxHp: number
  stamina: number
  maxStamina: number
  blocking: boolean
  spells: { id: string; name: string; cd: number; max: number; color: string }[]
  spellIndex: number
  spellSet: number
  spellSetCount: number
  magazine: number
  reserve: number
  paused: boolean
  wandName: string
  spareName: string
  inventory: InventoryItem[]
  zoneRadius: number
  zoneTarget: number
  time: number
  alive: number
  teamAlive: Record<string, number>
  prompt: string
  station: 'alchemy' | 'enchant' | null
  toasts: Toast[]
  floats: FloatText[]
  interact: string | null
  kills: number
  teamId: string
  archetypeId: string
  playerName: string
  ended: boolean
  won: boolean
  endTitle: string
  endDetail: string
  placement: number
  grantId: string
  assists: number
  revives: number
  participated: boolean
  ammo: { attack: number; control: number; movement: number }
  supplies: { heal: number; haste: number; cleanse: number; spore: number; snare: number; blast: number }
  veilCd: number
  veilOn: boolean
  obscured: boolean
  defense: number
  offense: number
  speed: number
}

function rand(a: number, b: number) {
  return a + Math.random() * (b - a)
}

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}

function dist(ax: number, az: number, bx: number, bz: number) {
  const dx = ax - bx
  const dz = az - bz
  return Math.hypot(dx, dz)
}

/** Earliest 0–1 hit of a segment against a circle, or null. */
function segmentCircle(x0: number, z0: number, x1: number, z1: number, cx: number, cz: number, radius: number) {
  const dx = x1 - x0
  const dz = z1 - z0
  const fx = x0 - cx
  const fz = z0 - cz
  const a = dx * dx + dz * dz
  const b = 2 * (fx * dx + fz * dz)
  const c = fx * fx + fz * fz - radius * radius
  if (a < 1e-8) return c <= 0 ? 0 : null
  const disc = b * b - 4 * a * c
  if (disc < 0) return null
  const t = (-b - Math.sqrt(disc)) / (2 * a)
  if (t < 0 || t > 1) return null
  return t
}

function segmentBarrier(x0: number, z0: number, x1: number, z1: number, wall: { x: number; z: number; yaw: number }) {
  const dx = x1 - x0
  const dz = z1 - z0
  const half = BALANCE.spells.prism.width / 2
  let best: number | null = null
  const steps = 8
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    const x = x0 + dx * t
    const z = z0 + dz * t
    const rx = x - wall.x
    const rz = z - wall.z
    const along = rx * Math.cos(wall.yaw) + rz * Math.sin(wall.yaw)
    const across = -rx * Math.sin(wall.yaw) + rz * Math.cos(wall.yaw)
    if (Math.abs(along) < half && Math.abs(across) < 0.45) {
      best = t
      break
    }
  }
  return best
}

function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v))
}

function stanceBody(blend: number) {
  return BALANCE.body.stand + (BALANCE.body.crouch - BALANCE.body.stand) * blend
}

function collide(x: number, z: number, r: number, feet = 0, ox?: number, oz?: number, body: number = BALANCE.body.stand) {
  const originX = ox ?? x
  const originZ = oz ?? z
  const foot = feet > 0.05 ? feet : terrainAt(originX, originZ)
  return moveBody(x, z, r, foot, body, originX, originZ)
}

/** Top of a climbable block under the feet, or the courtyard. */
function floorAt(x: number, z: number, feet: number) {
  return standOn(x, z, feet)
}

function addItem(inv: InventoryItem[], defId: string, qty = 1) {
  const found = inv.find((i) => i.defId === defId)
  if (found) found.qty += qty
  else inv.push({ id: `${defId}-${Math.random().toString(36).slice(2, 7)}`, defId, qty })
}

function takeItem(inv: InventoryItem[], defId: string, qty = 1): boolean {
  const found = inv.find((i) => i.defId === defId)
  if (!found || found.qty < qty) return false
  found.qty -= qty
  if (found.qty <= 0) {
    const i = inv.indexOf(found)
    inv.splice(i, 1)
  }
  return true
}

function countItem(inv: InventoryItem[], defId: string) {
  return inv.find((i) => i.defId === defId)?.qty ?? 0
}

function spawnOffset(teamId: string, slot: number) {
  const t = TEAM_BY_ID[teamId]
  const toward = { x: -Math.sign(t.spawn.x) * 14, z: -Math.sign(t.spawn.z) * 14 }
  const side = (slot - 1.5) * 2.4
  if (Math.abs(t.spawn.x) > Math.abs(t.spawn.z)) {
    return { x: t.spawn.x + toward.x, z: t.spawn.z + side }
  }
  return { x: t.spawn.x + side, z: t.spawn.z + toward.z }
}

function makeActor(opts: {
  id: string
  name: string
  isPlayer: boolean
  teamId: string
  archetypeId: string
  slot: number
  x?: number
  z?: number
}): Actor {
  const arch = ARCHETYPE_BY_ID[opts.archetypeId]
  const p = opts.x != null && opts.z != null ? { x: opts.x, z: opts.z } : spawnOffset(opts.teamId, opts.slot)
  const cds: Record<string, number> = {}
  for (const s of arch.spells) cds[s] = 0
  return {
    id: opts.id,
    name: opts.name,
    isPlayer: opts.isPlayer,
    alive: true,
    teamId: opts.teamId,
    archetypeId: opts.archetypeId,
    x: p.x,
    y: 0,
    z: p.z,
    yaw: Math.atan2(-p.x, -p.z) + 0.62,
    hp: arch.maxHp,
    maxHp: arch.maxHp,
    stamina: arch.maxStamina,
    maxStamina: arch.maxStamina,
    combo: 0,
    comboUntil: 0,
    blocking: false,
    dodgeUntil: 0,
    invulnUntil: 0,
    attackCd: 0,
    heavyCharge: 0,
    spells: [...arch.spells],
    spellSet: 0,
    spellSets: [[...arch.spells]],
    spellIndex: Math.max(
      0,
      arch.spells.findIndex((id) => SPELL_BY_ID[id]?.kind !== 'shield'),
    ),
    cds,
    inventory: [],
    accessory: null,
    kills: 0,
    lastHitBy: null,
    slowUntil: 0,
    rootUntil: 0,
    shockUntil: 0,
    wardUntil: 0,
    speedUntil: 0,
    speed: 0,
    action: 'idle',
    rollDir: 'forward',
    jumpWind: 0,
    climbKind: 'high',
    actionUntil: 0,
    actionStart: 0,
    castStyle: 0,
    castAnim: 'spell1',
    pendingCast: null,
    ducking: false,
    airY: 0,
    vy: 0,
    ai: { kind: 'wander', tx: p.x, tz: p.z, think: rand(0.2, 0.8), stuck: 0, sx: p.x, sz: p.z },
    kit: null,
  }
}

export class GameEngine {
  time = 0
  mode: 'wardfall' | 'duel' = 'wardfall'
  /** High cutaway view. Roofs hide so the streets stay readable. */
  overview = false
  /** Named eye-height camera from BELLHOLLOW_VIEWS. Empty during play. */
  view = ''
  /** Draw nearby colliders and name the volume that rejected the last step. */
  collisionDebug = false
  blockNote = 'clear'
  private blockHold = 0
  /** Full tactical map. Gameplay clicks wait while it is open. */
  mapOpen = false
  ping: { x: number; z: number; until: number } | null = null
  private takeoffY = 0

  placePing(x: number, z: number) {
    this.ping = { x, z, until: this.time + 12 }
  }
  private places = BELLHOLLOW_STATIONS
  private finalSite: { id: string; x: number; z: number } | null = null
  /** Practice fight. The rival stands and can be hit, but never strikes. */
  sandbox = false
  player!: Actor
  actors: Actor[] = []
  projectiles: Projectile[] = []
  loot: LootNode[] = []
  traps: Trap[] = []
  floats: FloatText[] = []
  toasts: Toast[] = []
  impacts: ImpactFx[] = []
  zone: Zone = { x: 0, z: 0, radius: 58, target: 58, pause: 18, shrinking: false, dps: 4, phase: 0 }
  cameraYaw = 0
  cameraPitch = 0.12
  /** Left stick, after the dead zone. X is strafe, Y is forward-negative. */
  moveStickX = 0
  moveStickY = 0
  lookStickX = 0
  lookStickY = 0
  sprintHeld = false
  aiming = false
  lockOn = false
  walking = false
  bindings: KeyboardBindings = { ...DEFAULT_KEYBOARD }
  padBinds: PadBindings = { ...DEFAULT_PAD }
  private wishX = 0
  private wishZ = 0
  private guarding = false
  private rmbPad = false
  private padPrev: boolean[] = []
  private padSeen = false
  ended = false
  won = false
  endTitle = ''
  endDetail = ''
  placement = 4
  grantId = ''
  strikes: { id: string; x: number; z: number; at: number; ownerId: string; spellId: string }[] = []
  clouds: { id: string; x: number; z: number; until: number }[] = []
  bracketTier: 1 | 2 | 3 = 1
  station: 'alchemy' | 'enchant' | null = null
  prompt = ''
  interact: string | null = null
  keys = new Set<string>()
  mouseDx = 0
  mouseDy = 0
  lmb = false
  rmb = false
  pid = 1
  reducedMotion = false
  debugOpen = false
  measures = { speed: 0, apex: 0, airTime: 0, roll: 0, interval: 0 }
  private accum = 0
  private velX = 0
  private velZ = 0
  private coyote = 0
  private jumpBuffer = 0
  private jumpHeld = false
  private jumpLatched = false
  private crouching = false
  /** Crouch wins over a sprint key that was already held. A new sprint press clears it. */
  private sprintSuppressed = false
  crouchBlend = 0
  private sprintExit = 0
  private rollT = 0
  /** Waits a moment so Ctrl and a direction key pressed together pick a side. */
  private rollArm = -1
  private rollRecover = 0
  private rollReady = 0
  private rollX = 0
  private rollZ = 0
  private rollTravel = 0
  private airborne = false
  private airStart = 0
  private lastRelease = -1
  private clock: Clock = freshClock()
  private pattern: WandPatternId = 'default'
  private mags: Record<string, number> = {}
  private carried: CarriedWand[] = []
  private wandIds: string[] = []
  private wandSlot = 0
  private heldSpec: CastSpec | null = null
  private castGen = 0
  simPaused = false
  private savedAccount: Account | null = null
  private loadoutAt = 0
  private claimed = false
  private queuedCast: CastSpec | null = null
  private flick = 0
  private defenseFlick = 0
  private lateCasts: { at: number; run: () => void; spec: CastSpec }[] = []
  private mantle: { fromX: number; fromZ: number; fromY: number; toX: number; toZ: number; toY: number; t: number; dur: number; kind: 'high' | 'vault' } | null = null
  /** True after standing on a climb block, until the player lands back on the courtyard. */
  private onLedge = false
  /** Set when the player leaves a climbed block, so the lip cannot catch them on the way down. */
  private leftLedge = false
  /** Highest feet height since leaving the ground. */
  private fallPeak = 0
  private padAim = false
  barriers: { id: string; x: number; z: number; yaw: number; hp: number; until: number }[] = []

  constructor(cfg: EngineConfig) {
    this.sandbox = cfg.mode === 'sandbox'
    this.mode = this.sandbox || cfg.mode === 'duel' || cfg.serverId === 'duel-yard' ? 'duel' : 'wardfall'
    this.bracketTier = cfg.bracketTier ?? 1
    this.grantId = `match-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`
    if (this.mode === 'duel') this.setupDuel(cfg)
    else this.setupRoyale(cfg)
    if (cfg.account) this.bindAccount(cfg.account)
    this.cameraYaw = this.player.yaw
    resetDoors(DOOR_SPECS)
    resetCounterLid()
  }

  private bindAccount(account: Account) {
    this.savedAccount = account
    const bare = {
      ...account,
      talents: { combat: null, survival: null, teamwork: null },
      equipped: {
        headwear: null,
        facewear: null,
        handwear: null,
        outfit: null,
        robes: null,
        shoes: null,
        wand: null,
      },
    }
    const kit = makeKit(bare)
    kit.maxHealth = BALANCE.base.health
    const p = this.player
    p.kit = kit
    p.maxHp = BALANCE.base.health
    p.hp = BALANCE.base.health
    p.spells = ['basic-bolt', '', '', '']
    p.spellSets = [p.spells]
    p.spellSet = 0
    p.spellIndex = 0
    p.cds['basic-bolt'] = 0
    this.pattern = 'default'
    this.clock = freshClock()
    this.loadoutAt = this.sandbox ? 0 : BALANCE.loadoutDrop.delay
    this.claimed = false
    const yaw = p.yaw
    const drop = this.loadoutSite(p.x, p.z)
    this.loot.push({
      id: 'loadout-drop',
      x: drop?.x ?? p.x + Math.sin(yaw) * 3,
      z: drop?.z ?? p.z + Math.cos(yaw) * 3,
      defId: 'loadout-drop',
      taken: false,
      kind: 'chest',
    })
    this.toast('Your loadout is on its way.')
  }

  private setupDuel(cfg: EngineConfig) {
    bindWorld(BELLHOLLOW_SOLIDS, BELLHOLLOW_BOUND)
    resetDoors(DOOR_SPECS)
    resetCounterLid()
    this.places = BELLHOLLOW_STATIONS
    const playerArch = cfg.archetypeId
    const cpuArch = PLAYABLE_IDS.find((id) => id !== playerArch) ?? 'frost-binder'
    const playerTeam = playerArch === 'cinder-warden' ? 'vesperlyn' : 'caelith'
    const cpuTeam = playerTeam === 'vesperlyn' ? 'caelith' : 'vesperlyn'

    this.player = makeActor({
      id: 'player',
      name: cfg.playerName || 'Player',
      isPlayer: true,
      teamId: playerTeam,
      archetypeId: playerArch,
      slot: 0,
    })
    // Sandbox starts outside the inn's west door. Duel stays on the market street.
    const atInn = cfg.mode === 'sandbox'
    this.player.x = atInn ? 5.8 : 0
    this.player.z = atInn ? 13.2 : 16
    this.player.yaw = Math.PI
    this.player.airY = groundY(this.player.x, this.player.z)
    this.actors.push(this.player)

    const cpu = makeActor({
      id: 'cpu',
      name: 'Rival',
      isPlayer: false,
      teamId: cpuTeam,
      archetypeId: cpuArch,
      slot: 0,
    })
    cpu.x = 0
    cpu.z = 42
    cpu.yaw = -1.57
    cpu.airY = groundY(0, 42)
    cpu.ai = { kind: 'fight', tx: 0, tz: 16, think: 0.12, stuck: 0, sx: 0, sz: 42 }
    this.actors.push(cpu)

    this.player.maxHp = Math.round(this.player.maxHp * 2.4)
    this.player.hp = this.player.maxHp
    this.loot = []
    this.zone = { x: 0, z: 0, radius: 140, target: 140, pause: 999, shrinking: false, dps: 0, phase: 0 }
    this.toast(this.sandbox ? 'Sandbox. The rival will not strike back.' : 'Duel in Bellhollow. Finish them.')
  }

  private setupRoyale(cfg: EngineConfig) {
    bindWorld(BELLHOLLOW_SOLIDS, BELLHOLLOW_BOUND)
    resetDoors(DOOR_SPECS)
    resetCounterLid()
    this.places = BELLHOLLOW_STATIONS
    this.finalSite = BELLHOLLOW_FINALS[Math.floor(Math.random() * BELLHOLLOW_FINALS.length)]
    this.zone = {
      x: 0,
      z: 0,
      radius: BALANCE.zone.start,
      target: BALANCE.zone.start,
      pause: BALANCE.zone.pause,
      shrinking: false,
      dps: 4,
      phase: 0,
    }
    const archIds = PLAYABLE_IDS.length ? PLAYABLE_IDS : Object.keys(ARCHETYPE_BY_ID)
    const kind: MatchKind = cfg.mode === 'solos' || cfg.mode === 'duos' || cfg.mode === 'squads' ? cfg.mode : 'squads'
    const plan = sidePlan(kind, cfg.players ?? 16)
    const used = Array.from({ length: plan.teamCount }, () => 0)

    for (let i = 0; i < plan.sides.length; i++) {
      const team = plan.sides[i]
      const slot = used[team]++
      const district = team % 4
      const lane = Math.floor(team / 4)
      const spot = BELLHOLLOW_SPAWNS[district * 4 + ((lane * plan.squadSize + slot) % 4)]
      const pos = { x: spot.x, z: spot.z }
      const mine = i === 0
      const actor = makeActor({
        id: mine ? 'player' : `bot-${this.pid++}`,
        name: mine ? cfg.playerName || 'Player' : BOT_NAMES[(i - 1) % BOT_NAMES.length],
        isPlayer: mine,
        teamId: `side-${team}`,
        archetypeId: mine ? cfg.archetypeId : pick(archIds),
        slot,
        x: pos.x,
        z: pos.z,
      })
      actor.yaw = spot.yaw
      actor.airY = groundY(pos.x, pos.z)
      if (mine) this.player = actor
      this.actors.push(actor)
    }

    const gearPool = gearOfTier(this.bracketTier)
    const packs = [
      'heal-potion',
      'haste-potion',
      'cleansing-herb',
      'spore-pod',
      'snare-kit',
      'blast-kit',
      'attack-pack',
      'control-pack',
      'movement-pack',
      ...CATALOG_SPELLS.map((s) => s.id),
    ]
    this.loot = BELLHOLLOW_LOOT.map((s, i) => {
      const lowered = s.bracket != null && s.bracket > this.bracketTier
      const pool = lowered || s.pool === 'plant' ? PLANT_POOL : s.pool === 'chest' ? CHEST_POOL : CRYSTAL_POOL
      let defId: string = pick(pool)
      if (!lowered && s.pool === 'chest') defId = i % 3 === 0 && gearPool.length ? pick(gearPool).id : pick(packs)
      return {
        id: s.id ?? `loot-${i}`,
        x: s.x,
        z: s.z,
        defId,
        taken: false,
        kind: s.pool,
      }
    })
    this.toast('Bellhollow. The veil is still wide.')
  }

  toast(text: string) {
    this.toasts.push({ id: `t-${this.pid++}`, text, life: 3.2 })
    if (this.toasts.length > 5) this.toasts.shift()
  }

  float(x: number, z: number, text: string, color: string) {
    this.floats.push({ id: `f-${this.pid++}`, x, z, y: 2.05, text, color, life: 1.1 })
  }

  inputKey(code: string, down: boolean, repeat = false) {
    const key = normCode(code)
    if (down) this.keys.add(key)
    else this.keys.delete(key)
    if (!down) {
      if (key === this.bindings.basicCast) this.releasePlayerCast()
      const slot = this.spellKey(key)
      if (slot >= 0) this.releaseHeldSlot(slot)
      if (key === this.bindings.jump) this.jumpHeld = false
      if (key === this.bindings.protego) this.lowerWard()
      if (key === this.bindings.sprint) this.sprintSuppressed = false
      return
    }
    if (this.simPaused && key !== 'Escape') return
    if (repeat) return
    const b = this.bindings
    if (key === b.interact) this.tryInteract()
    if (key === b.healItem) this.usePotion()
    if (key === b.shieldItem) this.useShieldPotion()
    if (key === 'KeyT') this.useSupply('haste')
    if (key === 'KeyY') this.useSupply('cleanse')
    if (key === b.item) this.useItem()
    if (key === b.itemWheel) this.cycleItem()
    if (key === b.revelio) this.glimmer()
    if (key === b.spell1) this.castSlot(0)
    if (key === b.spell2) this.castSlot(1)
    if (key === b.spell3) this.castSlot(2)
    if (key === b.spell4) this.castSlot(3)
    if (key === b.basicCast) this.castBasic()
    if (key === b.reload) this.requestReload()
    if (key === b.wandSwitch) this.switchWand()
    if (key === b.jump) {
      this.jumpHeld = true
      this.jump(this.player)
    }
    if (key === b.dodge) this.dodge(this.player)
    if (key === b.protego) {
      this.guarding = true
      this.raiseWard()
      this.playDefense()
    }
    if (key === b.sprint) {
      this.crouching = false
      this.crouchBlend = 0
      this.sprintSuppressed = false
    }
    if (key === b.crouch) {
      this.crouching = !this.crouching
      if (this.crouching) this.sprintSuppressed = true
    }
    if (key === 'F3') this.debugOpen = !this.debugOpen
    if (key === 'Escape') {
      if (this.station) this.station = null
      else this.togglePause()
    }
  }

  private spellKey(key: string) {
    const b = this.bindings
    if (key === b.spell1) return 0
    if (key === b.spell2) return 1
    if (key === b.spell3) return 2
    if (key === b.spell4) return 3
    return -1
  }

  private releaseHeldSlot(slot: number) {
    const id = this.player.spells[slot]
    if (this.heldSpec && this.heldSpec.id === id) {
      this.heldSpec = null
      this.releasePlayerCast()
    }
  }

  togglePause() {
    this.simPaused = !this.simPaused
    if (this.simPaused) {
      this.heldSpec = null
      this.keys.clear()
      this.releasePlayerCast()
      this.toast('Paused')
    }
  }

  private aimedDoor(): DoorState | null {
    const p = this.player
    const fx = Math.sin(this.cameraYaw)
    const fz = Math.cos(this.cameraYaw)
    const eye = p.airY + 1.35
    let best: DoorState | null = null
    let bestD = 2.05
    for (const door of doorStates()) {
      const center = doorCenter(door)
      const dx = center.x - p.x
      const dz = center.z - p.z
      const d = Math.hypot(dx, dz)
      if (d > bestD || d < 0.15) continue
      if ((fx * dx + fz * dz) / d < Math.cos(0.75)) continue
      const px = center.x - (dx / d) * 0.55
      const pz = center.z - (dz / d) * 0.55
      if (sweepBlocked(p.x, eye, p.z, px, eye, pz)) continue
      best = door
      bestD = d
    }
    return best
  }

  private tryInteract() {
    if (this.station) {
      this.station = null
      return
    }
    const p = this.player
    let best = 2.4
    let node: LootNode | null = null
    for (const l of this.loot) {
      if (l.taken) continue
      const d = dist(p.x, p.z, l.x, l.z)
      if (d < best) {
        best = d
        node = l
      }
    }
    const closeLoot = node && dist(p.x, p.z, node.x, node.z) < 1.15
    if (p.kit) {
      for (const mate of this.actors) {
        if (mate.alive || mate.id === p.id || mate.teamId !== p.teamId || !mate.kit) continue
        if (mate.kit.downedUntil <= this.time) continue
        if (dist(p.x, p.z, mate.x, mate.z) > 2.3) continue
        const faster = (1 - effectMag(p.kit, 'reviveSpeed')) * (p.kit.talents.includes('rescuer') ? 0.8 : 1)
        p.kit.channel = {
          kind: 'revive',
          until: this.time + BALANCE.revive.duration * faster,
          x: p.x,
          z: p.z,
          targetId: mate.id,
        }
        this.toast(`Reviving ${mate.name}`)
        return
      }
    }
    if (closeLoot && node) {
      if (node.defId === 'loadout-drop' && !this.claimLoadout()) return
      this.pickup(p, node)
      return
    }
    const door = this.aimedDoor()
    if (door) {
      openAway(door.spec.id, p.x, p.z)
      return
    }
    if (nearCounterLid(p.x, p.z)) {
      const opened = toggleCounterLid()
      this.toast(opened ? 'Counter open' : 'Counter closed')
      return
    }
    if (node) {
      if (node.defId === 'loadout-drop' && !this.claimLoadout()) return
      this.pickup(p, node)
      return
    }
    for (const s of this.places) {
      if (dist(p.x, p.z, s.x, s.z) < 3.4) {
        this.station = s.kind
        this.toast(`Opened ${s.name}`)
        return
      }
    }
  }

  craft(recipeId: string) {
    if (!this.station) return false
    const rec = RECIPES.find((r) => r.id === recipeId)
    if (!rec || rec.station !== this.station) return false
    if (!takeItem(this.player.inventory, rec.inputs[0]) || !takeItem(this.player.inventory, rec.inputs[1])) {
      addItem(this.player.inventory, rec.inputs[0])
      this.toast('Missing reagents.')
      return false
    }
    addItem(this.player.inventory, rec.output)
    this.toast(`Brewed ${rec.name}`)
    this.float(this.player.x, this.player.z, rec.name, '#f0d48a')
    return true
  }

  private pickup(actor: Actor, node: LootNode) {
    if (node.taken || node.defId === 'loadout-drop') return
    node.taken = true
    const gear = GEAR_BY_ID[node.defId]
    if (gear && actor.kit) {
      this.takeGear(actor, gear.id)
      this.float(node.x, node.z, gear.name, '#f0d48a')
      return
    }
    const pack = node.defId
    if (actor.kit && this.takeSupplyPickup(actor, pack)) {
      this.float(node.x, node.z, pack.replaceAll('-', ' '), '#f0d48a')
      return
    }
    const learned = catalogOf(node.defId)
    if (learned && actor.kit && this.replaceSpell(actor, learned.id)) {
      actor.kit.participated = true
      this.toast(`${actor.name} readied ${learned.name}`)
      this.float(node.x, node.z, learned.name, learned.color)
      return
    }
    const def = LOOT_BY_ID[node.defId]
    if (!def) return
    if (def.kind === 'scroll') {
      const spell = SCROLL_TO_SPELL[def.id]
      const cat = spell ? catalogOf(spell) : undefined
      if (cat && actor.kit && this.replaceSpell(actor, cat.id)) {
        this.toast(`${actor.name} learned ${cat.name}`)
      } else if (spell && !actor.spells.includes(spell) && actor.spells.length < 4) {
        actor.spells.push(spell)
        actor.cds[spell] = 0
        this.toast(`${actor.name} inscribed ${def.name.replace('Scroll of ', '')}`)
      } else addItem(actor.inventory, def.id)
    } else if (def.kind === 'accessory') {
      actor.accessory = def.id
      this.toast(`${actor.name} donned ${def.name}`)
    } else {
      addItem(actor.inventory, def.id)
      this.toast(`${actor.isPlayer ? 'Gathered' : actor.name + ' took'} ${def.name}`)
    }
    this.float(node.x, node.z, def.name, def.color)
  }

  private takeSupplyPickup(actor: Actor, id: string) {
    const kit = actor.kit
    if (!kit) return false
    const map: Record<string, SupplyKey | 'attack' | 'control' | 'movement'> = {
      'heal-potion': 'heal',
      'haste-potion': 'haste',
      'cleansing-herb': 'cleanse',
      'spore-pod': 'spore',
      'snare-kit': 'snare',
      'blast-kit': 'blast',
      'attack-pack': 'attack',
      'control-pack': 'control',
      'movement-pack': 'movement',
    }
    const key = map[id]
    if (!key) return false
    kit.participated = true
    if (key === 'attack' || key === 'control' || key === 'movement') {
      if (key === 'attack') this.grantAttackPack(actor)
      else addAmmo(kit, key, BALANCE.ammo[key].pack)
      this.toast(key === 'attack' ? `+${BALANCE.ammo.attack.pack} reserve` : `+${BALANCE.ammo[key].pack} ${key} charges`)
      return true
    }
    giveSupply(kit, key)
    this.toast(`Picked up ${id.replaceAll('-', ' ')}`)
    return true
  }

  private takeGear(actor: Actor, itemId: string) {
    const kit = actor.kit
    const item = GEAR_BY_ID[itemId]
    if (!kit || !item) return
    if (kit.level < item.level) {
      this.toast(`${item.name} needs level ${item.level}.`)
      this.dropLoot(actor.x, actor.z, itemId)
      return
    }
    if (item.slot === 'wand' && actor.isPlayer) {
      this.carryFound(item.id)
      return
    }
    const prev = kit.gear[item.slot]
    if (prev?.id && prev.id !== itemId) this.dropLoot(actor.x, actor.z, prev.id)
    kit.gear[item.slot] = { id: itemId, owned: false }
    const before = actor.maxHp
    refreshKitStats(kit)
    actor.maxHp = kit.maxHealth
    if (actor.maxHp < before) actor.hp = Math.min(actor.hp, actor.maxHp)
    kit.participated = true
    this.toast(`Equipped ${item.name}`)
  }

  private grantAttackPack(actor: Actor) {
    const kit = actor.kit
    if (!kit) return
    const pattern = actor.isPlayer ? this.pattern : 'flicker'
    if (pattern === 'default') {
      for (const id of ['flicker', 'spire', 'briar', 'astral'] as const) addReserve(kit, id, Math.ceil(BALANCE.ammo.attack.pack / 4))
      return
    }
    addReserve(kit, pattern, BALANCE.ammo.attack.pack)
  }

  /** A found wand occupies an empty hand, or replaces the spare. It never rewrites the saved account. */
  private carryFound(gearId: string) {
    if (this.carried.some((wand) => wand.gearId === gearId)) {
      this.toast('You are already carrying that wand.')
      return
    }
    const slots = this.carried[0]?.slots ?? [null, null, null, null]
    const next: CarriedWand = {
      instanceId: `found-${gearId}-${this.pid++}`,
      gearId,
      slots: [slots[0] ?? null, slots[1] ?? null, slots[2] ?? null, slots[3] ?? null],
    }
    if (this.carried.length < 2) this.carried.push(next)
    else {
      const spare = this.wandSlot === 0 ? 1 : 0
      const dropped = this.carried[spare]
      if (dropped) this.dropLoot(this.player.x, this.player.z, dropped.gearId)
      this.carried[spare] = next
    }
    this.wandIds = this.carried.map((wand) => wand.instanceId)
    const stats = wandStats(patternForWand(gearId))
    this.mags[next.instanceId] = stats.magazine > 0 ? stats.magazine : Number.POSITIVE_INFINITY
    this.toast(`Carrying ${GEAR_BY_ID[gearId]?.name ?? 'a wand'}.`)
  }

  private dropLoot(x: number, z: number, defId: string) {
    this.loot.push({
      id: `drop-${this.pid++}`,
      x: x + rand(-0.6, 0.6),
      z: z + rand(-0.6, 0.6),
      defId,
      taken: false,
      kind: 'chest',
    })
  }

  private replaceSpell(actor: Actor, spellId: string) {
    const cat = catalogOf(spellId)
    if (!cat) return false
    const index = actor.spells.findIndex((id) => !id)
    const slot = index >= 0 ? index : actor.spellIndex
    actor.spells[slot] = spellId
    if (actor.spellSets[0]) actor.spellSets[0][slot] = spellId
    if (actor.cds[spellId] == null) actor.cds[spellId] = 0
    return true
  }

  private useShieldPotion() {
    const p = this.player
    if (!takeItem(p.inventory, 'ward-tonic')) {
      this.toast('No shield potion.')
      return
    }
    p.stamina = Math.min(p.maxStamina, p.stamina + BALANCE.ward.absorb)
    if (p.kit) {
      p.kit.wardAbsorb = Math.max(p.kit.wardAbsorb, BALANCE.ward.absorb)
      p.wardUntil = Math.max(p.wardUntil, this.time + BALANCE.ward.duration)
    } else p.wardUntil = this.time + 6
    this.float(p.x, p.z, 'ward', '#7fd7ff')
    this.toast('Ward Tonic')
  }

  private usePotion() {
    const p = this.player
    const kit = p.kit
    if (kit) {
      if (kit.channel) return
      if (takeSupply(kit, 'heal')) {
        const faster = 1 - effectMag(kit, 'potionSpeed')
        const medic = kit.talents.includes('field-medic') ? 0.75 : 1
        const duration = BALANCE.supplies.heal.duration * faster * medic
        kit.channel = { kind: 'heal', until: this.time + duration, x: p.x, z: p.z }
        this.toast('Drinking…')
        this.breakInvisibility(p)
        return
      }
    }
    if (takeItem(p.inventory, 'vital-draught')) {
      p.hp = Math.min(p.maxHp, p.hp + 42)
      this.float(p.x, p.z, '+42', '#e05a6a')
      this.toast('Vital Draught')
    } else if (takeItem(p.inventory, 'swift-ichor')) {
      p.speedUntil = this.time + 6
      this.toast('Swift Ichor')
    } else this.toast('No draughts to drink.')
  }

  private useSupply(kind: 'haste' | 'cleanse' | 'spore') {
    const p = this.player
    const kit = p.kit
    if (!kit) return
    if (!takeSupply(kit, kind)) {
      this.toast(`No ${kind}.`)
      return
    }
    if (kind === 'haste') {
      kit.hasteUntil = this.time + BALANCE.supplies.haste.duration
      this.toast('Haste')
      this.float(p.x, p.z, 'haste', '#b8f0d8')
    } else if (kind === 'cleanse') {
      kit.burnUntil = 0
      kit.slowUntil = 0
      kit.cleanseUntil = this.time + BALANCE.supplies.cleanse.duration
      this.toast('Cleansed')
    } else {
      this.clouds.push({ id: `cloud-${this.pid++}`, x: p.x + Math.sin(p.yaw) * 3, z: p.z + Math.cos(p.yaw) * 3, until: this.time + BALANCE.supplies.spore.duration })
      this.toast('Spore cloud')
      this.breakInvisibility(p)
    }
  }

  private useVeil() {
    const p = this.player
    const kit = p.kit
    if (!kit) return
    const dur = effectMag(kit, 'veilweave')
    if (dur <= 0) {
      this.toast('No Veilweave equipped.')
      return
    }
    if (this.time < kit.veilReady) {
      this.toast('Veilweave is recharging.')
      return
    }
    kit.invisibleUntil = this.time + dur
    kit.revealUntil = this.time
    kit.veilReady = this.time + BALANCE.veil.cooldown
    this.float(p.x, p.z, 'veil', '#d7c4ff')
    this.toast('Veilweave')
  }

  private breakInvisibility(a: Actor) {
    if (a.kit) a.kit.invisibleUntil = 0
  }

  private cancelChannel(a: Actor, refund: boolean) {
    const kit = a.kit
    const ch = kit?.channel
    if (!kit || !ch) return
    if (refund) {
      if (ch.kind === 'heal') giveSupply(kit, 'heal')
      else if (ch.kind === 'place' && ch.trap) giveSupply(kit, ch.trap)
    }
    kit.channel = null
  }

  private placeTrap() {
    const p = this.player
    const kit = p.kit
    if (kit) {
      if (kit.channel) return
      if (p.airY > 0.2) {
        this.toast('Need flat ground.')
        return
      }
      const spotX = p.x + Math.sin(p.yaw) * 1.4
      const spotZ = p.z + Math.cos(p.yaw) * 1.4
      const active = this.traps.filter((t) => t.ownerId === p.id && t.life > 0)
      if (active.length >= BALANCE.supplies.maxTraps) {
        const near = active.find((t) => dist(p.x, p.z, t.x, t.z) < 2.8)
        if (near) {
          near.life = 0
          this.toast('Trap removed')
          return
        }
        this.toast('Remove a trap before placing another.')
        return
      }
      if (this.traps.some((t) => t.life > 0 && dist(spotX, spotZ, t.x, t.z) < 1.3)) {
        this.toast('No room to place a trap.')
        return
      }
      const kind = kit.supplies.snare > 0 ? 'snare' : kit.supplies.blast > 0 ? 'blast' : null
      if (!kind || !takeSupply(kit, kind)) {
        this.toast('No trap kit.')
        return
      }
      const faster = kit.talents.includes('trapper') ? 0.7 : 1
      kit.channel = { kind: 'place', until: this.time + BALANCE.supplies.placeTime * faster, x: p.x, z: p.z, trap: kind }
      this.breakInvisibility(p)
      this.toast('Placing trap…')
      return
    }
    const kinds = ['binding-snare', 'cinder-mine', 'rimebloom'] as const
    const have = kinds.find((k) => countItem(p.inventory, k) > 0)
    if (!have) {
      this.toast('No enchantments to place.')
      return
    }
    takeItem(p.inventory, have)
    this.traps.push({
      id: `trap-${this.pid++}`,
      x: p.x + Math.sin(p.yaw) * 2,
      z: p.z + Math.cos(p.yaw) * 2,
      defId: have,
      teamId: p.teamId,
      ownerId: p.id,
      life: 90,
    })
    this.toast(`Placed ${LOOT_BY_ID[have].name}`)
  }

  private beginAction(a: Actor, action: Actor['action'], duration: number) {
    a.action = action
    a.actionStart = this.time
    a.actionUntil = this.time + duration
  }

  private selectSpell(i: number) {
    if (i < 0 || i >= this.player.spells.length) return
    if (this.clock.charge) {
      this.clock = { ...this.clock, charge: null }
      this.player.actionUntil = this.time
    }
    this.player.spellIndex = i
  }

  private castBasic() {
    this.requestPlayerCast(specFor('basic-bolt', this.pattern))
  }

  private castSlot(i: number) {
    const id = this.player.spells[i]
    if (!id || id === 'basic-bolt') return
    this.selectSpell(i)
    const spec = specFor(id, this.pattern)
    if (!spec) return
    this.heldSpec = spec.auto || spec.charge > 0 ? spec : null
    this.requestPlayerCast(spec)
  }

  private useItem() {
    if (this.gadget === 'trap') this.placeTrap()
    else if (this.gadget === 'spore') this.useSupply('spore')
    else this.useVeil()
  }

  private cycleItem() {
    const order = ['trap', 'spore', 'veil'] as const
    this.gadget = order[(order.indexOf(this.gadget) + 1) % order.length]
    this.toast(this.gadget === 'trap' ? 'Snare' : this.gadget === 'spore' ? 'Spore' : 'Veil')
  }

  /** Spell 1's gesture, then a pulse that outlines rivals and items nearby. */
  private glimmer() {
    const p = this.player
    if (!p.alive || this.time < this.glimmerReady) return
    const gear = p.kit ? effectMag(p.kit, 'reveal') : 0
    const dur = BALANCE.glimmer.time + gear
    this.glimmerAt = this.time
    this.glimmerUntil = this.time + dur
    this.glimmerReady = this.time + BALANCE.glimmer.cooldown
    p.castAnim = 'spell1'
    p.castStyle = 0
    this.beginAction(p, 'cast', 0.7)
    for (const actor of this.actors) {
      if (actor.id === p.id || !actor.kit) continue
      if (dist(p.x, p.z, actor.x, actor.z) <= BALANCE.glimmer.range) actor.kit.revealUntil = this.glimmerUntil
    }
    this.float(p.x, p.z, 'glimmer', '#f4e2a4')
  }

  private controlLabel(padIndex: number, keyCode: string) {
    return this.usePad ? padLabel(padIndex) : keyLabel(keyCode)
  }

  private held(id: keyof KeyboardBindings) {
    return this.keys.has(this.bindings[id])
  }

  private raiseWard() {
    const p = this.player
    if (!p.kit) return
    if (this.time < p.kit.wardReady) return
    this.invalidateCasts(true)
    this.clock = beginWard(this.clock)
    this.clock = cancelReload(this.clock)
    p.actionUntil = this.time
    p.kit.wardAbsorb = BALANCE.ward.absorb
    p.wardUntil = this.time + BALANCE.ward.duration
    p.kit.wardReady = this.time + BALANCE.ward.cooldown
    this.float(p.x, p.z, 'ward', '#f0d48a')
  }

  private lowerWard() {
    if (!this.guarding) return
    this.guarding = false
    const p = this.player
    p.wardUntil = this.time
    if (p.kit) p.kit.wardAbsorb = 0
    this.clock = { ...this.clock, ready: Math.max(this.clock.ready, this.clock.t + BALANCE.ward.recover) }
  }

  private jump(a: Actor) {
    if (a.isPlayer) {
      this.crouching = false
      this.crouchBlend = 0
      this.jumpBuffer = BALANCE.jump.buffer
      return
    }
    if (!a.alive || a.airY > 0.08 || a.stamina < 10) return
    if (this.time < a.actionUntil && (a.action === 'hitHeavy' || a.action === 'cast' || a.action === 'combo')) return
    a.stamina -= 10
    a.vy = 6.6
    this.beginAction(a, 'jump', 0.72)
  }

  private dodge(a: Actor) {
    if (a.isPlayer) {
      this.queueRoll()
      return
    }
    if (this.time < a.dodgeUntil || a.stamina < 18 || !a.alive) return
    a.stamina -= 18
    a.dodgeUntil = this.time + 0.55
    a.invulnUntil = this.time + 0.32
    this.beginAction(a, 'dodge', 0.42)
    const sp = this.mode === 'duel' ? 4.2 : 7
    const n = collide(a.x + Math.sin(a.yaw) * sp, a.z + Math.cos(a.yaw) * sp, BALANCE.body.radius, a.airY, a.x, a.z)
    a.x = n.x
    a.z = n.z
  }

  private facing(a: Actor) {
    return { fx: Math.sin(a.yaw), fz: Math.cos(a.yaw) }
  }

  private elementalMod(attacker: Actor, defender: Actor, element: ElementKind) {
    const defArch = ARCHETYPE_BY_ID[defender.archetypeId]
    const atkArch = ARCHETYPE_BY_ID[attacker.archetypeId]
    let m = 1
    m += (atkArch.stats.damage - 60) / 250
    m -= (defArch.stats.defense - 60) / 280
    const resist = defArch.resists[element] ?? 0
    m *= 1 - resist
    if (ELEMENT_BEATS[element] === atkArch.element) m *= 0.95
    if (ELEMENT_BEATS[element] && ARCHETYPE_BY_ID[defender.archetypeId].element === ELEMENT_BEATS[element]) m *= 1.18
    if (attacker.accessory === 'ember-band' && element === 'fire') m *= 1.15
    if (defender.accessory === 'copper-circlet') m *= 0.92
    return m
  }

  private hurt(
    target: Actor,
    amount: number,
    src: Actor,
    element: ElementKind,
    control = 0,
    opts?: { height?: Projectile['height']; heavy?: boolean; burn?: number; slow?: number; slowTime?: number; lift?: boolean },
  ) {
    if (!target.alive) return
    if (this.time < target.invulnUntil) {
      this.float(target.x, target.z, 'miss', '#aaa')
      return
    }
    const srcKit = src.kit
    const tgtKit = target.kit
    let dmg: number
    if (srcKit || tgtKit) {
      let mod = 1
      if (element === 'fire' && tgtKit && this.time < tgtKit.burnUntil) mod += effectMag(srcKit, 'fireVsBurn')
      dmg = spellDamage(amount, srcKit, tgtKit, mod)
      if (tgtKit && this.time < tgtKit.shieldUntil && tgtKit.shieldHp > 0) {
        const used = Math.min(tgtKit.shieldHp, dmg)
        tgtKit.shieldHp -= used
        dmg -= used
        this.float(target.x, target.z, 'shield', '#f0d48a')
      }
      if (tgtKit && tgtKit.wardAbsorb > 0 && this.time < target.wardUntil) {
        const used = Math.min(tgtKit.wardAbsorb, dmg)
        tgtKit.wardAbsorb -= used
        dmg -= used
        this.float(target.x, target.z, 'ward', '#f0d48a')
        if (tgtKit.wardAbsorb <= 0) {
          target.wardUntil = 0
          tgtKit.wardAbsorb = 0
          if (tgtKit.talents.includes('escape-artist') && this.time >= tgtKit.escapeReady) {
            tgtKit.escapeUntil = this.time + 2
            tgtKit.escapeReady = this.time + 15
            this.float(target.x, target.z, 'slip', '#b8f0d8')
          }
        }
      }
      if (target.blocking && !(tgtKit && tgtKit.wardAbsorb > 0)) dmg *= 0.28
      dmg = Math.max(0, Math.round(dmg))
    } else {
      dmg = amount * this.elementalMod(src, target, element)
      if (target.blocking) {
        dmg *= 0.28
        target.stamina = Math.max(0, target.stamina - 10)
        this.float(target.x, target.z, 'veil', '#f0d48a')
      }
      if (this.time < target.wardUntil) {
        dmg *= 0.45
        target.wardUntil = 0
        this.float(target.x, target.z, 'ward', '#a78bfa')
      }
      if (this.mode === 'duel' && target.isPlayer) dmg *= 0.52
      dmg = Math.max(1, Math.round(dmg))
    }
    if (tgtKit) {
      tgtKit.invisibleUntil = 0
      if (tgtKit.channel) {
        this.cancelChannel(target, true)
        this.toast('Interrupted')
      }
      if (opts?.burn && element === 'fire' && this.time >= tgtKit.cleanseUntil) {
        const resist = 1 - effectMag(tgtKit, 'burnResist')
        tgtKit.burnUntil = this.time + BALANCE.spells.ember.burnTime
        tgtKit.burnDps = (opts.burn / BALANCE.spells.ember.burnTime) * resist
        tgtKit.burnFrom = src.id
      }
      if (opts?.slow && this.time >= tgtKit.cleanseUntil) {
        const time = (opts.slowTime ?? 1.5) * (1 - effectMag(tgtKit, 'slowResist'))
        tgtKit.slowUntil = this.time + time
        tgtKit.slowPct = opts.slow
      }
      if (opts?.lift && this.time >= tgtKit.liftImmuneUntil) {
        const time = BALANCE.spells.skybind.liftTime * (1 - effectMag(tgtKit, 'liftResist'))
        tgtKit.liftBase = target.airY
        tgtKit.liftUntil = this.time + time
        tgtKit.liftImmuneUntil = tgtKit.liftUntil + BALANCE.spells.skybind.immune
        this.float(target.x, target.z, 'lift', '#c4b5fd')
      }
      if (srcKit && dmg > 0 && effectMag(srcKit, 'reveal') > 0) tgtKit.revealUntil = this.time + effectMag(srcKit, 'reveal')
      if (srcKit && dmg > 0 && noteElement(srcKit, element, this.time) && src.isPlayer) this.toast('Elementalist')
      tgtKit.hits = tgtKit.hits.filter((h) => this.time - h.time < BALANCE.xp.assistWindow)
      if (src.id !== target.id) tgtKit.hits.push({ id: src.id, time: this.time })
    }
    if (target.pendingCast && !target.pendingCast.fired) {
      target.cds[target.pendingCast.spell.id] = 0
      target.pendingCast = null
    }
    target.hp -= dmg
    target.lastHitBy = src.id
    this.float(target.x, target.z, `-${dmg}`, '#ffb4a8')
    if (control > 0.6) {
      target.rootUntil = Math.max(target.rootUntil, this.time + 1.1)
    } else if (control > 0.3) {
      target.slowUntil = Math.max(target.slowUntil, this.time + 2.2)
    }
    if (target.hp <= 0) {
      target.hp = 0
      if (tgtKit) {
        for (const hit of tgtKit.hits) {
          if (hit.id === src.id) continue
          const ally = this.actors.find((a) => a.id === hit.id && a.teamId === src.teamId)
          if (ally?.kit) ally.kit.assists += 1
        }
      }
      const help = this.actors.some((a) => a.alive && a.id !== target.id && a.teamId === target.teamId)
      if (target.kit && help && target.kit.downedUntil <= this.time) {
        target.alive = false
        target.kit.downedUntil = this.time + BALANCE.downed.bleed
        this.beginAction(target, 'dead', 1.2)
        if (target.isPlayer) this.invalidateCasts(true)
        this.toast(`${target.name} is down`)
        return
      }
      target.alive = false
      if (target.isPlayer) this.invalidateCasts(true)
      if (target.kit) target.kit.downedUntil = 0
      this.beginAction(target, 'dead', 2.4)
      src.kills += 1
      if (src.kit) src.kit.participated = true
      this.dropCarried(target)
      this.toast(`${src.name} felled ${target.name}`)
      this.checkEnd()
      return
    }
    const heavy = Boolean(opts?.heavy) || dmg >= 24
    const kind: Actor['action'] = heavy ? 'hitHeavy' : opts?.height === 'low' ? 'hitLow' : 'hitHigh'
    this.beginAction(target, kind, heavy ? 1.05 : 0.42)
    if (heavy) target.rootUntil = Math.max(target.rootUntil, this.time + 0.7)
  }

  private advanceProjectile(pr: Projectile, dt: number) {
    const x1 = pr.x + pr.vx * dt
    const y1 = pr.y + pr.vy * dt
    const z1 = pr.z + pr.vz * dt
    pr.life -= dt
    const owner = this.actors.find((a) => a.id === pr.ownerId)
    const spell = SPELL_BY_ID[pr.spellId] ?? SPELL_BY_ID['basic-bolt']
    let best = 2
    let kind: 'world' | 'wall' | 'trap' | 'actor' | null = null
    let actor: Actor | null = null
    let wall: (typeof this.barriers)[number] | null = null
    let trap: Trap | null = null
    const world = sweepBlocked(pr.x, pr.y, pr.z, x1, y1, z1)
    if (world) {
      best = world.t
      kind = 'world'
    }
    for (const barrier of this.barriers) {
      if (barrier.hp <= 0 || this.time > barrier.until) continue
      const t = segmentBarrier(pr.x, pr.z, x1, z1, barrier)
      if (t != null && t < best) {
        best = t
        kind = 'wall'
        wall = barrier
      }
    }
    for (const tr of this.traps) {
      if (tr.life <= 0 || tr.teamId === pr.teamId) continue
      const t = segmentCircle(pr.x, pr.z, x1, z1, tr.x, tr.z, 0.75)
      if (t != null && t < best) {
        best = t
        kind = 'trap'
        trap = tr
      }
    }
    for (const t of this.actors) {
      if (!t.alive || t.teamId === pr.teamId) continue
      const hit = segmentCircle(pr.x, pr.z, x1, z1, t.x, t.z, 0.55 + pr.radius)
      if (hit == null || hit >= best) continue
      const y = pr.y + (y1 - pr.y) * hit
      const head = t.airY + (t.ducking ? 1.15 : 1.55)
      const feet = t.airY + 0.15
      if (y > head + 0.25 || y < feet) continue
      if (t.ducking && y > t.airY + 1.05) continue
      best = hit
      kind = 'actor'
      actor = t
    }
    if (kind == null) {
      pr.x = x1
      pr.y = y1
      pr.z = z1
      if (pr.life <= 0) pr.life = 0
      return
    }
    pr.x = pr.x + (x1 - pr.x) * best
    pr.y = pr.y + (y1 - pr.y) * best
    pr.z = pr.z + (z1 - pr.z) * best
    pr.life = 0
    if (kind === 'wall' && wall) {
      wall.hp -= (pr.power ?? spell.damage ?? 10) * (pr.wardMult ?? 1)
      return
    }
    if (kind === 'trap' && trap) {
      trap.life = 0
      this.float(trap.x, trap.z, 'broken', '#c9b896')
      return
    }
    if (kind !== 'actor' || !actor) return
    const headshot = pr.y > actor.airY + 1.35 && !actor.ducking
    let dmg = pr.power ?? (pr.heavy && !catalogOf(spell.id) ? spell.damage * 1.15 : spell.damage)
    if (headshot) dmg *= 1.15
    if ((pr.wardMult ?? 1) > 1 && (actor.blocking || (actor.kit?.wardAbsorb ?? 0) > 0)) dmg *= pr.wardMult ?? 1
    const height = headshot ? 'high' : pr.y < actor.airY + 0.7 ? 'low' : pr.height
    const extra = {
      height,
      heavy: pr.heavy,
      burn: pr.burn ?? (spell.id === 'ember' ? BALANCE.elements.ember.burn : 0),
      slow: pr.slow ?? (spell.id === 'rime' ? BALANCE.elements.rime.slow : spell.id === 'frostbind' ? BALANCE.spells.frostbind.slow : 0),
      slowTime: pr.slowTime ?? (spell.id === 'rime' ? BALANCE.elements.rime.slowTime : spell.id === 'frostbind' ? BALANCE.spells.frostbind.slowTime : 0),
      lift: spell.id === 'skybind',
    }
    if (spell.id === 'echo-mark' && actor.kit) actor.kit.revealUntil = Math.max(actor.kit.revealUntil, this.time + BALANCE.spells.echo.reveal)
    if (owner && spell.id === 'thunder-orb') this.thunder(owner, pr.x, pr.z)
    else if (owner) this.hurt(actor, dmg, owner, pr.element, spell.control, extra)
    if (spell.kind === 'control' && spell.id !== 'skybind' && spell.id !== 'downfall' && spell.id !== 'repulse') this.aoe(owner ?? actor, spell, actor.x, actor.z)
    sfx.hit()
  }

  private spawnBolt(a: Actor, spell: SpellDef, yaw = a.yaw, shot?: { power?: number; burn?: number; slow?: number; slowTime?: number; wardMult?: number; spread?: number; pitch?: number }) {
    if (shot?.spread) yaw += (Math.random() - 0.5) * shot.spread
    const pitch = shot?.pitch ?? (a.isPlayer ? this.cameraPitch : 0)
    const fx = Math.sin(yaw) * Math.cos(pitch)
    const fy = Math.sin(pitch)
    const fz = Math.cos(yaw) * Math.cos(pitch)
    const height: Projectile['height'] = a.castStyle === 0 ? 'high' : a.castStyle === 2 ? 'low' : 'mid'
    const y = a.airY + (height === 'high' ? 1.72 : height === 'low' ? 1.12 : 1.48)
    this.projectiles.push({
      id: `p-${this.pid++}`,
      ownerId: a.id,
      teamId: a.teamId,
      spellId: spell.id,
      x: a.x + fx * 1.15,
      y,
      z: a.z + fz * 1.15,
      vx: fx * spell.speed,
      vy: fy * spell.speed,
      vz: fz * spell.speed,
      life: spell.range / Math.max(8, spell.speed),
      radius: spell.radius,
      color: spell.color,
      element: spell.element,
      height,
      heavy: spell.damage >= 24 || a.combo >= 3,
      power: shot?.power,
      burn: shot?.burn,
      slow: shot?.slow,
      slowTime: shot?.slowTime,
      wardMult: shot?.wardMult,
    })
  }

  private aoe(a: Actor, spell: SpellDef, x: number, z: number) {
    for (const t of this.actors) {
      if (!t.alive || t.teamId === a.teamId) continue
      if (dist(t.x, t.z, x, z) <= spell.radius) {
        this.hurt(t, spell.damage, a, spell.element, spell.control)
        if (spell.kind === 'aoe' && spell.id === 'cyclone-lash') {
          const ang = Math.atan2(t.x - x, t.z - z)
          const n = collide(t.x + Math.sin(ang) * 4, t.z + Math.cos(ang) * 4, BALANCE.body.radius, t.airY, t.x, t.z)
          t.x = n.x
          t.z = n.z
        }
      }
    }
    if (spell.heal) {
      for (const t of this.actors) {
        if (!t.alive || t.teamId !== a.teamId) continue
        if (dist(t.x, t.z, x, z) <= spell.radius) {
          const h = Math.round(spell.heal * (0.7 + ARCHETYPE_BY_ID[a.archetypeId].stats.recovery / 250))
          t.hp = Math.min(t.maxHp, t.hp + h)
          this.float(t.x, t.z, `+${h}`, '#9fe8a8')
        }
      }
    }
  }

  private cast(a: Actor, spell: SpellDef | undefined) {
    if (!spell || !a.alive) return
    if ((a.cds[spell.id] ?? 0) > 0) return
    const cat = catalogOf(spell.id)
    const kit = a.kit
    if (kit?.channel) this.cancelChannel(a, true)
    if (kit && kit.wardAbsorb > 0 && this.time < a.wardUntil) return
    if (cat && kit) {
      if (!spendAmmo(kit, cat.role, cat.cost)) {
        if (a.isPlayer) this.toast(`No ${cat.role} charges.`)
        return
      }
      // Spend is committed at release. Hold the cost back if the cast is interrupted.
      kit.ammo[cat.role] += cat.cost
      a.cds[spell.id] = cat.cooldown
    } else {
      if (a.stamina < spell.stamina) return
      if (spell.kind === 'shield') {
        a.blocking = true
        return
      }
      a.stamina -= spell.stamina
      a.cds[spell.id] = this.mode === 'duel' ? spell.cooldown * 0.42 : spell.cooldown
    }
    const CAST_ANIMS = ['spell1', 'spell2', 'spell3', 'levioso', 'descendo'] as const
    if (this.time <= a.comboUntil && a.combo >= 1 && !cat) {
      a.combo += 1
      a.castStyle = (a.castStyle + 1) % 5
      a.castAnim = CAST_ANIMS[a.castStyle]
      this.beginAction(a, 'combo', 1.15)
    } else {
      a.combo = 1
      a.castStyle = Math.max(0, a.spellIndex) % 5
      a.castAnim = CAST_ANIMS[a.castStyle]
      this.beginAction(a, 'cast', cat?.role === 'movement' ? 0.7 : 0.9)
    }
    a.comboUntil = this.time + (this.mode === 'duel' ? 1.85 : 1.15)
    const releaseAt = this.time + 0.42 * (a.actionUntil - a.actionStart)
    a.pendingCast = { spell, releaseAt, fired: false }
    if (kit) kit.participated = true
    this.breakInvisibility(a)
  }

  private firePendingCast(a: Actor) {
    const pending = a.pendingCast
    if (!pending || pending.fired || this.time < pending.releaseAt) return
    if (!a.alive || a.action === 'hitHigh' || a.action === 'hitHeavy' || a.action === 'hitLow' || a.action === 'dead') {
      pending.fired = true
      a.cds[pending.spell.id] = 0
      return
    }
    pending.fired = true
    const spell = pending.spell
    if (!spell) return
    const cat = catalogOf(spell.id)
    const kit = a.kit
    if (cat && kit && !spendAmmo(kit, cat.role, cat.cost)) return
    if (spell.id === 'thunder-orb') {
      this.spawnBolt(a, spell)
      return
    }
    if (spell.id === 'downfall') {
      const aim = a.isPlayer ? this.cameraYaw : a.yaw
      const fx = Math.sin(aim)
      const fz = Math.cos(aim)
      const reach = Math.min(BALANCE.spells.downfall.range, spell.range || BALANCE.spells.downfall.range)
      this.strikes.push({
        id: `st-${this.pid++}`,
        x: a.x + fx * reach,
        z: a.z + fz * reach,
        at: this.time + BALANCE.spells.downfall.warn,
        ownerId: a.id,
        spellId: spell.id,
      })
      this.float(a.x + fx * 4, a.z + fz * 4, 'mark', spell.color)
      return
    }
    if (spell.id === 'repulse') {
      this.repulse(a)
      return
    }
    if (spell.id === 'prism-wall') {
      if (!this.placePrism(a)) {
        a.cds[spell.id] = 0
        if (a.isPlayer) {
          this.clock.cds[spell.id] = 0
          this.clock.ready = this.clock.t
          this.toast('No room for a wall.')
        }
      }
      return
    }
    if (spell.id === 'rift-step') {
      this.riftStep(a, spell)
      return
    }
    if (spell.id === 'gale-leap') {
      this.galeLeap(a)
      return
    }
    if (spell.kind === 'projectile' || spell.kind === 'control') {
      const fired = { ...spell }
      if (kit) fired.speed *= 1 + effectMag(kit, 'projectileSpeed')
      this.spawnBolt(a, fired)
    } else if (spell.kind === 'aoe' || spell.kind === 'heal') {
      this.aoe(a, spell, a.x, a.z)
    } else if (spell.kind === 'dash') {
      const { fx, fz } = this.facing(a)
      const n = collide(a.x + fx * spell.range, a.z + fz * spell.range, BALANCE.body.radius, a.airY, a.x, a.z)
      this.aoe(a, spell, (a.x + n.x) / 2, (a.z + n.z) / 2)
      a.x = n.x
      a.z = n.z
      a.invulnUntil = this.time + 0.18
    } else if (spell.kind === 'buff') {
      a.wardUntil = this.time + 5
      this.float(a.x, a.z, 'ward', spell.color)
    }
  }

  private repulse(a: Actor) {
    const aim = a.isPlayer ? this.cameraYaw : a.yaw
    const fx = Math.sin(aim)
    const fz = Math.cos(aim)
    const reach = BALANCE.spells.repulse.length
    const limit = Math.cos((BALANCE.spells.repulse.angle / 2) * Math.PI / 180)
    for (const t of this.actors) {
      if (!t.alive || t.teamId === a.teamId) continue
      const dx = t.x - a.x
      const dz = t.z - a.z
      const d = Math.hypot(dx, dz)
      if (d > reach || d < 0.01) continue
      const dot = (dx / d) * fx + (dz / d) * fz
      if (dot < limit) continue
      this.hurt(t, BALANCE.spells.repulse.damage, a, 'air', 0.2)
      const steps = 4
      const step = BALANCE.spells.repulse.push / steps
      let hitWall = false
      for (let i = 0; i < steps; i++) {
        const nx = t.x + fx * step
        const nz = t.z + fz * step
        const moved = collide(nx, nz, BALANCE.body.radius, t.airY, t.x, t.z)
        if (Math.hypot(moved.x - nx, moved.z - nz) > 0.05) hitWall = true
        t.x = moved.x
        t.z = moved.z
        if (hitWall) break
      }
      if (hitWall) this.hurt(t, BALANCE.spells.repulse.wall, a, 'air', 0)
    }
  }

  private thunder(owner: Actor, x: number, z: number) {
    const radius = BALANCE.spells.thunder.radius
    for (const t of this.actors) {
      if (!t.alive || t.teamId === owner.teamId) continue
      const d = dist(t.x, t.z, x, z)
      if (d > radius) continue
      const k = d / radius
      const amount = BALANCE.spells.thunder.center + (BALANCE.spells.thunder.edge - BALANCE.spells.thunder.center) * k
      this.hurt(t, amount, owner, 'lightning', 0.1)
    }
  }

  private dropCarried(a: Actor) {
    const kit = a.kit
    if (!kit) return
    for (const slot of ['headwear', 'facewear', 'handwear', 'outfit', 'robes', 'shoes', 'wand'] as GearSlotId[]) {
      const id = kit.gear[slot]?.id
      if (id) this.dropLoot(a.x, a.z, id)
    }
    const names: Record<SupplyKey, string> = {
      heal: 'heal-potion',
      haste: 'haste-potion',
      cleanse: 'cleansing-herb',
      spore: 'spore-pod',
      snare: 'snare-kit',
      blast: 'blast-kit',
    }
    for (const key of Object.keys(names) as SupplyKey[]) {
      for (let i = 0; i < kit.supplies[key]; i++) this.dropLoot(a.x, a.z, names[key])
      kit.supplies[key] = 0
    }
  }

  private tickKit(a: Actor, dt: number) {
    const kit = a.kit
    if (!kit) return
    if (this.time < kit.burnUntil && this.time >= kit.cleanseUntil) {
      const n = kit.burnDps * dt
      a.hp -= n
      if (a.hp <= 0) {
        const src = this.actors.find((o) => o.id === kit.burnFrom) ?? a
        a.hp = 1
        this.hurt(a, 1, src, 'fire', 0)
      }
    }
    const ch = kit.channel
    if (ch) {
      const moved = Math.hypot(a.x - ch.x, a.z - ch.z) > 0.35
      if (moved) {
        this.cancelChannel(a, true)
        this.toast('Cancelled')
      } else if (this.time >= ch.until) {
        kit.channel = null
        if (ch.kind === 'heal') {
          a.hp = Math.min(a.maxHp, a.hp + BALANCE.supplies.heal.amount)
          this.float(a.x, a.z, `+${BALANCE.supplies.heal.amount}`, '#e05a6a')
        } else if (ch.kind === 'place' && ch.trap) {
          this.traps.push({
            id: `trap-${this.pid++}`,
            x: a.x + Math.sin(a.yaw) * 1.4,
            z: a.z + Math.cos(a.yaw) * 1.4,
            defId: ch.trap === 'snare' ? 'snare-trap' : 'blast-trap',
            teamId: a.teamId,
            ownerId: a.id,
            life: 80,
          })
          this.toast(ch.trap === 'snare' ? 'Snare placed' : 'Blast trap placed')
        } else if (ch.kind === 'revive' && ch.targetId) {
          const mate = this.actors.find((o) => o.id === ch.targetId)
          if (mate && !mate.alive && mate.kit && mate.kit.downedUntil > this.time) {
            mate.alive = true
            mate.hp = BALANCE.revive.health
            mate.kit.downedUntil = 0
            kit.revives += 1
            kit.participated = true
            const shield = effectMag(kit, 'reviveShield')
            if (shield > 0) {
              mate.kit.shieldHp = shield
              mate.kit.shieldUntil = this.time + BALANCE.revive.shieldTime
            }
            this.toast(`${mate.name} is up`)
          }
        }
      }
    }
    if (!a.alive && kit.downedUntil > 0 && this.time >= kit.downedUntil) {
      kit.downedUntil = 0
      this.dropCarried(a)
      this.toast(`${a.name} bled out`)
      this.checkEnd()
    }
  }

  private lightAttack(a: Actor) {
    if (a.attackCd > 0 || !a.alive) return
    const arch = ARCHETYPE_BY_ID[a.archetypeId]
    if (this.time > a.comboUntil) a.combo = 0
    a.combo = (a.combo % 3) + 1
    a.comboUntil = this.time + (this.mode === 'duel' ? 1.6 : 1.05)
    a.attackCd = a.combo === 3 ? 0.55 : 0.32
    a.stamina = Math.max(0, a.stamina - 4)
    a.castStyle = (a.combo - 1) % 5
    a.castAnim = (['spell1', 'spell2', 'spell3', 'levioso', 'descendo'] as const)[a.castStyle]
    this.beginAction(a, a.combo >= 2 ? 'combo' : 'cast', a.combo >= 2 ? 1.05 : 0.95)
    const bolt = { ...SPELL_BY_ID['basic-bolt'] }
    bolt.element = arch.element
    bolt.color = arch.accent
    bolt.damage = 12 + a.combo * 5 + (a.combo === 3 ? 8 : 0)
    a.pendingCast = { spell: bolt, releaseAt: this.time + 0.4, fired: false }
  }

  private heavyAttack(a: Actor) {
    if (a.attackCd > 0 || !a.alive) return
    a.attackCd = 0.85
    a.stamina = Math.max(0, a.stamina - 10)
    a.combo = 0
    a.castStyle = 4
    a.castAnim = 'descendo'
    this.beginAction(a, 'cast', 1.15)
    const arch = ARCHETYPE_BY_ID[a.archetypeId]
    const bolt = { ...SPELL_BY_ID['heavy-bolt'] }
    bolt.element = arch.element
    bolt.color = arch.accent
    bolt.damage = 26
    a.pendingCast = { spell: bolt, releaseAt: this.time + 0.56, fired: false }
  }

  private updateZone(dt: number) {
    const z = this.zone
    if (z.shrinking) {
      z.radius = Math.max(z.target, z.radius - BALANCE.zone.shrink * dt)
      if (z.radius <= z.target + 0.05) {
        z.shrinking = false
        z.pause = z.phase === 3 ? 999 : 10
      }
    } else {
      z.pause -= dt
      if (z.pause <= 0 && z.phase < 4) {
        z.phase += 1
        z.shrinking = true
        z.target = BALANCE.zone.targets[z.phase - 1] ?? 20
        z.dps = 4 + z.phase * 3
        if (z.phase === 4 && this.finalSite) {
          z.x = this.finalSite.x
          z.z = this.finalSite.z
        }
        this.toast(`The Veil tightens. Phase ${z.phase}.`)
      } else if (!z.shrinking && z.pause < BALANCE.match.veilWarn && z.pause > BALANCE.match.veilWarn - dt - 0.02 && z.phase < 4) {
        this.toast('The veil is about to move.')
      }
    }
    if (this.mode !== 'duel') this.keepLoadoutInside()
  }

  private lineClear(a: Actor, o: Actor) {
    return sweepBlocked(a.x, a.airY + 1.3, a.z, o.x, o.airY + 1.15, o.z) == null
  }

  private routePoint(x: number, z: number) {
    let best = { x: this.zone.x, z: this.zone.z }
    let score = 1e9
    for (const list of Object.values(BELLHOLLOW_EXITS)) {
      for (const spot of list) {
        const d = dist(x, z, spot.x, spot.z)
        if (d > 2 && d < score) {
          score = d
          best = spot
        }
      }
    }
    return best
  }

  private loadoutSite(x: number, z: number) {
    if (this.mode === 'duel') return null
    const open = (spot: { x: number; z: number }) => {
      const y = groundY(spot.x, spot.z)
      return !shotBlocked(spot.x, y + 1.1, spot.z)
    }
    const inside = BELLHOLLOW_LOADOUTS.filter((s) => open(s) && dist(s.x, s.z, this.zone.x, this.zone.z) < this.zone.radius - 8)
    if (inside.length) return inside.slice().sort((a, b) => dist(a.x, a.z, x, z) - dist(b.x, b.z, x, z))[0]
    for (let ring = 0; ring < 8; ring++) {
      const radius = 4 + ring * 3
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2
        const spot = { x: this.zone.x + Math.sin(ang) * radius, z: this.zone.z + Math.cos(ang) * radius }
        if (open(spot)) return { id: 'clear', ...spot }
      }
    }
    return { id: 'center', x: this.zone.x, z: this.zone.z }
  }

  private keepLoadoutInside() {
    const node = this.loot.find((l) => l.defId === 'loadout-drop' && !l.taken)
    if (!node) return
    if (dist(node.x, node.z, this.zone.x, this.zone.z) <= this.zone.radius - 6) return
    const next = this.loadoutSite(this.zone.x, this.zone.z)
    if (!next) return
    node.x = next.x
    node.z = next.z
    this.toast('The satchel moved with the veil.')
  }

  private inZone(a: Actor) {
    return dist(a.x, a.z, this.zone.x, this.zone.z) <= this.zone.radius
  }

  private thinkBot(a: Actor) {
    if (a.isPlayer || !a.alive) return
    const zSafe = this.zone.radius - 4
    const inStorm = dist(a.x, a.z, this.zone.x, this.zone.z) > zSafe
    let nearest: Actor | null = null
    let nd = 16
    for (const o of this.actors) {
      if (!o.alive || o.teamId === a.teamId) continue
      const d0 = dist(a.x, a.z, o.x, o.z)
      const hidden = o.kit && this.time < o.kit.invisibleUntil && this.time >= o.kit.revealUntil && d0 > 4.5
      if (hidden) continue
      const d = dist(a.x, a.z, o.x, o.z)
      if (d < nd) {
        nd = d
        nearest = o
      }
    }
    let loot: LootNode | null = null
    let ld = 14
    for (const l of this.loot) {
      if (l.taken) continue
      const d = dist(a.x, a.z, l.x, l.z)
      if (d < ld) {
        ld = d
        loot = l
      }
    }
    let ally: Actor | null = null
    let ad = 14
    for (const o of this.actors) {
      if (o.id === a.id || o.teamId !== a.teamId || !o.kit) continue
      if (o.alive && o.hp > o.maxHp * 0.45) continue
      const d = dist(a.x, a.z, o.x, o.z)
      if (d < ad) {
        ad = d
        ally = o
      }
    }
    if (inStorm) {
      a.ai.kind = 'zone'
      a.ai.tx = this.zone.x
      a.ai.tz = this.zone.z
    } else if (ally && ad < 12 && (!nearest || nd > 8)) {
      a.ai.kind = 'support'
      a.ai.tx = ally.x
      a.ai.tz = ally.z
      if (!ally.alive && ally.kit && ally.kit.downedUntil > this.time && ad < 2.2 && a.kit && !a.kit.channel) {
        a.kit.channel = { kind: 'revive', until: this.time + BALANCE.revive.duration, x: a.x, z: a.z, targetId: ally.id }
      }
    } else if (nearest && nd < 13 && this.lineClear(a, nearest)) {
      a.ai.kind = 'fight'
      a.ai.tx = nearest.x
      a.ai.tz = nearest.z
    } else if (loot) {
      a.ai.kind = 'loot'
      a.ai.tx = loot.x
      a.ai.tz = loot.z
    } else {
      a.ai.kind = 'wander'
      a.ai.tx = this.zone.x + rand(-18, 18)
      a.ai.tz = this.zone.z + rand(-18, 18)
    }

    if (loot && ld < 1.8) this.pickup(a, loot)

    if (this.mode === 'duel' && nearest) {
      a.ai.kind = 'fight'
      a.yaw = Math.atan2(nearest.x - a.x, nearest.z - a.z)
      const desired = 8.2
      if (nd < desired) {
        const ang = Math.atan2(a.x - nearest.x, a.z - nearest.z)
        a.ai.tx = nearest.x + Math.sin(ang) * desired
        a.ai.tz = nearest.z + Math.cos(ang) * desired
      } else {
        a.ai.tx = nearest.x
        a.ai.tz = nearest.z
      }
    }

    const reach = this.mode === 'duel' ? 18 : 12
    const clearShot = nearest ? this.lineClear(a, nearest) : false
    if (nearest && nd < reach && clearShot && Math.random() < (this.mode === 'duel' ? 0.82 : 0.55)) {
      a.yaw = Math.atan2(nearest.x - a.x, nearest.z - a.z)
      if (this.mode === 'duel') {
        if (nd < 5 && Math.random() < 0.16) this.dodge(a)
        if (Math.random() < 0.1) this.jump(a)
        a.ducking = Math.random() < 0.1
        a.blocking = Math.random() < 0.22
      } else if (nd < 4 && Math.random() < 0.2) this.dodge(a)
      if (a.hp < a.maxHp * 0.35 && Math.random() < 0.25) {
        const heal = a.spells.map((s) => SPELL_BY_ID[s]).find((s) => s.kind === 'heal' || s.kind === 'buff')
        if (heal) this.cast(a, heal)
        else a.blocking = Math.random() < 0.5
      } else if (Math.random() < 0.45) {
        const off = a.spells.map((s) => SPELL_BY_ID[s]).filter((s) => s.kind !== 'shield')
        const s = pick(off)
        if (s && (a.cds[s.id] ?? 0) <= 0) this.cast(a, s)
        else this.lightAttack(a)
      } else if (Math.random() < 0.22) this.heavyAttack(a)
      else this.lightAttack(a)
    }
  }

  private moveActor(a: Actor, wishX: number, wishZ: number, dt: number, sprint: boolean, turn = true, pace = 1) {
    if (!a.alive) return
    if (this.time < a.rootUntil) return
    const arch = ARCHETYPE_BY_ID[a.archetypeId]
    let spd = 7.2 + arch.stats.mobility * 0.028
    if (a.kit) {
      const temp = Math.max(
        this.time < a.kit.hasteUntil ? BALANCE.supplies.haste.bonus : 0,
        this.time < a.kit.escapeUntil ? 0.1 : 0,
        this.time < a.speedUntil ? 0.35 : 0,
      )
      spd = 7.2 * (1 + a.kit.gearSpeed / 100) * (1 + temp)
    }
    if (sprint && a.stamina > 2) {
      spd *= 1.45
      a.stamina -= 16 * dt
    } else if (a.isPlayer && this.walking) spd *= 0.42
    if (this.time < a.slowUntil || (a.kit && this.time < a.kit.slowUntil)) {
      spd *= a.kit && this.time < a.kit.slowUntil ? 1 - a.kit.slowPct : 0.55
    }
    if (this.time < a.speedUntil) spd *= 1.35
    if (a.blocking) spd *= 0.55
    if (a.ducking) spd *= 0.52
    if (a.isPlayer && this.aiming) spd *= 0.62
    if (inWater(a.x, a.z)) spd *= 0.65
    spd *= Math.min(1, Math.max(0, pace))
    const len = Math.hypot(wishX, wishZ)
    if (len > 0.05) {
      wishX /= len
      wishZ /= len
      if (turn && !a.blocking) a.yaw = Math.atan2(wishX, wishZ)
      else if (!turn && a.isPlayer && !a.blocking) this.turnToward(a, wishX, wishZ, dt, 32)
      const n = collide(a.x + wishX * spd * dt, a.z + wishZ * spd * dt, BALANCE.body.radius, a.airY, a.x, a.z, a.ducking ? BALANCE.body.crouch : BALANCE.body.stand)
      a.x = n.x
      a.z = n.z
      a.speed = spd
    } else {
      a.speed = 0
    }
    const locked =
      this.time < a.actionUntil &&
      (a.action === 'cast' ||
        a.action === 'combo' ||
        a.action === 'jump' ||
        a.action === 'hitHigh' ||
        a.action === 'hitLow' ||
        a.action === 'hitHeavy' ||
        a.action === 'dodge' ||
        a.action === 'dead')
    if (!a.alive) a.action = 'dead'
    else if (locked) {
      /* hold posed action */
    } else if (a.ducking) a.action = 'duck'
    else if (a.airY > 0.12) a.action = 'jump'
    else if (this.time < a.dodgeUntil) a.action = 'dodge'
    else if (a.blocking) a.action = 'block'
    else if (a.speed > 9.5) a.action = 'run'
    else if (a.speed > 0.6) a.action = 'walk'
    else a.action = 'idle'
  }

  /** PlayStation layout from Hogwarts Legacy. Face buttons change while R2 is held. */
  debugPad: { axes: number[]; buttons: { pressed: boolean }[] } | null = null
  /** Keyboard play leaves the pad alone, including a stick that is resting off centre. */
  usePad = true
  invertY = false
  gadget: 'trap' | 'spore' | 'veil' = 'trap'
  glimmerUntil = 0
  glimmerAt = 0
  private glimmerReady = 0
  private r2DownAt = -1
  private spellSet = false
  private itemDownAt = -1

  private readPad() {
    const pad = this.usePad ? this.connectedPad() : null
    if (!pad) {
      this.moveStickX = 0
      this.moveStickY = 0
      this.lookStickX = 0
      this.lookStickY = 0
      this.rmbPad = false
      this.aiming = false
      if (this.padSeen) {
        this.padPrev = []
        this.padSeen = false
      }
      return
    }
    const dead = (v: number) => (Math.abs(v) < 0.18 ? 0 : v)
    this.moveStickX = dead(pad.axes[0] ?? 0)
    this.moveStickY = dead(pad.axes[1] ?? 0)
    this.lookStickX = dead(pad.axes[2] ?? 0)
    this.lookStickY = dead(pad.axes[3] ?? 0)
    const down = Array.from({ length: 18 }, (_, i) => Boolean(pad.buttons[i]?.pressed))
    if (!this.padSeen) {
      this.padPrev = down
      this.padSeen = true
      return
    }
    const pressed = (i: number) => down[i] && !this.padPrev[i]
    const released = (i: number) => !down[i] && this.padPrev[i]
    const b = this.padBinds
    this.padAim = down[b.aim]
    if (pressed(b.basicCast)) this.r2DownAt = this.time
    if (down[b.basicCast] && this.r2DownAt >= 0 && this.time - this.r2DownAt > 0.16) this.spellSet = true
    if (released(b.basicCast)) {
      if (!this.spellSet) this.castBasic()
      this.spellSet = false
      this.r2DownAt = -1
      this.releasePlayerCast()
    }
    if (this.spellSet) {
      this.rmbPad = false
      this.jumpHeld = false
      if (pressed(b.jump)) this.castSlot(0)
      if (pressed(b.protego)) this.castSlot(1)
      if (pressed(b.interact)) this.castSlot(2)
      if (pressed(b.dodge)) this.castSlot(3)
    } else {
      if (pressed(b.jump)) {
        this.jumpHeld = true
        this.jump(this.player)
      }
      if (released(b.jump)) this.jumpHeld = false
      if (pressed(b.dodge)) this.dodge(this.player)
      if (pressed(b.interact)) this.tryInteract()
      this.rmbPad = down[b.protego]
    }
    if (down[b.sprint]) {
      if (!this.sprintHeld) {
        this.crouching = false
        this.crouchBlend = 0
        this.sprintSuppressed = false
      }
      this.sprintHeld = true
    } else this.sprintHeld = false
    if (pressed(b.item)) this.itemDownAt = this.time
    if (released(b.item)) {
      if (this.time - this.itemDownAt < 0.28) this.useItem()
      else this.cycleItem()
      this.itemDownAt = -1
    }
    if (pressed(b.heal)) this.usePotion()
    if (pressed(b.shield)) this.useShieldPotion()
    if (pressed(b.revelio)) this.glimmer()
    if (pressed(b.reload)) this.requestReload()
    if (pressed(b.wandSwitch)) this.switchWand()
    this.padPrev = down
  }

  private turnToward(a: Actor, x: number, z: number, dt: number, rate: number) {
    const want = Math.atan2(x, z)
    let delta = want - a.yaw
    while (delta > Math.PI) delta -= Math.PI * 2
    while (delta < -Math.PI) delta += Math.PI * 2
    const step = Math.min(Math.abs(delta), dt * rate)
    a.yaw += Math.sign(delta) * step
  }

  private connectedPad() {
    if (this.debugPad) return this.debugPad
    return readGamepad()
  }

  private pullLock() {
    const p = this.player
    let best: Actor | null = null
    let nd = 30
    for (const o of this.actors) {
      if (!o.alive || o.id === p.id || o.teamId === p.teamId) continue
      const d = dist(p.x, p.z, o.x, o.z)
      if (d < nd) {
        nd = d
        best = o
      }
    }
    if (!best) return
    const want = Math.atan2(best.x - p.x, best.z - p.z)
    let delta = want - this.cameraYaw
    while (delta > Math.PI) delta -= Math.PI * 2
    while (delta < -Math.PI) delta += Math.PI * 2
    this.cameraYaw += delta * 0.2
  }

  step(dt: number) {
    if (this.ended || this.simPaused) return
    const frame = clamp(dt, 0, 0.05)
    this.applyLook(frame)
    this.readPad()
    this.accum += frame
    const h = 1 / 60
    let n = 0
    while (this.accum >= h - 1e-8 && n < 6) {
      this.accum -= h
      this.simulate(h)
      n++
    }
    if (n === 0 && this.accum > 0) {
      const rest = this.accum
      this.accum = 0
      this.simulate(rest)
    }
  }

  private applyLook(dt: number) {
    const limit = (BALANCE.look.pitch * Math.PI) / 180
    const lookY = this.invertY ? -this.lookStickY : this.lookStickY
    this.cameraYaw -= this.mouseDx * BALANCE.look.yawPerPx + this.lookStickX * 2.5 * dt
    this.cameraPitch = clamp(this.cameraPitch - this.mouseDy * 0.002 - lookY * 2.1 * dt, -limit, limit)
    this.mouseDx = 0
    this.mouseDy = 0
    if (this.lockOn) this.pullLock()
  }

  private simulate(dt: number) {
    this.time += dt
    tickCounterLid(dt)
    const cues = tickDoors(
      dt,
      this.actors.map((actor) => ({
        x: actor.x,
        z: actor.z,
        feet: actor.airY,
        body: actor.ducking ? BALANCE.body.crouch : BALANCE.body.stand,
        r: BALANCE.body.radius,
        alive: actor.alive,
      })),
    )
    const listener = { x: this.player.x, z: this.player.z, yaw: this.cameraYaw }
    for (const cue of cues) sfx.door(cue.x, cue.z, listener, cue.kind)
    this.updateZone(dt)

    const p = this.player
    p.ducking = this.crouchBlend > 0.45
    const guard = this.held('protego') || this.rmbPad
    if (guard && !this.guarding) {
      this.guarding = true
      this.raiseWard()
      this.playDefense()
    } else if (!guard && this.guarding) this.lowerWard()
    if (p.kit) {
      p.blocking = p.kit.wardAbsorb > 0 && this.time < p.wardUntil
      this.tickKit(p, dt)
    } else {
      p.blocking = guard && p.stamina > 4
      if (p.blocking) p.stamina -= 18 * dt
    }

    this.refreshWish()
    const pace = Math.min(1, Math.hypot(this.wishX, this.wishZ))
    this.aiming = this.held('aim') || this.padAim
    this.movePlayer(dt, pace)
    this.tickPlayerCombat(dt)

    for (const a of this.actors) {
      if (!a.isPlayer && a.kit && this.time < a.kit.liftUntil) {
        const goal = a.kit.liftBase + BALANCE.spells.skybind.lift
        a.airY += Math.sign(goal - a.airY) * Math.min(Math.abs(goal - a.airY), 6 * dt)
        a.vy = 0
      } else if (!a.isPlayer) {
        a.vy -= 18 * dt
        a.airY += a.vy * dt
        const ground = floorAt(a.x, a.z, a.airY)
        if (a.airY <= ground) {
          a.airY = ground
          a.vy = 0
        }
      }
      if (!a.alive) continue
      if (!a.isPlayer) a.attackCd = Math.max(0, a.attackCd - dt)
      for (const k of Object.keys(a.cds)) a.cds[k] = Math.max(0, a.cds[k] - dt)
      a.stamina = Math.min(a.maxStamina, a.stamina + (a.blocking ? 4 : 18) * dt)
      if (this.time < a.shockUntil) a.stamina = Math.min(a.stamina, a.maxStamina * 0.7)
      this.firePendingCast(a)
      if (!this.inZone(a)) {
        const storm = this.zone.dps * dt
        a.hp -= storm
        if (a.isPlayer) this.prompt = 'Return to the Veil'
        if (a.hp <= 0) {
          a.hp = 0
          a.alive = false
          this.dropCarried(a)
          this.toast(`${a.name} was claimed by the Veil`)
          this.checkEnd()
        }
      }
      if (!a.isPlayer) {
        if (this.sandbox) {
          a.blocking = false
          a.speed = 0
          if (!a.alive && this.time >= a.actionUntil) {
            a.alive = true
            a.hp = a.maxHp
            a.x = 0
            a.z = 42
            a.airY = groundY(0, 42)
            a.vy = 0
            a.action = 'idle'
            a.actionUntil = 0
          } else if (a.alive && this.time >= a.actionUntil) {
            a.yaw = Math.atan2(this.player.x - a.x, this.player.z - a.z)
            a.action = 'idle'
          }
          continue
        }
        if (this.mode === 'duel' && this.time < 1.6) {
          a.action = 'idle'
          a.speed = 0
        } else {
          a.ai.think -= dt
          if (a.ai.think <= 0) {
            a.ai.think = this.mode === 'duel' ? rand(0.38, 0.7) : rand(0.25, 0.7)
            this.thinkBot(a)
          }
          const dx = a.ai.tx - a.x
          const dz = a.ai.tz - a.z
          const before = Math.hypot(a.x - a.ai.sx, a.z - a.ai.sz)
          this.moveActor(a, dx, dz, dt, a.ai.kind === 'zone' || a.ai.kind === 'fight')
          const moved = Math.hypot(a.x - a.ai.sx, a.z - a.ai.sz)
          const ahead = doorOnPath(a.x, a.z, a.ai.tx, a.ai.tz)
          if (ahead && !doorIsOpen(ahead)) {
            requestOpen(ahead.spec.id)
            a.ai.stuck = 0
          } else if (moved < 0.05 && before < 0.12) {
            a.ai.stuck += 1
            if (a.ai.stuck >= 3) {
              const door = this.routePoint(a.x, a.z)
              a.ai.tx = door.x + (Math.random() - 0.5) * 2
              a.ai.tz = door.z + (Math.random() - 0.5) * 2
              a.ai.stuck = 0
            }
          } else a.ai.stuck = 0
          a.ai.sx = a.x
          a.ai.sz = a.z
        }
      }
    }

    for (const pr of this.projectiles) this.advanceProjectile(pr, dt)
    for (const pjt of this.projectiles) {
      if (pjt.life <= 0) this.impacts.push({ id: `i-${this.pid++}`, x: pjt.x, y: pjt.y, z: pjt.z, color: pjt.color, life: 0.32 })
    }
    this.projectiles = this.projectiles.filter((pjt) => pjt.life > 0)
    this.impacts = this.impacts.filter((im) => {
      im.life -= dt
      return im.life > 0
    })

    for (const tr of this.traps) {
      tr.life -= dt
      for (const t of this.actors) {
        if (!t.alive || t.teamId === tr.teamId) continue
        if (dist(t.x, t.z, tr.x, tr.z) < 1.5) {
          const owner = this.actors.find((a) => a.id === tr.ownerId) ?? this.player
          if (tr.defId === 'snare-trap') {
            if (t.kit && this.time >= (t.kit.cleanseUntil)) {
              t.kit.slowUntil = this.time + BALANCE.supplies.snare.duration
              t.kit.slowPct = BALANCE.supplies.snare.slow
            } else t.slowUntil = this.time + BALANCE.supplies.snare.duration
            if (owner.isPlayer) this.toast('Snare triggered')
          } else if (tr.defId === 'blast-trap') {
            this.strikes.push({
              id: `st-${this.pid++}`,
              x: tr.x,
              z: tr.z,
              at: this.time + BALANCE.supplies.blast.warn,
              ownerId: tr.ownerId,
              spellId: 'blast-trap',
            })
            this.float(tr.x, tr.z, '!', '#ffb347')
          } else if (tr.defId === 'cinder-mine') this.hurt(t, 38, owner, 'fire', 0.2)
          else if (tr.defId === 'binding-snare') {
            t.rootUntil = this.time + 2
            this.hurt(t, 10, owner, 'force', 1)
          } else if (tr.defId === 'rimebloom') {
            t.slowUntil = this.time + 4
            this.hurt(t, 12, owner, 'ice', 0.5)
          }
          tr.life = 0
          if (LOOT_BY_ID[tr.defId]) this.toast(`${LOOT_BY_ID[tr.defId].name} sprung`)
        }
      }
    }
    this.traps = this.traps.filter((t) => t.life > 0)
    for (const s of this.strikes) {
      if (this.time < s.at) continue
      const owner = this.actors.find((a) => a.id === s.ownerId)
      s.at = Infinity
      if (!owner) continue
      const radius = s.spellId === 'blast-trap' ? BALANCE.supplies.blast.radius : BALANCE.spells.downfall.radius
      const amount = s.spellId === 'blast-trap' ? BALANCE.supplies.blast.damage : BALANCE.spells.downfall.damage
      for (const t of this.actors) {
        if (!t.alive || t.teamId === owner.teamId || dist(t.x, t.z, s.x, s.z) > radius) continue
        let dmg = amount
        if (s.spellId === 'downfall' && t.kit && this.time < t.kit.liftUntil) {
          dmg += BALANCE.spells.downfall.slam
          t.kit.liftUntil = 0
        }
        if (s.spellId === 'downfall' && t.pendingCast && !t.pendingCast.fired) t.pendingCast = null
        this.hurt(t, dmg, owner, s.spellId === 'blast-trap' ? 'fire' : 'force', 0.3)
      }
    }
    this.strikes = this.strikes.filter((s) => s.at !== Infinity)
    this.clouds = this.clouds.filter((c) => this.time < c.until)

    this.floats = this.floats.filter((f) => {
      f.life -= dt
      f.y += dt * 1.4
      return f.life > 0
    })
    this.toasts = this.toasts.filter((t) => {
      t.life -= dt
      return t.life > 0
    })

    this.prompt = ''
    this.interact = null
    if (p.alive) {
      if (!this.inZone(p)) this.prompt = 'Outside the Veil — take cover'
      const key = this.controlLabel(this.padBinds.interact, this.bindings.interact)
      let lootLabel = ''
      let lootD = 2.5
      for (const l of this.loot) {
        if (l.taken) continue
        const d = dist(p.x, p.z, l.x, l.z)
        if (d < lootD) {
          lootD = d
          lootLabel = l.defId === 'loadout-drop' ? 'Collect your loadout' : `Gather ${this.lootLabel(l.defId)}`
        }
      }
      let stationLabel = ''
      for (const s of this.places) {
        if (dist(p.x, p.z, s.x, s.z) < 3.4) stationLabel = this.station ? 'Close station' : s.name
      }
      let reviveLabel = ''
      for (const mate of this.actors) {
        if (mate.alive || mate.teamId !== p.teamId || !mate.kit || mate.kit.downedUntil <= this.time) continue
        if (dist(p.x, p.z, mate.x, mate.z) < 2.4) reviveLabel = `Revive ${mate.name}`
      }
      const door = this.aimedDoor()
      if (stationLabel) this.interact = `${key}  ${stationLabel}`
      if (lootLabel) this.interact = `${key}  ${lootLabel}`
      if (door) {
        const closing = Math.abs(door.target - door.spec.open) <= Math.abs(door.target - door.spec.closed)
        this.interact = `${key}  ${closing ? 'Close door' : 'Open door'}`
      } else if (nearCounterLid(p.x, p.z)) {
        this.interact = `${key}  ${counterLidOpen() ? 'Close counter' : 'Open counter'}`
      }
      if (lootLabel && lootD < 1.15) this.interact = `${key}  ${lootLabel}`
      if (reviveLabel) this.interact = `${key}  ${reviveLabel}`
      if (p.kit) {
        const sense = effectMag(p.kit, 'trapDetect')
        if (sense > 0) {
          const trap = this.traps.find((t) => t.life > 0 && t.teamId !== p.teamId && dist(p.x, p.z, t.x, t.z) <= sense)
          if (trap) this.prompt = 'A trap is close'
        }
        const allyTrap = this.traps.find((t) => t.life > 0 && t.teamId === p.teamId && dist(p.x, p.z, t.x, t.z) < 3)
        if (allyTrap && allyTrap.ownerId !== p.id) this.interact = 'Ally trap'
        const own = this.traps.filter((t) => t.life > 0 && t.ownerId === p.id).length
        if (own >= BALANCE.supplies.maxTraps && allyTrap?.ownerId === p.id) {
          this.interact = `${this.controlLabel(this.padBinds.item, this.bindings.item)}  Remove your trap`
        }
      }
    }

  }

  private checkEnd() {
    if (this.ended || this.sandbox) return
    const living = this.actors.filter((a) => a.alive)
    const teams = new Set(living.map((a) => a.teamId))
    if (this.mode === 'duel') {
      if (!this.player.alive) {
        this.finish(false, 'Beaten', 'The rival holds the Circle.')
        return
      }
      if (living.length === 1 && living[0].id === 'player') {
        this.finish(true, 'Circle held', `${this.player.name} stands. The rival is down.`)
      }
      return
    }
    const mine = this.player.teamId
    const teamUp = this.actors.some((a) => a.alive && a.teamId === mine)
    const bleeding = !this.player.alive && !!this.player.kit && this.player.kit.downedUntil > this.time
    if (bleeding && teamUp) return
    if (!teamUp) {
      this.finish(false, 'Fallen', `${this.player.name} was undone in Bellhollow.`)
      return
    }
    if (teams.size <= 1) {
      const win = teams.has(this.player.teamId) || teams.size === 0
      const house = teamLook(this.player.teamId).name
      this.finish(
        win,
        win ? `${house} stands` : 'The Veil claims the rest',
        win
          ? `${house} holds the courtyard. ${this.player.kills} rivals felled.`
          : `No ally of ${house} remains.`,
      )
    }
  }

  private lootLabel(id: string) {
    return GEAR_BY_ID[id]?.name ?? catalogOf(id)?.name ?? LOOT_BY_ID[id]?.name ?? id.replaceAll('-', ' ')
  }

  private finish(won: boolean, title: string, detail: string) {
    this.ended = true
    this.won = won
    this.endTitle = title
    this.endDetail = detail
    if (won && this.player.kit) this.player.kit.participated = true
    if (this.mode === 'duel') this.placement = won ? 1 : 2
    else if (won) this.placement = 1
    else {
      const living = new Set(this.actors.filter((a) => a.alive).map((a) => a.teamId))
      living.delete(this.player.teamId)
      this.placement = Math.min(4, living.size + 1)
    }
  }

  private refreshWish() {
    const yaw = this.cameraYaw
    const f = (this.held('forward') ? 1 : 0) + (this.held('back') ? -1 : 0) - this.moveStickY
    const r = (this.held('right') ? 1 : 0) + (this.held('left') ? -1 : 0) + this.moveStickX
    const fx = Math.sin(yaw)
    const fz = Math.cos(yaw)
    // Screen-right from the same yaw the camera uses. The opposite vector strafed A and D backwards.
    const rx = -Math.cos(yaw)
    const rz = Math.sin(yaw)
    this.wishX = fx * f + rx * r
    this.wishZ = fz * f + rz * r
  }

  private movePlayer(dt: number, pace: number) {
    const p = this.player
    if (!p.alive) {
      this.clock = clearCombat(this.clock)
      return
    }
    if (this.rollRecover > 0) this.rollRecover = Math.max(0, this.rollRecover - dt)
    if (this.sprintExit > 0) this.sprintExit = Math.max(0, this.sprintExit - dt)
    if (this.mantle) {
      this.advanceMantle(dt)
      return
    }
    if (this.rollArm >= 0) {
      this.rollArm -= dt
      this.refreshWish()
      if (Math.hypot(this.wishX, this.wishZ) > 0.2 || this.rollArm <= 0) {
        this.rollArm = -1
        this.startRoll()
      }
    }
    const lifted = p.kit && this.time < p.kit.liftUntil
    const ground = floorAt(p.x, p.z, p.airY)
    if (lifted && p.kit) {
      const goal = p.kit.liftBase + BALANCE.spells.skybind.lift
      p.airY += Math.sign(goal - p.airY) * Math.min(Math.abs(goal - p.airY), 6 * dt)
      p.vy = 0
    } else if (p.jumpWind > 0) {
      p.jumpWind = Math.max(0, p.jumpWind - dt)
      p.airY = ground
      p.vy = 0
      p.action = 'jump'
      if (p.jumpWind === 0) {
        p.vy = jumpSpeed()
        if (!this.jumpHeld) p.vy = Math.min(p.vy, 4.2)
        this.airborne = true
        this.airStart = this.time
        this.fallPeak = p.airY
        if (this.onLedge) this.leftLedge = true
        this.takeoffY = ground
        this.measures.apex = 0
      }
    } else {
      const fall = p.vy < 0 ? 1.35 : 1
      p.vy -= BALANCE.jump.gravity * fall * dt
      p.airY += p.vy * dt
      if (!this.jumpHeld && p.vy > 2.2) p.vy = 2.2
      if (p.airY <= ground) {
        const fell = this.airborne
        const drop = this.fallPeak - ground
        if (this.airborne) this.measures.airTime = this.time - this.airStart
        p.airY = ground
        p.vy = 0
        this.airborne = false
        this.coyote = BALANCE.jump.coyote
        this.onLedge = ground > terrainAt(p.x, p.z) + 0.45
        if (ground <= terrainAt(p.x, p.z) + 0.35) this.leftLedge = false
        if (fell) this.resolveFall(p, drop)
      } else {
        this.coyote = Math.max(0, this.coyote - dt)
        const wasAir = this.airborne
        if (!wasAir) {
          this.airborne = true
          this.airStart = this.time
          this.fallPeak = p.airY
          this.takeoffY = ground
          this.measures.apex = 0
          if (this.onLedge) this.leftLedge = true
          if (p.vy > 0) this.beginAction(p, 'jump', (2 * jumpSpeed()) / BALANCE.jump.gravity)
        }
        this.fallPeak = Math.max(this.fallPeak, p.airY)
        this.measures.apex = Math.max(this.measures.apex, p.airY - this.takeoffY)
      }
    }
    if (!p.alive) return
    if (!this.jumpHeld) this.jumpLatched = false
    if (this.jumpBuffer > 0) this.jumpBuffer = Math.max(0, this.jumpBuffer - dt)
    const grounded = p.airY <= floorAt(p.x, p.z, p.airY) + 0.02
    if (this.jumpBuffer > 0 && !this.jumpLatched && (grounded || this.coyote > 0) && this.rollT <= 0 && !this.mantle && p.jumpWind <= 0) {
      p.jumpWind = BALANCE.jump.takeoffBlend
      p.airY = floorAt(p.x, p.z, p.airY)
      p.vy = 0
      this.jumpLatched = true
      this.jumpBuffer = 0
      this.coyote = 0
      this.beginAction(p, 'jump', BALANCE.jump.takeoffBlend + (2 * jumpSpeed()) / BALANCE.jump.gravity)
    }
    const crouchTarget = this.crouching ? 1 : 0
    if (crouchTarget === 0 && !this.headroom(p.x, p.z)) this.crouching = true
    const blend = dt / Math.max(0.05, BALANCE.move.crouchBlend)
    this.crouchBlend = crouchTarget > this.crouchBlend ? Math.min(1, this.crouchBlend + blend) : Math.max(0, this.crouchBlend - blend)
    if (this.rollT > 0) {
      const speed = BALANCE.roll.distance / BALANCE.roll.duration
      const next = collide(p.x + this.rollX * speed * dt, p.z + this.rollZ * speed * dt, BALANCE.body.radius, p.airY, p.x, p.z, BALANCE.body.crouch)
      this.rollTravel += Math.hypot(next.x - p.x, next.z - p.z)
      p.x = next.x
      p.z = next.z
      this.rollT = Math.max(0, this.rollT - dt)
      if (this.rollT === 0) this.rollRecover = BALANCE.roll.recovery
      p.speed = speed
      p.vy = 0
      p.airY = floorAt(p.x, p.z, p.airY)
      if (p.rollDir === 'left') p.yaw = this.cameraYaw + Math.PI / 2
      else if (p.rollDir === 'right') p.yaw = this.cameraYaw - Math.PI / 2
      else p.yaw = this.cameraYaw
      this.measures.speed = speed
      this.measures.roll = this.rollTravel
      p.action = 'dodge'
      return
    }
    if (this.mapOpen) {
      this.velX = 0
      this.velZ = 0
      p.speed = 0
      this.measures.speed = 0
      return
    }
    const forward = Math.max(-1, Math.min(1, (this.held('forward') ? 1 : 0) + (this.held('back') ? -1 : 0) - this.moveStickY))
    const strafe = Math.max(-1, Math.min(1, (this.held('right') ? 1 : 0) + (this.held('left') ? -1 : 0) + this.moveStickX))
    const sprintRequest = !this.sprintSuppressed && (this.sprintHeld || this.held('sprint')) && this.sprintExit <= 0 && !this.aiming && this.clock.charge == null
    const sprinting = sprintRequest && !this.crouching
    const stance: Stance = this.crouching ? 'crouch' : this.aiming ? 'aim' : sprinting ? 'sprint' : 'walk'
    const wish = targetVelocity(forward, strafe, stance, this.clock.charge != null)
    const scaled = Math.min(1, pace)
    const yaw = this.cameraYaw
    const fx = Math.sin(yaw)
    const fz = Math.cos(yaw)
    const rx = -Math.cos(yaw)
    const rz = Math.sin(yaw)
    const wet = inWater(p.x, p.z) ? 0.65 : 1
    const tx = (fx * wish.x + rx * wish.z) * scaled * wet
    const tz = (fz * wish.x + rz * wish.z) * scaled * wet
    const next = integrateVelocity(this.velX, this.velZ, tx, tz, dt, grounded)
    this.velX = next.vx
    this.velZ = next.vz
    if (p.action === 'land' && this.time < p.actionUntil) {
      const hard = p.actionUntil - p.actionStart >= 0.4
      this.velX *= hard ? 0.35 : 0.7
      this.velZ *= hard ? 0.35 : 0.7
    }
    const moved = collide(p.x + this.velX * dt, p.z + this.velZ * dt, BALANCE.body.radius, p.airY, p.x, p.z, stanceBody(this.crouchBlend))
    const label = blockLabel(lastBlocker())
    if (label !== 'clear') {
      this.blockNote = label
      this.blockHold = this.time + 2
    } else if (this.time >= this.blockHold) this.blockNote = 'clear'
    if (Math.hypot(moved.x - (p.x + this.velX * dt), moved.z - (p.z + this.velZ * dt)) > 0.02) {
      this.velX *= 0.2
      this.velZ *= 0.2
    }
    p.x = moved.x
    p.z = moved.z
    p.speed = Math.hypot(this.velX, this.velZ)
    this.measures.speed = p.speed
    if (Math.hypot(this.wishX, this.wishZ) > 0.2) this.turnToward(p, this.wishX, this.wishZ, dt, feetRate())
    else this.turnToward(p, fx, fz, dt, feetRate())
    if (p.airY > floorAt(p.x, p.z, p.airY) + 0.2 || p.speed > 1.1) this.tryMantle()
    const gesturing = (p.action === 'cast' || p.action === 'combo') && this.time < p.actionUntil
    const climbing = p.action === 'climb' && this.time < p.actionUntil
    if (climbing) p.action = 'climb'
    else if (p.jumpWind > 0) p.action = 'jump'
    else if (gesturing || this.clock.windup || this.clock.charge) p.action = 'cast'
    else if (p.airY > floorAt(p.x, p.z, p.airY) + 0.12) p.action = 'jump'
    else if (p.action === 'land' && this.time < p.actionUntil) p.action = 'land'
    else if (this.crouching && this.crouchBlend > 0.45) p.action = 'duck'
    else if (p.blocking) p.action = 'block'
    else if (p.speed > BALANCE.move.walk + 0.4) p.action = 'run'
    else if (p.speed > 0.4) p.action = 'walk'
    else p.action = 'idle'
  }

  /** Standing needs the full capsule under the next solid underside. */
  private headroom(x: number, z: number) {
    const feet = floorAt(x, z, this.player.airY)
    return headClearance(x, z, BALANCE.body.radius, feet) >= BALANCE.body.stand - 0.05
  }

  private queueRoll() {
    const p = this.player
    if (!p.alive || p.airY > floorAt(p.x, p.z, p.airY) + 0.08 || this.time < this.rollReady || this.rollT > 0 || this.rollArm >= 0) return
    this.refreshWish()
    if (Math.hypot(this.wishX, this.wishZ) > 0.2) this.startRoll()
    else this.rollArm = 0.09
  }

  private startRoll() {
    const p = this.player
    this.refreshWish()
    if (!p.alive || p.airY > floorAt(p.x, p.z, p.airY) + 0.08 || this.time < this.rollReady || this.rollT > 0) return
    p.jumpWind = 0
    const len = Math.hypot(this.wishX, this.wishZ)
    if (len > 0.2) {
      this.rollX = this.wishX / len
      this.rollZ = this.wishZ / len
    } else {
      this.rollX = Math.sin(this.cameraYaw)
      this.rollZ = Math.cos(this.cameraYaw)
    }
    const fx = Math.sin(this.cameraYaw)
    const fz = Math.cos(this.cameraYaw)
    const rx = -Math.cos(this.cameraYaw)
    const rz = Math.sin(this.cameraYaw)
    const ahead = this.rollX * fx + this.rollZ * fz
    const aside = this.rollX * rx + this.rollZ * rz
    if (Math.abs(aside) > Math.abs(ahead) && Math.abs(aside) > 0.35) p.rollDir = aside > 0 ? 'right' : 'left'
    else p.rollDir = ahead < -0.35 ? 'back' : 'forward'
    p.yaw = this.cameraYaw
    p.vy = 0
    this.lateCasts = []
    this.rollT = BALANCE.roll.duration
    this.rollReady = this.time + BALANCE.roll.cooldown
    this.rollTravel = 0
    this.clock = { ...this.clock, rolling: true, windup: null, charge: null, auto: null }
    p.dodgeUntil = this.rollReady
    this.beginAction(p, 'dodge', BALANCE.roll.duration)
  }

  private tryMantle() {
    const p = this.player
    if (this.mantle || this.rollT > 0 || this.onLedge || this.leftLedge || p.vy < -0.05) return
    for (const c of worldSolids()) {
      if (!c.climb || c.h == null) continue
      const rise = c.h - terrainAt(c.x, c.z)
      const vault = rise <= 1.25 && rise > 0.4
      if (!vault && p.vy < 0.15) continue
      const hx = c.w / 2
      const hz = c.d / 2
      const cx = clamp(p.x, c.x - hx, c.x + hx)
      const cz = clamp(p.z, c.z - hz, c.z + hz)
      if (Math.hypot(p.x - cx, p.z - cz) > (vault ? 0.85 : 0.9)) continue
      if (vault) {
        if (p.airY > c.h - 0.2) continue
        const into = (c.x - p.x) * this.velX + (c.z - p.z) * this.velZ
        if (p.vy < 0.15 && into < 0.3 && p.speed < 1) continue
      } else if (p.airY + 1.55 < c.h - 0.02 || p.airY > c.h - 0.3) continue
      const toX = clamp(p.x, c.x - hx + 0.45, c.x + hx - 0.45)
      const toZ = clamp(p.z, c.z - hz + 0.45, c.z + hz - 0.45)
      const dur = vault ? 0.4 : 0.9
      const kind = vault ? 'vault' : 'high'
      this.mantle = { fromX: p.x, fromZ: p.z, fromY: p.airY, toX, toZ, toY: c.h, t: 0, dur, kind }
      p.climbKind = kind
      p.yaw = Math.atan2(c.x - p.x, c.z - p.z)
      p.vy = 0
      this.velX = 0
      this.velZ = 0
      this.beginAction(p, 'climb', dur)
      return
    }
  }

  private advanceMantle(dt: number) {
    const m = this.mantle
    const p = this.player
    if (!m) return
    m.t = Math.min(m.dur, m.t + dt)
    const u = m.t / m.dur
    // Stay outside the solid until the feet clear the top, then step onto it.
    const riseEnd = m.kind === 'high' ? 0.72 : 0.62
    let y = m.fromY
    let across = 0
    if (u < 0.28) y = m.fromY + (m.toY - m.fromY) * (u / 0.28) * 0.12
    else if (u < riseEnd) {
      const k = (u - 0.28) / (riseEnd - 0.28)
      y = m.fromY + (m.toY - m.fromY) * (0.12 + 0.88 * k)
    } else {
      y = m.toY
      across = (u - riseEnd) / (1 - riseEnd)
    }
    p.x = m.fromX + (m.toX - m.fromX) * across
    p.z = m.fromZ + (m.toZ - m.fromZ) * across
    p.airY = y
    p.vy = 0
    p.speed = 0
    p.action = 'climb'
    if (m.t >= m.dur) {
      p.x = m.toX
      p.z = m.toZ
      p.airY = m.toY
      this.mantle = null
      this.airborne = false
      this.onLedge = true
      this.leftLedge = false
      this.fallPeak = m.toY
    }
  }

  /** A short hop is silent. Taller drops play a heavier landing and then start taking health. */
  private resolveFall(p: Actor, drop: number) {
    if (drop < BALANCE.fall.landAt) return
    const hard = drop >= BALANCE.fall.hardAt
    const dur = hard ? 0.52 : drop >= 1.6 ? 0.3 : 0.16
    if (p.alive) this.beginAction(p, 'land', dur)
    this.velX *= hard ? 0.25 : 0.6
    this.velZ *= hard ? 0.25 : 0.6
    if (drop <= BALANCE.fall.safe || !p.alive) return
    const span = BALANCE.fall.lethal - BALANCE.fall.safe
    const t = Math.min(1, (drop - BALANCE.fall.safe) / span)
    const dmg = drop >= BALANCE.fall.lethal ? p.hp : Math.max(1, Math.round(p.maxHp * t))
    if (dmg <= 0) return
    p.hp = Math.max(0, p.hp - dmg)
    this.float(p.x, p.z, p.hp <= 0 ? 'fall' : `-${dmg}`, '#ffb4a8')
    if (p.hp <= 0) {
      p.hp = 0
      p.alive = false
      this.beginAction(p, 'dead', 2.2)
      this.toast(`${p.name} fell`)
      this.checkEnd()
    }
  }

  private playDefense() {
    const p = this.player
    const anim = (['spell1', 'spell2', 'spell3'] as const)[this.defenseFlick % 3]
    this.defenseFlick += 1
    p.castAnim = anim
    p.castStyle = ['spell1', 'spell2', 'spell3', 'levioso', 'descendo'].indexOf(anim)
    this.beginAction(p, 'cast', BALANCE.ward.duration)
  }

  private tickPlayerCombat(dt: number) {
    const p = this.player
    if (!p.alive) return
    this.clock.t = this.time - dt
    this.flushCasts()
    this.clock.rolling = this.rollT > 0 || this.rollRecover > 0
    if (this.queuedCast && this.sprintExit <= 0 && this.rollT <= 0) {
      const spec = this.queuedCast
      this.queuedCast = null
      const begun = beginCast(this.clock, spec)
      this.clock = begun.clock
      if (begun.release) this.commitRelease(begun.release)
      else if (begun.clock.windup || begun.clock.charge) this.showCast(spec)
    }
    const posing = !!(this.clock.windup || this.clock.charge)
    if (this.heldSpec && this.heldSpec.auto && this.clock.auto == null) this.requestPlayerCast(this.heldSpec)
    const step = advanceClock(this.clock, dt)
    this.clock = step.clock
    if (step.refilled > 0 && this.pattern !== 'default' && p.kit) {
      p.kit.reserves[this.pattern] = Math.max(0, p.kit.reserves[this.pattern] - step.refilled)
    }
    if (step.release) this.commitRelease(step.release)
    else if (!posing && (this.clock.windup || this.clock.charge)) {
      const spec = this.clock.windup?.spec ?? this.clock.charge?.spec
      if (spec) this.showCast(spec)
    }
    p.attackCd = Math.max(0, this.clock.ready - this.clock.t)
    for (const id of Object.keys(this.clock.cds)) p.cds[id] = this.clock.cds[id]
    this.barriers = this.barriers.filter((wall) => wall.hp > 0 && this.time < wall.until)
  }

  private requestPlayerCast(spec = this.selectedSpec()) {
    if (!spec || !this.player.alive) return
    if (!this.sprintSuppressed && (this.sprintHeld || this.held('sprint')) && this.sprintExit <= 0 && !this.crouching && !this.aiming) {
      this.sprintExit = BALANCE.move.sprintBlend
      this.queuedCast = spec
      return
    }
    if (spec.id === 'rift-step' || spec.id === 'gale-leap') this.clock = cancelReload(this.clock)
    const begun = beginCast(this.clock, spec)
    this.clock = begun.clock
    if (begun.release) this.commitRelease(begun.release)
    else if (begun.clock.windup || begun.clock.charge) this.showCast(spec)
  }

  private releasePlayerCast() {
    const charging = this.clock.charge != null
    const ended = releaseButton(this.clock)
    this.clock = ended.clock
    if (ended.release) this.commitRelease(ended.release)
    else if (charging) this.player.actionUntil = this.time
  }

  /** Play the wand gesture for this cast, timed to the shot. A running gesture is left alone unless the wand is firing automatically. */
  private showCast(spec: CastSpec, phase: 'start' | 'shot' = 'start') {
    const p = this.player
    const rapid = spec.attack && (spec.auto || spec.recovery <= 0.16)
    const playing = p.action === 'cast' && this.time < p.actionUntil - 0.03
    if (!rapid && playing) return
    const anim: CastAnim = castGesture(spec.id, { basic: spec.id === 'basic-bolt', rapid, rapidIndex: this.flick })
    if (rapid) this.flick = (this.flick + 1) % 3
    p.castAnim = anim
    p.castStyle = ['spell1', 'spell2', 'spell3', 'levioso', 'descendo'].indexOf(anim)
    const duration = phase === 'shot' && spec.charge > 0 ? spec.recovery : gestureDuration(spec)
    this.beginAction(p, 'cast', duration)
  }

  private selectedSpec() {
    const id = this.player.spells[this.player.spellIndex] || ''
    return specFor(id, this.pattern)
  }

  private requestReload() {
    const stats = wandStats(this.pattern)
    if (stats.magazine <= 0) return
    const reserve = this.pattern === 'default' ? Number.POSITIVE_INFINITY : (this.player.kit?.reserves[this.pattern] ?? 0)
    if (reserve <= 0) {
      this.toast('No reserve ammunition.')
      sfx.ui()
      return
    }
    const before = this.clock.reloadAt
    this.clock = startReload(this.clock, stats.reload, stats.magazine, reserve)
    if (this.clock.reloadAt === before) this.toast('Magazine is full.')
  }

  private switchWand() {
    if (this.carried.length < 2) return
    this.invalidateCasts(true)
    const current = this.carried[this.wandSlot]
    if (current) this.mags[current.instanceId] = this.clock.mag
    this.wandSlot = (this.wandSlot + 1) % this.carried.length
    const next = this.carried[this.wandSlot]
    this.pattern = patternForWand(next.gearId)
    const stats = wandStats(this.pattern)
    this.clock = beginSwitch(this.clock, BALANCE.wandSwitch.time)
    const mag = this.mags[next.instanceId]
    this.clock.mag = mag ?? (stats.magazine > 0 ? stats.magazine : Number.POSITIVE_INFINITY)
    this.clock.magMax = stats.magazine > 0 ? stats.magazine : Number.POSITIVE_INFINITY
    this.player.spells = next.slots.map((id) => id ?? '')
    this.player.spellSets[this.wandSlot] = this.player.spells
    this.heldSpec = null
    this.toast(GEAR_BY_ID[next.gearId]?.name ?? 'Wand')
  }

  private commitRelease(spec: CastSpec) {
    const p = this.player
    if (!p.alive) return
    if (this.lastRelease >= 0) this.measures.interval = this.time - this.lastRelease
    this.lastRelease = this.time
    this.showCast(spec, 'shot')
    const span = Math.max(0.05, p.actionUntil - p.actionStart)
    const at = p.actionStart + span * castRelease(p.castAnim)
    const gen = this.castGen
    const run = () => {
      if (gen !== this.castGen || !p.alive) {
        if (spec.magazine > 0) this.clock.mag += 1
        return
      }
      this.applyRelease(spec)
    }
    if (at <= this.time + 1e-4) run()
    else this.lateCasts.push({ at, run, spec })
  }

  private invalidateCasts(refund: boolean) {
    if (refund) {
      for (const cast of this.lateCasts) {
        if (cast.spec.magazine > 0) this.clock.mag += 1
      }
    }
    this.lateCasts = []
    this.castGen += 1
    this.heldSpec = null
    this.clock = clearCombat(this.clock)
  }

  private flushCasts() {
    if (!this.lateCasts.length) return
    const due = this.lateCasts.filter((cast) => cast.at <= this.time + 1e-4)
    this.lateCasts = this.lateCasts.filter((cast) => cast.at > this.time + 1e-4)
    for (const cast of due) cast.run()
  }

  private applyRelease(spec: CastSpec) {
    const p = this.player
    if (!p.alive) return
    sfx.cast(spec.charge > 0 ? 420 : spec.auto ? 880 : 640)
    if (spec.attack || spec.id === 'basic-bolt') {
      this.fireWand(spec.id)
      return
    }
    const spell = SPELL_BY_ID[spec.id]
    if (!spell) return
    p.cds[spec.id] = spec.cooldown
    p.pendingCast = { spell, releaseAt: this.time, fired: false }
    this.firePendingCast(p)
  }

  private fireWand(id: string) {
    const stats = wandStats(this.pattern)
    const elementId = (id === 'ember' || id === 'rime' || id === 'rend' || id === 'arc' ? id : 'arc') as keyof typeof BALANCE.elements
    const element = BALANCE.elements[elementId]
    const base = SPELL_BY_ID[id] ?? SPELL_BY_ID['basic-bolt']
    const spell = { ...base, id, damage: stats.damage * element.direct, speed: stats.speed, range: stats.range }
    this.spawnBolt(this.player, spell, this.cameraYaw, {
      power: spell.damage,
      burn: element.burn,
      slow: element.slow,
      slowTime: element.slowTime,
      wardMult: element.ward,
      spread: stats.spread,
    })
  }

  private claimLoadout() {
    const account = this.savedAccount
    if (!account || this.claimed) return false
    if (this.time < this.loadoutAt) {
      this.toast('The satchel is still settling.')
      return false
    }
    const node = this.loot.find((l) => l.defId === 'loadout-drop' && !l.taken)
    const kept = this.player.kit
    const hp = this.player.hp
    const kit = makeKit(account)
    if (kept) {
      kit.supplies = { ...kept.supplies }
      kit.ammo = { ...kept.ammo }
      kit.reserves = { ...kept.reserves }
      kit.burnUntil = kept.burnUntil
      kit.burnDps = kept.burnDps
      kit.burnFrom = kept.burnFrom
      kit.liftUntil = kept.liftUntil
      kit.liftImmuneUntil = kept.liftImmuneUntil
      kit.slowUntil = kept.slowUntil
      kit.slowPct = kept.slowPct
      kit.invisibleUntil = kept.invisibleUntil
      kit.hasteUntil = kept.hasteUntil
      kit.cleanseUntil = kept.cleanseUntil
      kit.revealUntil = kept.revealUntil
      kit.shieldUntil = kept.shieldUntil
      kit.shieldHp = kept.shieldHp
      kit.channel = kept.channel
    }
    const found = this.carried.filter((wand) => wand.instanceId.startsWith('found-'))
    const configured = account.spells.wands.filter((wand): wand is CarriedWand => !!wand)
    const hands: CarriedWand[] = []
    if (found.length) {
      for (const wand of found) hands.push(wand)
      for (const wand of configured) {
        if (hands.length >= 2) break
        if (hands.some((held) => held.gearId === wand.gearId)) continue
        hands.push({ ...wand, slots: [...wand.slots] })
      }
      this.toast(found.length >= 2 ? 'Kept the wands you found.' : 'Kept a found wand and took the rest of the loadout.')
    } else {
      for (const wand of configured) hands.push({ ...wand, slots: [...wand.slots] })
    }
    this.carried = hands.slice(0, 2)
    this.wandIds = this.carried.map((wand) => wand.instanceId)
    this.wandSlot = 0
    const active = this.carried[0]
    this.pattern = patternForWand(active?.gearId)
    const granted = new Set<string>()
    for (const wand of this.carried) {
      const pattern = patternForWand(wand.gearId)
      const stats = wandStats(pattern)
      const cap = stats.magazine > 0 ? stats.magazine : Number.POSITIVE_INFINITY
      if (pattern !== 'default' && !granted.has(pattern)) {
        kit.reserves[pattern] = Math.max(kit.reserves[pattern], stats.reserve)
        granted.add(pattern)
      }
      const have = this.mags[wand.instanceId]
      this.mags[wand.instanceId] = have != null && have < cap ? have : cap
    }
    this.player.kit = kit
    this.player.maxHp = kit.maxHealth
    this.player.hp = Math.min(hp, kit.maxHealth)
    const slots = (active?.slots ?? [null, null, null, null]).map((id) => id ?? '')
    this.player.spells = slots
    this.player.spellSets = this.carried.map((wand) => wand.slots.map((id) => id ?? ''))
    this.player.spellIndex = 0
    const stats = wandStats(this.pattern)
    this.clock.mag = this.mags[active?.instanceId ?? ''] ?? Number.POSITIVE_INFINITY
    this.clock.magMax = stats.magazine > 0 ? stats.magazine : Number.POSITIVE_INFINITY
    this.claimed = true
    if (node) node.taken = true
    this.toast('Loadout collected.')
    return true
  }

  private riftStep(a: Actor, spell: SpellDef) {
    const aim = a.isPlayer ? this.cameraYaw : a.yaw
    const fx = Math.sin(aim)
    const fz = Math.cos(aim)
    const distWant = BALANCE.spells.rift.distance * (1 + effectMag(a.kit, 'moveDistance'))
    let x = a.x
    let z = a.z
    const steps = 8
    for (let i = 0; i < steps; i++) {
      const n = collide(x + (fx * distWant) / steps, z + (fz * distWant) / steps, BALANCE.body.radius, a.airY, x, z)
      if (Math.hypot(n.x - (x + (fx * distWant) / steps), n.z - (z + (fz * distWant) / steps)) > 0.08) break
      x = n.x
      z = n.z
    }
    const landed = collide(x, z, BALANCE.body.radius, a.airY, x, z)
    a.x = landed.x
    a.z = landed.z
    this.float(a.x, a.z, 'rift', spell.color)
    this.impacts.push({ id: `i-${this.pid++}`, x: a.x, y: a.airY + 1, z: a.z, color: '#e8fff4', life: 0.45 })
  }

  private galeLeap(a: Actor) {
    const aim = a.isPlayer ? this.cameraYaw : a.yaw
    const launch = galeLaunch()
    const bonus = 1 + effectMag(a.kit, 'moveDistance')
    a.vy = launch.vy
    if (a.isPlayer) {
      this.velX = Math.sin(aim) * launch.vx * bonus
      this.velZ = Math.cos(aim) * launch.vx * bonus
    } else {
      a.x += Math.sin(aim) * launch.vx * 0.2
      a.z += Math.cos(aim) * launch.vx * 0.2
    }
    this.float(a.x, a.z, 'gale', '#d7fff0')
  }

  private placePrism(a: Actor) {
    const aim = a.isPlayer ? this.cameraYaw : a.yaw
    const x = a.x + Math.sin(aim) * BALANCE.spells.prism.range
    const z = a.z + Math.cos(aim) * BALANCE.spells.prism.range
    const spot = collide(x, z, BALANCE.body.radius)
    if (Math.hypot(spot.x - x, spot.z - z) > 0.25) return false
    this.barriers.push({
      id: `wall-${this.pid++}`,
      x: spot.x,
      z: spot.z,
      yaw: aim + Math.PI / 2,
      hp: BALANCE.spells.prism.health,
      until: this.time + BALANCE.spells.prism.life,
    })
    this.float(spot.x, spot.z, 'wall', '#d7e6ff')
    return true
  }

  hud(): HudSnap {
    const p = this.player
    const teamAlive: Record<string, number> = {}
    let alive = 0
    for (const a of this.actors) {
      if (a.alive) {
        alive += 1
        teamAlive[a.teamId] = (teamAlive[a.teamId] ?? 0) + 1
      }
    }
    return {
      hp: p.hp,
      maxHp: p.maxHp,
      stamina: p.stamina,
      maxStamina: p.maxStamina,
      blocking: p.blocking,
      spellIndex: p.spellIndex,
      spellSet: p.spellSet,
      spellSetCount: 1,
      magazine: Number.isFinite(this.clock.mag) ? Math.max(0, Math.floor(this.clock.mag)) : -1,
      reserve: this.pattern === 'default' ? -1 : Math.floor(p.kit?.reserves[this.pattern] ?? 0),
      paused: this.simPaused,
      wandName: GEAR_BY_ID[this.wandIds[this.wandSlot] ?? '']?.name ?? 'Training wand',
      spareName: GEAR_BY_ID[this.wandIds.find((id) => id !== this.wandIds[this.wandSlot]) ?? '']?.name ?? '',
      spells: p.spells.map((id) => {
        const s = id ? SPELL_BY_ID[id] : undefined
        if (!s) return { id: '', name: '', cd: 0, max: 0, color: 'transparent' }
        return { id, name: s.name, cd: p.cds[id] ?? 0, max: s.cooldown, color: s.color }
      }),
      inventory: p.inventory,
      zoneRadius: this.zone.radius,
      zoneTarget: this.zone.target,
      time: this.time,
      alive,
      teamAlive,
      prompt: this.prompt,
      station: this.station,
      toasts: this.toasts,
      floats: this.floats,
      interact: this.interact,
      kills: p.kills,
      teamId: p.teamId,
      archetypeId: p.archetypeId,
      playerName: p.name,
      ended: this.ended,
      won: this.won,
      endTitle: this.endTitle,
      endDetail: this.endDetail,
      placement: this.placement,
      grantId: this.grantId,
      assists: p.kit?.assists ?? 0,
      revives: p.kit?.revives ?? 0,
      participated: p.kit?.participated ?? false,
      ammo: p.kit?.ammo ?? { attack: 0, control: 0, movement: 0 },
      supplies: p.kit?.supplies ?? { heal: 0, haste: 0, cleanse: 0, spore: 0, snare: 0, blast: 0 },
      veilCd: p.kit ? Math.max(0, p.kit.veilReady - this.time) : 0,
      veilOn: !!p.kit && this.time < p.kit.invisibleUntil,
      obscured: this.clouds.some((c) => dist(p.x, p.z, c.x, c.z) < BALANCE.supplies.spore.radius),
      defense: p.kit?.defense ?? 0,
      offense: p.kit?.offense ?? 0,
      speed: p.kit?.gearSpeed ?? 0,
    }
  }
}

import { ARCHETYPE_BY_ID, PLAYABLE_IDS } from '../data/archetypes'
import {
  CHEST_POOL,
  COLLIDERS,
  CRYSTAL_POOL,
  LOOT_SPOTS,
  PLANT_POOL,
  STATIONS,
} from '../data/map'
import { LOOT_BY_ID, RECIPES, SCROLL_TO_SPELL } from '../data/loot'
import { SPELL_BY_ID } from '../data/spells'
import { DEFAULT_KEYBOARD, DEFAULT_PAD, normCode, type KeyboardBindings, type PadBindings } from '../data/controls'
import { TEAM_BY_ID, teamLook } from '../data/teams'
import { sidePlan, type MatchKind } from '../rules/queue'
import { BALANCE } from '../data/balance'
import { GEAR_BY_ID, gearOfTier, type GearSlotId } from '../data/gearCatalog'
import { CATALOG_SPELLS } from '../data/spellKit'
import type { Account } from '../rules/progression'
import type { ElementKind, InventoryItem, SpellDef } from '../data/types'
import { addAmmo, catalogOf, effectMag, giveSupply, makeKit, noteElement, refreshKitStats, spellDamage, spendAmmo, takeSupply, type PlayerKit, type SupplyKey } from './playerKit'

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
    | 'hitHigh'
    | 'hitLow'
    | 'hitHeavy'
    | 'dead'
  actionUntil: number
  actionStart: number
  castStyle: number
  castAnim: 'spell1' | 'spell2' | 'spell3' | 'levioso' | 'descendo'
  pendingCast: { spell: SpellDef; releaseAt: number; fired: boolean } | null
  ducking: boolean
  airY: number
  vy: number
  ai: { kind: 'loot' | 'fight' | 'zone' | 'wander'; tx: number; tz: number; think: number }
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
  vz: number
  life: number
  radius: number
  color: string
  element: ElementKind
  height: 'high' | 'mid' | 'low'
  heavy: boolean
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

function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v))
}

function collide(x: number, z: number, r: number): { x: number; z: number } {
  let nx = x
  let nz = z
  const bound = 43
  nx = clamp(nx, -bound, bound)
  nz = clamp(nz, -bound, bound)
  for (const c of COLLIDERS) {
    const hx = c.w / 2 + r
    const hz = c.d / 2 + r
    const dx = nx - c.x
    const dz = nz - c.z
    if (Math.abs(dx) < hx && Math.abs(dz) < hz) {
      const px = hx - Math.abs(dx)
      const pz = hz - Math.abs(dz)
      if (px < pz) nx += dx > 0 ? px : -px
      else nz += dz > 0 ? pz : -pz
    }
  }
  return { x: nx, z: nz }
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

function circleSpawn(team: number, teamCount: number, slot: number, squadSize: number) {
  const ang = (team / Math.max(1, teamCount)) * Math.PI * 2 - Math.PI / 2
  const ring = 26
  const side = (slot - (squadSize - 1) / 2) * 2.3
  return {
    x: Math.cos(ang) * ring - Math.sin(ang) * side,
    z: Math.sin(ang) * ring + Math.cos(ang) * side,
  }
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
    actionUntil: 0,
    actionStart: 0,
    castStyle: 0,
    castAnim: 'spell1',
    pendingCast: null,
    ducking: false,
    airY: 0,
    vy: 0,
    ai: { kind: 'wander', tx: p.x, tz: p.z, think: rand(0.2, 0.8) },
    kit: null,
  }
}

export class GameEngine {
  time = 0
  mode: 'wardfall' | 'duel' = 'wardfall'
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
  private protegoAt = 0
  private stupefySent = false
  private rmbPad = false
  private padPrev: boolean[] = []
  private padSeen = false
  private r1Since = 0
  private r1Cycled = false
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

  constructor(cfg: EngineConfig) {
    this.sandbox = cfg.mode === 'sandbox'
    this.mode = this.sandbox || cfg.mode === 'duel' || cfg.serverId === 'duel-yard' ? 'duel' : 'wardfall'
    this.bracketTier = cfg.bracketTier ?? 1
    this.grantId = `match-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`
    if (this.mode === 'duel') this.setupDuel(cfg)
    else this.setupRoyale(cfg)
    if (cfg.account) this.bindAccount(cfg.account)
    this.cameraYaw = this.player.yaw
  }

  private bindAccount(account: Account) {
    const kit = makeKit(account)
    const p = this.player
    p.kit = kit
    p.maxHp = kit.maxHealth
    p.hp = kit.maxHealth
    const sets = account.spells.sets.map((set) => set.map((id) => id ?? ''))
    p.spellSets = sets
    p.spellSet = 0
    p.spells = [...sets[0]]
    p.spellIndex = 0
    for (const set of sets) for (const id of set) if (id) p.cds[id] = 0
  }

  private setupDuel(cfg: EngineConfig) {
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
    this.player.x = 18
    this.player.z = 6.4
    this.player.yaw = Math.PI
    this.actors.push(this.player)

    const cpu = makeActor({
      id: 'cpu',
      name: 'Rival',
      isPlayer: false,
      teamId: cpuTeam,
      archetypeId: cpuArch,
      slot: 0,
    })
    cpu.x = 18
    cpu.z = -6.4
    cpu.yaw = 0
    cpu.ai = { kind: 'fight', tx: 18, tz: 6.4, think: 0.12 }
    this.actors.push(cpu)

    this.player.maxHp = Math.round(this.player.maxHp * 2.4)
    this.player.hp = this.player.maxHp
    this.loot = []
    this.zone = { x: 0, z: 0, radius: 80, target: 80, pause: 999, shrinking: false, dps: 0, phase: 0 }
    this.toast(this.sandbox ? 'Sandbox. The rival will not strike back.' : 'Duel Circle. One rival. Finish them.')
  }

  private setupRoyale(cfg: EngineConfig) {
    const archIds = PLAYABLE_IDS.length ? PLAYABLE_IDS : Object.keys(ARCHETYPE_BY_ID)
    const kind: MatchKind = cfg.mode === 'solos' || cfg.mode === 'duos' || cfg.mode === 'squads' ? cfg.mode : 'squads'
    const plan = sidePlan(kind, cfg.players ?? 16)
    const used = Array.from({ length: plan.teamCount }, () => 0)

    for (let i = 0; i < plan.sides.length; i++) {
      const team = plan.sides[i]
      const slot = used[team]++
      const pos = circleSpawn(team, plan.teamCount, slot, plan.squadSize)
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
    this.loot = LOOT_SPOTS.map((s, i) => {
      const pool = s.pool === 'plant' ? PLANT_POOL : s.pool === 'chest' ? CHEST_POOL : CRYSTAL_POOL
      let defId: string = pick(pool)
      if (s.pool === 'chest') defId = i % 3 === 0 && gearPool.length ? pick(gearPool).id : pick(packs)
      return {
        id: `loot-${i}`,
        x: s.x + rand(-1.2, 1.2),
        z: s.z + rand(-1.2, 1.2),
        defId,
        taken: false,
        kind: s.pool,
      }
    })
    this.toast('The Aegis Veil holds. Loot, brew, and last.')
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
    if (!down || repeat) return
    const b = this.bindings
    if (key === b.interact) this.tryInteract()
    if (key === 'KeyR') this.usePotion()
    if (key === 'KeyX') this.useShieldPotion()
    if (key === 'KeyT') this.useSupply('haste')
    if (key === 'KeyY') this.useSupply('cleanse')
    if (key === 'KeyU') this.useSupply('spore')
    if (key === 'KeyG') this.placeTrap()
    if (key === 'KeyV') this.useVeil()
    if (key === b.ancientThrow) this.heavyAttack(this.player)
    if (key === b.spell1) this.castSlot(0)
    if (key === b.spell2) this.castSlot(1)
    if (key === b.spell3) this.castSlot(2)
    if (key === b.spell4) this.castSlot(3)
    if (key === b.basicCast) this.lightAttack(this.player)
    if (key === b.spellSetNext) this.cycleSpellSet(1)
    if (key === b.spellSetPrev) this.cycleSpellSet(-1)
    if (key === b.jump) this.jump(this.player)
    if (key === b.dodge) this.dodge(this.player)
    if (key === b.protego) {
      this.guarding = true
      this.protegoAt = this.time
      this.stupefySent = false
      this.raiseWard()
    }
    if (key === b.walk) this.walking = !this.walking
    if (key === 'Escape') this.station = null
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
    if (node) {
      this.pickup(p, node)
      return
    }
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
    for (const s of STATIONS) {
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
    if (node.taken) return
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
      addAmmo(kit, key, BALANCE.ammo[key].pack)
      this.toast(`+${BALANCE.ammo[key].pack} ${key} charges`)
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
      this.toast(`${item.name} needs level ${item.level}`)
      this.dropLoot(actor.x, actor.z, itemId)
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
    const index = cat.role === 'attack' ? (actor.spellIndex < 2 ? actor.spellIndex : 0) : cat.role === 'control' ? 2 : 3
    actor.spells[index] = spellId
    if (actor.spellSets[actor.spellSet]) actor.spellSets[actor.spellSet][index] = spellId
    actor.cds[spellId] = 0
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
    kit.veilReady = this.time + BALANCE.veil.cooldown
    this.float(p.x, p.z, 'veil', '#d7c4ff')
    this.toast('Veilweave')
  }

  private basicBolt(a: Actor) {
    const kit = a.kit
    if (!kit || !a.alive || this.time < kit.boltReady) return
    if (kit.channel) this.cancelChannel(a, true)
    kit.boltReady = this.time + BALANCE.bolt.interval
    kit.participated = true
    this.breakInvisibility(a)
    const spell = { ...SPELL_BY_ID['basic-bolt'] }
    spell.damage = BALANCE.bolt.damage
    const speedBonus = kit.talents.includes('steady-hand') ? 1.2 : 1
    spell.speed = BALANCE.bolt.speed * speedBonus * (1 + effectMag(kit, 'projectileSpeed'))
    this.spawnBolt(a, spell)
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
    this.player.spellIndex = i
  }

  private cycleSpellSet(dir = 1) {
    const sets = this.player.spellSets
    if (!sets || sets.length < 2) return
    const count = sets.length
    const next = (this.player.spellSet + (dir < 0 ? count - 1 : 1)) % count
    this.player.spellSet = next
    this.player.spells = [...sets[next]]
    if (this.player.spellIndex >= this.player.spells.length) this.player.spellIndex = 0
    this.toast(next === 0 ? 'First wand' : 'Second wand')
  }

  private held(id: keyof KeyboardBindings) {
    return this.keys.has(this.bindings[id])
  }

  private raiseWard() {
    const p = this.player
    if (!p.kit || p.pendingCast?.fired === false) return
    if (this.time < p.kit.wardReady) return
    p.kit.wardAbsorb = BALANCE.ward.absorb
    p.wardUntil = this.time + BALANCE.ward.duration
    p.kit.wardReady = this.time + BALANCE.ward.cooldown
    this.float(p.x, p.z, 'ward', '#f0d48a')
  }

  private jump(a: Actor) {
    if (!a.alive || a.airY > 0.08 || a.stamina < 10) return
    if (this.time < a.actionUntil && (a.action === 'hitHeavy' || a.action === 'cast' || a.action === 'combo')) return
    a.stamina -= 10
    a.vy = 6.6
    this.beginAction(a, 'jump', 0.72)
  }

  private dodge(a: Actor) {
    if (this.time < a.dodgeUntil || a.stamina < 18 || !a.alive) return
    a.stamina -= 18
    a.dodgeUntil = this.time + 0.55
    a.invulnUntil = this.time + 0.32
    if (a.isPlayer && Math.hypot(this.wishX, this.wishZ) > 0.2) a.yaw = Math.atan2(this.wishX, this.wishZ)
    this.beginAction(a, 'dodge', 0.42)
    const sp = this.mode === 'duel' ? 4.2 : 7
    const n = collide(a.x + Math.sin(a.yaw) * sp, a.z + Math.cos(a.yaw) * sp, 0.6)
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
        const time = BALANCE.spells.skybind.lift * (1 - effectMag(tgtKit, 'liftResist'))
        tgtKit.liftUntil = this.time + time
        tgtKit.liftImmuneUntil = tgtKit.liftUntil + BALANCE.spells.skybind.liftImmune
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
        this.toast(`${target.name} is down`)
        return
      }
      target.alive = false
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

  private spawnBolt(a: Actor, spell: SpellDef, yaw = a.yaw) {
    const fx = Math.sin(yaw)
    const fz = Math.cos(yaw)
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
      vz: fz * spell.speed,
      life: spell.range / Math.max(8, spell.speed),
      radius: spell.radius,
      color: spell.color,
      element: spell.element,
      height,
      heavy: spell.damage >= 24 || a.combo >= 3,
    })
  }

  private aoe(a: Actor, spell: SpellDef, x: number, z: number) {
    for (const t of this.actors) {
      if (!t.alive || t.teamId === a.teamId) continue
      if (dist(t.x, t.z, x, z) <= spell.radius) {
        this.hurt(t, spell.damage, a, spell.element, spell.control)
        if (spell.kind === 'aoe' && spell.id === 'cyclone-lash') {
          const ang = Math.atan2(t.x - x, t.z - z)
          const n = collide(t.x + Math.sin(ang) * 4, t.z + Math.cos(ang) * 4, 0.6)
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
      const { fx, fz } = this.facing(a)
      this.strikes.push({
        id: `st-${this.pid++}`,
        x: a.x + fx * Math.min(12, spell.range),
        z: a.z + fz * Math.min(12, spell.range),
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
    if (spell.id === 'rift-step') {
      const bonus = 1 + effectMag(kit, 'moveDistance')
      const distWant = BALANCE.spells.rift.distance * bonus
      const { fx, fz } = this.facing(a)
      const n = collide(a.x + fx * distWant, a.z + fz * distWant, 0.6)
      this.float(n.x, n.z, 'rift', spell.color)
      a.x = n.x
      a.z = n.z
      a.invulnUntil = this.time + 0.12
      return
    }
    if (spell.id === 'gale-leap') {
      const bonus = 1 + effectMag(kit, 'moveDistance')
      const { fx, fz } = this.facing(a)
      a.vy = BALANCE.spells.gale.lift
      const n = collide(a.x + fx * BALANCE.spells.gale.forward * bonus, a.z + fz * BALANCE.spells.gale.forward * bonus, 0.6)
      a.x = n.x
      a.z = n.z
      this.float(a.x, a.z, 'gale', spell.color)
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
      const n = collide(a.x + fx * spell.range, a.z + fz * spell.range, 0.6)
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
    const { fx, fz } = this.facing(a)
    for (const t of this.actors) {
      if (!t.alive || t.teamId === a.teamId) continue
      const dx = t.x - a.x
      const dz = t.z - a.z
      const d = Math.hypot(dx, dz)
      if (d > 4.2 || d < 0.01) continue
      const dot = (dx / d) * fx + (dz / d) * fz
      if (dot < 0.45) continue
      this.hurt(t, BALANCE.spells.repulse.damage, a, 'air', 0.2)
      const nx = t.x + fx * BALANCE.spells.repulse.push
      const nz = t.z + fz * BALANCE.spells.repulse.push
      const moved = collide(nx, nz, 0.6)
      const hitWall = Math.hypot(moved.x - nx, moved.z - nz) > 0.4
      t.x = moved.x
      t.z = moved.z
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
      const speed = 2.8
      z.radius = Math.max(z.target, z.radius - speed * dt)
      if (z.radius <= z.target + 0.05) {
        z.shrinking = false
        z.pause = z.phase === 3 ? 999 : 10
      }
    } else {
      z.pause -= dt
      if (z.pause <= 0 && z.phase < 4) {
        z.phase += 1
        z.shrinking = true
        z.target = [38, 24, 14, 7][z.phase - 1]
        z.dps = 4 + z.phase * 3
        this.toast(`The Veil tightens. Phase ${z.phase}.`)
      }
    }
  }

  private inZone(a: Actor) {
    return dist(a.x, a.z, this.zone.x, this.zone.z) <= this.zone.radius
  }

  private thinkBot(a: Actor) {
    if (a.isPlayer || !a.alive) return
    const zSafe = this.zone.radius - 4
    const inStorm = dist(a.x, a.z, 0, 0) > zSafe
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
    if (inStorm) {
      a.ai.kind = 'zone'
      a.ai.tx = 0
      a.ai.tz = 0
    } else if (nearest && nd < 13) {
      a.ai.kind = 'fight'
      a.ai.tx = nearest.x
      a.ai.tz = nearest.z
    } else if (loot) {
      a.ai.kind = 'loot'
      a.ai.tx = loot.x
      a.ai.tz = loot.z
    } else {
      a.ai.kind = 'wander'
      a.ai.tx = rand(-18, 18)
      a.ai.tz = rand(-18, 18)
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
    if (nearest && nd < reach && Math.random() < (this.mode === 'duel' ? 0.82 : 0.55)) {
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
    spd *= Math.min(1, Math.max(0, pace))
    const len = Math.hypot(wishX, wishZ)
    if (len > 0.05) {
      wishX /= len
      wishZ /= len
      if (turn && !a.blocking) a.yaw = Math.atan2(wishX, wishZ)
      else if (!turn && a.isPlayer && !a.blocking) this.turnToward(a, wishX, wishZ, dt, 32)
      const n = collide(a.x + wishX * spd * dt, a.z + wishZ * spd * dt, 0.62)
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

  private readPad() {
    const pad = this.connectedPad()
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
    const spells = down[b.spellModifier]
    this.aiming = down[b.aim]
    if (!spells) {
      if (pressed(b.jump)) this.jump(this.player)
      if (pressed(b.dodge)) this.dodge(this.player)
      if (pressed(b.ancientThrow) || pressed(b.ancientMagic)) this.heavyAttack(this.player)
      this.rmbPad = down[b.protego]
    } else {
      this.rmbPad = false
      if (pressed(3)) this.castSlot(0)
      if (pressed(1)) this.castSlot(1)
      if (pressed(0)) this.castSlot(2)
      if (pressed(2)) this.castSlot(3)
    }
    if (pressed(b.basicCast)) {
      this.r1Since = this.time
      this.r1Cycled = false
    }
    if (down[b.basicCast] && !this.r1Cycled && this.time - this.r1Since > 0.4) {
      this.cycleSpellSet(1)
      this.r1Cycled = true
    }
    if (released(b.basicCast) && !this.r1Cycled) this.lightAttack(this.player)
    if (pressed(b.sprint)) this.sprintHeld = !this.sprintHeld
    if (pressed(b.lockOn)) this.lockOn = !this.lockOn
    if (pressed(b.interact)) this.tryInteract()
    if (pressed(b.spellNext)) this.selectSpell((this.player.spellIndex + 1) % 4)
    if (pressed(b.potion)) this.usePotion()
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
    const pads = globalThis.navigator?.getGamepads?.()
    if (!pads) return null
    return [...pads].find((pad) => pad && pad.connected) ?? null
  }

  private castSlot(i: number) {
    this.selectSpell(i)
    const spell = SPELL_BY_ID[this.player.spells[i]]
    if (spell && spell.kind !== 'shield') this.cast(this.player, spell)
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
    if (this.ended) return
    dt = clamp(dt, 0, 0.05)
    this.time += dt
    this.updateZone(dt)

    this.readPad()
    const lookScale = this.aiming ? 0.62 : 1
    this.cameraYaw -= this.mouseDx * 0.0024 + this.lookStickX * 2.5 * dt * lookScale
    this.cameraPitch = clamp(this.cameraPitch - this.mouseDy * 0.002 - this.lookStickY * 2.1 * dt * lookScale, -1.2, 0.95)
    this.mouseDx = 0
    this.mouseDy = 0
    if (this.lockOn) this.pullLock()

    const p = this.player
    p.ducking = false
    const guard = this.held('protego') || this.rmbPad
    if (guard && !this.guarding) {
      this.guarding = true
      this.protegoAt = this.time
      this.stupefySent = false
      this.raiseWard()
    } else if (guard && !this.stupefySent && this.time - this.protegoAt > 0.32) {
      this.stupefySent = true
      this.basicBolt(p)
    } else if (!guard) this.guarding = false
    if (p.kit) {
      p.blocking = p.kit.wardAbsorb > 0 && this.time < p.wardUntil
      this.tickKit(p, dt)
    } else {
      p.blocking = guard && p.stamina > 4
      if (p.blocking) p.stamina -= 18 * dt
    }

    const yaw = this.cameraYaw
    const f = (this.held('forward') ? 1 : 0) + (this.held('back') ? -1 : 0) - this.moveStickY
    const r = (this.held('right') ? 1 : 0) + (this.held('left') ? -1 : 0) + this.moveStickX
    const pace = Math.min(1, Math.hypot(f, r))
    const fx = Math.sin(yaw)
    const fz = Math.cos(yaw)
    // Screen-right from the same yaw the camera uses. The opposite vector strafed A and D backwards.
    const rx = -Math.cos(yaw)
    const rz = Math.sin(yaw)
    this.wishX = fx * f + rx * r
    this.wishZ = fz * f + rz * r
    this.moveActor(p, this.wishX, this.wishZ, dt, this.sprintHeld || this.held('sprint'), false, pace)
    if (this.held('basicCast') && !this.guarding && this.time >= p.dodgeUntil && p.attackCd <= 0) this.lightAttack(p)

    for (const a of this.actors) {
      if (a.kit && this.time < a.kit.liftUntil) {
        a.airY = 1.7
        a.vy = 0
      } else {
        a.vy -= 18 * dt
        a.airY += a.vy * dt
        if (a.airY <= 0) {
          a.airY = 0
          a.vy = 0
        }
      }
      if (!a.alive) continue
      a.attackCd = Math.max(0, a.attackCd - dt)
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
            a.x = 18
            a.z = -6.4
            a.airY = 0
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
          this.moveActor(a, dx, dz, dt, a.ai.kind === 'zone' || a.ai.kind === 'fight')
        }
      }
    }

    for (const pr of this.projectiles) {
      pr.x += pr.vx * dt
      pr.z += pr.vz * dt
      pr.life -= dt
      const owner = this.actors.find((a) => a.id === pr.ownerId)
      const spell = SPELL_BY_ID[pr.spellId] ?? SPELL_BY_ID['basic-bolt']
      let brokeTrap = false
      for (const tr of this.traps) {
        if (tr.life <= 0 || tr.teamId === pr.teamId) continue
        if (dist(tr.x, tr.z, pr.x, pr.z) < 0.75) {
          tr.life = 0
          pr.life = 0
          brokeTrap = true
          this.float(tr.x, tr.z, 'broken', '#c9b896')
          break
        }
      }
      if (brokeTrap) continue
      for (const t of this.actors) {
        if (!t.alive || t.teamId === pr.teamId) continue
        if (dist(t.x, t.z, pr.x, pr.z) < 0.85 + pr.radius) {
          if (t.ducking && pr.height === 'high') {
            this.float(t.x, t.z, 'under', '#c9d6e8')
            continue
          }
          if (t.airY > 0.55 && pr.height === 'low') {
            this.float(t.x, t.z, 'over', '#c9d6e8')
            continue
          }
          const dmg = pr.heavy && !catalogOf(spell.id) ? spell.damage * 1.15 : spell.damage
          const extra = {
            height: pr.height,
            heavy: pr.heavy,
            burn: spell.id === 'ember-lance' ? BALANCE.spells.ember.burn : 0,
            slow: spell.id === 'frost-shard' ? BALANCE.spells.frost.slow : 0,
            slowTime: spell.id === 'frost-shard' ? BALANCE.spells.frost.slowTime : 0,
            lift: spell.id === 'skybind',
          }
          if (owner && spell.id === 'thunder-orb') {
            this.thunder(owner, pr.x, pr.z)
          } else if (owner) {
            this.hurt(t, dmg, owner, pr.element, spell.control, extra)
          }
          if (spell.kind === 'control' && spell.id !== 'skybind' && spell.id !== 'downfall' && spell.id !== 'repulse') this.aoe(owner ?? t, spell, t.x, t.z)
          pr.life = 0
          break
        }
      }
    }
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
      let best = 2.5
      for (const l of this.loot) {
        if (l.taken) continue
        const d = dist(p.x, p.z, l.x, l.z)
        if (d < best) {
          best = d
          this.interact = `E  Gather ${this.lootLabel(l.defId)}`
        }
      }
      for (const s of STATIONS) {
        if (dist(p.x, p.z, s.x, s.z) < 3.4) this.interact = this.station ? 'E  Close station' : `E  ${s.name}`
      }
      for (const mate of this.actors) {
        if (mate.alive || mate.teamId !== p.teamId || !mate.kit || mate.kit.downedUntil <= this.time) continue
        if (dist(p.x, p.z, mate.x, mate.z) < 2.4) this.interact = `E  Revive ${mate.name}`
      }
      if (p.kit) {
        const sense = effectMag(p.kit, 'trapDetect')
        if (sense > 0) {
          const trap = this.traps.find((t) => t.life > 0 && t.teamId !== p.teamId && dist(p.x, p.z, t.x, t.z) <= sense)
          if (trap) this.prompt = 'A trap is close'
        }
        const allyTrap = this.traps.find((t) => t.life > 0 && t.teamId === p.teamId && dist(p.x, p.z, t.x, t.z) < 3)
        if (allyTrap && allyTrap.ownerId !== p.id) this.interact = 'Ally trap'
        const own = this.traps.filter((t) => t.life > 0 && t.ownerId === p.id).length
        if (own >= BALANCE.supplies.maxTraps && allyTrap?.ownerId === p.id) this.interact = 'G  Remove your trap'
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
      this.finish(false, 'Fallen', `${this.player.name} was undone in the Courtyard of Veils.`)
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
      spellSetCount: p.spellSets.length,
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

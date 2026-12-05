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
import { TEAMS, TEAM_BY_ID } from '../data/teams'
import type { ElementKind, InventoryItem, SpellDef } from '../data/types'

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
  mode?: 'wardfall' | 'duel'
}

export type HudSnap = {
  hp: number
  maxHp: number
  stamina: number
  maxStamina: number
  blocking: boolean
  spells: { id: string; name: string; cd: number; max: number; color: string }[]
  spellIndex: number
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

function makeActor(opts: {
  id: string
  name: string
  isPlayer: boolean
  teamId: string
  archetypeId: string
  slot: number
}): Actor {
  const arch = ARCHETYPE_BY_ID[opts.archetypeId]
  const p = spawnOffset(opts.teamId, opts.slot)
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
  }
}

export class GameEngine {
  time = 0
  mode: 'wardfall' | 'duel' = 'wardfall'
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
  ended = false
  won = false
  endTitle = ''
  endDetail = ''
  station: 'alchemy' | 'enchant' | null = null
  prompt = ''
  interact: string | null = null
  keys = new Set<string>()
  mouseDx = 0
  mouseDy = 0
  lmb = false
  rmb = false
  pid = 1
  private lmbWas = false

  constructor(cfg: EngineConfig) {
    this.mode = cfg.mode ?? (cfg.serverId === 'duel-yard' ? 'duel' : 'wardfall')
    if (this.mode === 'duel') this.setupDuel(cfg)
    else this.setupWardfall(cfg)
    this.cameraYaw = this.player.yaw
  }

  private setupDuel(cfg: EngineConfig) {
    const playerArch = cfg.archetypeId
    const cpuArch = PLAYABLE_IDS.find((id) => id !== playerArch) ?? 'frost-binder'
    const playerTeam = playerArch === 'cinder-warden' ? 'vesperlyn' : 'caelith'
    const cpuTeam = playerTeam === 'vesperlyn' ? 'caelith' : 'vesperlyn'

    this.player = makeActor({
      id: 'player',
      name: cfg.playerName || 'Adept',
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
      name: 'Rival Adept',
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
    this.toast('Duel Circle. One rival. Finish them.')
  }

  private setupWardfall(cfg: EngineConfig) {
    const archIds = PLAYABLE_IDS.length ? PLAYABLE_IDS : Object.keys(ARCHETYPE_BY_ID)
    const teams = TEAMS.map((t) => t.id)
    const slots: Record<string, number> = { vesperlyn: 0, caelith: 0, briarholt: 0, noxara: 0 }

    this.player = makeActor({
      id: 'player',
      name: cfg.playerName || 'Adept',
      isPlayer: true,
      teamId: cfg.teamId,
      archetypeId: cfg.archetypeId,
      slot: 0,
    })
    slots[cfg.teamId] = 1
    this.actors.push(this.player)

    let nameI = 0
    for (const teamId of teams) {
      while (slots[teamId] < 4) {
        const arch = pick(archIds)
        const bot = makeActor({
          id: `bot-${this.pid++}`,
          name: BOT_NAMES[nameI++ % BOT_NAMES.length],
          isPlayer: false,
          teamId,
          archetypeId: arch,
          slot: slots[teamId],
        })
        slots[teamId] += 1
        this.actors.push(bot)
      }
    }

    this.loot = LOOT_SPOTS.map((s, i) => {
      const pool = s.pool === 'plant' ? PLANT_POOL : s.pool === 'chest' ? CHEST_POOL : CRYSTAL_POOL
      return {
        id: `loot-${i}`,
        x: s.x + rand(-1.2, 1.2),
        z: s.z + rand(-1.2, 1.2),
        defId: pick(pool),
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

  inputKey(code: string, down: boolean) {
    if (down) this.keys.add(code)
    else this.keys.delete(code)
    if (down && (code === 'KeyE' || code === 'KeyF')) this.tryInteract()
    if (down && code === 'KeyR') this.usePotion()
    if (down && code === 'KeyG') this.placeTrap()
    if (down && code === 'Digit1') this.selectSpell(0)
    if (down && code === 'Digit2') this.selectSpell(1)
    if (down && code === 'Digit3') this.selectSpell(2)
    if (down && code === 'Digit4') this.selectSpell(3)
    if (down && code === 'Space') this.jump(this.player)
    if (down && code === 'KeyQ') this.dodge(this.player)
    if (down && code === 'Escape') this.station = null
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
    node.taken = true
    const def = LOOT_BY_ID[node.defId]
    if (def.kind === 'scroll') {
      const spell = SCROLL_TO_SPELL[def.id]
      if (spell && !actor.spells.includes(spell) && actor.spells.length < 4) {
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

  private usePotion() {
    const p = this.player
    if (takeItem(p.inventory, 'vital-draught')) {
      p.hp = Math.min(p.maxHp, p.hp + 42)
      this.float(p.x, p.z, '+42', '#e05a6a')
      this.toast('Vital Draught')
    } else if (takeItem(p.inventory, 'ward-tonic')) {
      p.wardUntil = this.time + 6
      this.toast('Ward Tonic')
    } else if (takeItem(p.inventory, 'swift-ichor')) {
      p.speedUntil = this.time + 6
      this.toast('Swift Ichor')
    } else this.toast('No draughts to drink.')
  }

  private placeTrap() {
    const p = this.player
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
    opts?: { height?: Projectile['height']; heavy?: boolean },
  ) {
    if (!target.alive) return
    if (this.time < target.invulnUntil) {
      this.float(target.x, target.z, 'miss', '#aaa')
      return
    }
    let dmg = amount * this.elementalMod(src, target, element)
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
      target.alive = false
      this.beginAction(target, 'dead', 2.4)
      src.kills += 1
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
    if (a.stamina < spell.stamina) return
    if (spell.kind === 'shield') {
      a.blocking = true
      return
    }
    a.stamina -= spell.stamina
    a.cds[spell.id] = this.mode === 'duel' ? spell.cooldown * 0.42 : spell.cooldown
    const CAST_ANIMS = ['spell1', 'spell2', 'spell3', 'levioso', 'descendo'] as const
    if (this.time <= a.comboUntil && a.combo >= 1) {
      a.combo += 1
      a.castStyle = (a.castStyle + 1) % 5
      a.castAnim = CAST_ANIMS[a.castStyle]
      this.beginAction(a, 'combo', 1.15)
    } else {
      a.combo = 1
      a.castStyle = Math.max(0, a.spellIndex) % 5
      a.castAnim = CAST_ANIMS[a.castStyle]
      this.beginAction(a, 'cast', 1.2)
    }
    a.comboUntil = this.time + (this.mode === 'duel' ? 1.85 : 1.15)
    const releaseAt = this.time + 0.42 * (a.actionUntil - a.actionStart)
    a.pendingCast = { spell, releaseAt, fired: false }
  }

  private firePendingCast(a: Actor) {
    const pending = a.pendingCast
    if (!pending || pending.fired || this.time < pending.releaseAt) return
    pending.fired = true
    const spell = pending.spell
    if (!spell) return
    if (spell.kind === 'projectile' || spell.kind === 'control') {
      this.spawnBolt(a, spell)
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

  private moveActor(a: Actor, wishX: number, wishZ: number, dt: number, sprint: boolean) {
    if (!a.alive) return
    if (this.time < a.rootUntil) return
    const arch = ARCHETYPE_BY_ID[a.archetypeId]
    let spd = 7.2 + arch.stats.mobility * 0.028
    if (sprint && a.stamina > 2) {
      spd *= 1.38
      a.stamina -= 16 * dt
    }
    if (this.time < a.slowUntil) spd *= 0.55
    if (this.time < a.speedUntil) spd *= 1.35
    if (a.blocking) spd *= 0.55
    if (a.ducking) spd *= 0.52
    const len = Math.hypot(wishX, wishZ)
    if (len > 0.05) {
      wishX /= len
      wishZ /= len
      if (!a.blocking) a.yaw = Math.atan2(wishX, wishZ)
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

  step(dt: number) {
    if (this.ended) return
    dt = clamp(dt, 0, 0.05)
    this.time += dt
    this.updateZone(dt)

    this.cameraYaw -= this.mouseDx * 0.0024
    this.cameraPitch = clamp(this.cameraPitch - this.mouseDy * 0.002, -0.2, 0.85)
    this.mouseDx = 0
    this.mouseDy = 0

    const p = this.player
    p.ducking =
      (this.keys.has('ControlLeft') || this.keys.has('ControlRight')) && p.airY < 0.08
    const selected = SPELL_BY_ID[p.spells[p.spellIndex]]
    p.blocking = (this.rmb || (this.lmb && selected?.kind === 'shield')) && p.stamina > 4
    if (p.blocking) p.stamina -= 18 * dt
    if (p.ducking) p.stamina = Math.max(0, p.stamina - 6 * dt)

    const yaw = this.cameraYaw
    p.yaw = yaw
    const f = (this.keys.has('KeyW') ? 1 : 0) + (this.keys.has('KeyS') ? -1 : 0)
    const r = (this.keys.has('KeyD') ? 1 : 0) + (this.keys.has('KeyA') ? -1 : 0)
    const fx = Math.sin(yaw)
    const fz = Math.cos(yaw)
    const rx = Math.cos(yaw)
    const rz = -Math.sin(yaw)
    this.moveActor(p, fx * f + rx * r, fz * f + rz * r, dt, this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'))

    if (this.lmb && !this.lmbWas) {
      const spell = SPELL_BY_ID[p.spells[p.spellIndex]]
      if (spell?.kind !== 'shield') this.cast(p, spell)
    }
    this.lmbWas = this.lmb

    for (const a of this.actors) {
      a.vy -= 18 * dt
      a.airY += a.vy * dt
      if (a.airY <= 0) {
        a.airY = 0
        a.vy = 0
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
          this.toast(`${a.name} was claimed by the Veil`)
          this.checkEnd()
        }
      }
      if (!a.isPlayer) {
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
          const dmg = pr.heavy ? spell.damage * 1.15 : spell.damage
          if (owner) this.hurt(t, dmg, owner, pr.element, spell.control, { height: pr.height, heavy: pr.heavy })
          if (spell.kind === 'control') this.aoe(owner ?? t, spell, t.x, t.z)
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
          if (tr.defId === 'cinder-mine') this.hurt(t, 38, owner, 'fire', 0.2)
          if (tr.defId === 'binding-snare') {
            t.rootUntil = this.time + 2
            this.hurt(t, 10, owner, 'force', 1)
          }
          if (tr.defId === 'rimebloom') {
            t.slowUntil = this.time + 4
            this.hurt(t, 12, owner, 'ice', 0.5)
          }
          tr.life = 0
          this.toast(`${LOOT_BY_ID[tr.defId].name} sprung`)
        }
      }
    }
    this.traps = this.traps.filter((t) => t.life > 0)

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
          this.interact = `E  Gather ${LOOT_BY_ID[l.defId].name}`
        }
      }
      for (const s of STATIONS) {
        if (dist(p.x, p.z, s.x, s.z) < 3.4) this.interact = this.station ? 'E  Close station' : `E  ${s.name}`
      }
    }

  }

  private checkEnd() {
    if (this.ended) return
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
    if (!this.player.alive) {
      this.finish(false, 'Fallen', `${this.player.name} was undone in the Courtyard of Veils.`)
      return
    }
    if (teams.size <= 1) {
      const win = teams.has(this.player.teamId) || teams.size === 0
      const house = TEAM_BY_ID[this.player.teamId].name
      this.finish(
        win,
        win ? `${house} stands` : 'The Veil claims the rest',
        win
          ? `${house} holds the courtyard. ${this.player.kills} rivals felled.`
          : `No ally of ${house} remains.`,
      )
    }
  }

  private finish(won: boolean, title: string, detail: string) {
    this.ended = true
    this.won = won
    this.endTitle = title
    this.endDetail = detail
  }

  hud(): HudSnap {
    const p = this.player
    const teamAlive: Record<string, number> = { vesperlyn: 0, caelith: 0, briarholt: 0, noxara: 0 }
    let alive = 0
    for (const a of this.actors) {
      if (a.alive) {
        alive += 1
        teamAlive[a.teamId] += 1
      }
    }
    return {
      hp: p.hp,
      maxHp: p.maxHp,
      stamina: p.stamina,
      maxStamina: p.maxStamina,
      blocking: p.blocking,
      spellIndex: p.spellIndex,
      spells: p.spells.map((id) => {
        const s = SPELL_BY_ID[id]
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
    }
  }
}

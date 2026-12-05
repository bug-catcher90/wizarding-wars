import {
  AnimationAction,
  AnimationClip,
  AnimationMixer,
  LoopOnce,
  LoopRepeat,
  Object3D,
  Quaternion,
  Vector3,
  type Object3DEventMap,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { Actor } from '../engine'
import { hipRest, loadLocoKit, retargetClipHips, type LocoKit } from './characterEngine'
import {
  poseOpenCrouch,
  poseUnhunch,
  poseWandReady,
  rebindToMixamoTemplate,
  sanitizeMixamoClip,
  stripMixamoNames,
  uniqueSkinnedGeometry,
} from './mixamoRig'
import {
  applyWandGrip,
  beginWandPose,
  endWandPose,
  poseCrouchArms,
  poseWandCast,
  setupWandRig,
  type CastKind,
} from './wandCast'

export const CHARACTER_URL = '/models/character/wizard.glb'
export const CLIPS_URL = '/models/character/clips.json'

export const BODY_CLIPS = [
  'idle',
  'walk',
  'run',
  'jump',
  'jump_takeoff',
  'jump_air',
  'jump_land',
  'crouch_idle',
  'crouch_walk',
  'crouch_enter',
  'crouch_exit',
  'roll',
  'roll_recover',
] as const

export const SPELL_CLIPS = ['spell1', 'spell2', 'spell3', 'levioso', 'descendo'] as const

export type BodyClip = (typeof BODY_CLIPS)[number]
export type SpellClip = (typeof SPELL_CLIPS)[number]
export type Stance = 'stand' | 'walk' | 'crouch'

export type ClipMeta = {
  frames?: number
  duration: number
  loop: boolean
  release?: number
  releaseTime?: number
}

export type CharacterKit = {
  scene: Object3D
  clips: AnimationClip[]
  loco: LocoKit
  meta: Record<string, ClipMeta>
}

const loader = new GLTFLoader()
let kitPromise: Promise<CharacterKit> | null = null

const SPELL_KIND: Record<SpellClip, CastKind> = {
  spell1: 'ltr',
  spell2: 'rtl',
  spell3: 'point',
  levioso: 'lift',
  descendo: 'slam',
}

const LOCO_ALIAS: Record<string, string> = {
  crouch_idle: 'crouch',
  crouch_walk: 'crouchWalk',
  jump_takeoff: 'jump',
  jump_air: 'jump',
  jump_land: 'jump',
  roll_recover: 'roll',
  crouch_enter: 'crouch',
  crouch_exit: 'idle',
  spell1: 'spell1',
  spell2: 'spell2',
  spell3: 'spell3',
  levioso: 'spell4',
  descendo: 'spell5',
}

export function loadCharacterKit(): Promise<CharacterKit> {
  if (!kitPromise) {
    kitPromise = Promise.all([
      loader.loadAsync(CHARACTER_URL),
      loadLocoKit(),
      fetch(CLIPS_URL)
        .then((r) => (r.ok ? r.json() : {}))
        .catch(() => ({})),
    ]).then(([gltf, loco, meta]) => ({
      scene: gltf.scene,
      clips: gltf.animations,
      loco,
      meta: meta as Record<string, ClipMeta>,
    }))
  }
  return kitPromise
}

export function cloneCharacter(kit: CharacterKit) {
  const cloned = cloneSkinned(kit.scene) as Object3D<Object3DEventMap>
  uniqueSkinnedGeometry(cloned)
  stripMixamoNames(cloned)
  return cloned
}

const MESH_NAMES = {
  body: ['Body'],
  masked: ['BodyMasked'],
  outfit: ['Tunic', 'Trousers', 'Boots'],
  robe: ['Robe'],
  always: ['Eyes', 'Teeth', 'Tongue', 'Hair', 'HairScalp', 'Eyebrows', 'Wand', 'WandTip'],
}

export function setClothing(root: Object3D, outfit: boolean, robe: boolean) {
  const want = new Map<string, boolean>()
  const clothed = outfit || robe
  for (const n of MESH_NAMES.body) want.set(n, !clothed)
  for (const n of MESH_NAMES.masked) want.set(n, clothed)
  for (const n of MESH_NAMES.outfit) want.set(n, outfit)
  for (const n of MESH_NAMES.robe) want.set(n, robe)
  for (const n of MESH_NAMES.always) want.set(n, true)
  root.traverse((o) => {
    if (!('isMesh' in o) && !('isSkinnedMesh' in o)) return
    if (want.has(o.name)) o.visible = want.get(o.name)!
  })
}

export type PlayerState = {
  body: string
  spell: string | null
}

const rebound = new WeakSet<Object3D>()

export function makeActions(mixer: AnimationMixer, kit: CharacterKit, root: Object3D) {
  // Rebinding bakes the current pose into the skin, so it must run once per clone.
  if (!rebound.has(root)) {
    rebindToMixamoTemplate(root, kit.loco.template)
    setupWandRig(root)
    rebound.add(root)
  }
  const srcHip = hipRest(kit.loco.template)
  const dstHip = hipRest(root)
  const actions: Record<string, AnimationAction> = {}
  for (const raw of kit.clips) {
    const clip = retargetClipHips(sanitizeMixamoClip(raw), srcHip, dstHip, /jump|roll/.test(raw.name) ? 0 : 0)
    clip.name = raw.name
    actions[raw.name] = mixer.clipAction(clip, root)
  }
  if (actions.crouch_idle) actions.crouch = actions.crouch_idle
  if (actions.crouch_walk) actions.crouchWalk = actions.crouch_walk
  if (actions.jump) {
    actions.jump_takeoff ??= actions.jump
    actions.jump_air ??= actions.jump
    actions.jump_land ??= actions.jump
  }
  if (actions.roll) actions.roll_recover ??= actions.roll
  if (actions.crouch) actions.crouch_enter ??= actions.crouch
  if (actions.idle) actions.crouch_exit ??= actions.idle
  if (actions.levioso) actions.spell4 = actions.levioso
  if (actions.descendo) actions.spell5 = actions.descendo
  return actions
}

function playAction(action: AnimationAction | undefined, loop: boolean, fade: number, timeScale = 1) {
  if (!action) return
  action.reset()
  action.setEffectiveWeight(1)
  action.setEffectiveTimeScale(timeScale)
  if (loop) {
    action.setLoop(LoopRepeat, Infinity)
    action.clampWhenFinished = false
  } else {
    action.setLoop(LoopOnce, 1)
    action.clampWhenFinished = true
  }
  action.fadeIn(fade).play()
}

export function syncCharacter(
  actions: Record<string, AnimationAction>,
  current: PlayerState,
  body: string,
  spell: string | null,
  fade = 0.16,
) {
  const want = LOCO_ALIAS[body] ?? body
  if (current.body === want && current.spell === spell) return current
  const loopBody = !/jump|roll/i.test(want)
  if (current.body !== want) {
    actions[current.body]?.fadeOut(fade)
    playAction(actions[want], loopBody, fade)
    current.body = want
  }
  current.spell = spell
  return current
}

export function applyStudioPose(root: Object3D, body: string, spell: SpellClip | null, t: number, stance: Stance) {
  beginWandPose(root)
  const crouched = stance === 'crouch' || body.startsWith('crouch')
  if (body === 'idle' || body === 'walk' || body === 'run') poseUnhunch(root)
  if (body === 'idle') poseWandReady(root, 0.7)
  if (crouched) {
    poseOpenCrouch(root)
    poseCrouchArms(root)
  }
  if (spell) {
    const cast = crouched ? 'crouch' : stance === 'walk' || body !== 'idle' ? 'walk' : 'stand'
    poseWandCast(root, SPELL_KIND[spell], t, cast, body === 'idle')
  }
  applyWandGrip(root)
  const axis = (globalThis as typeof globalThis & {
    __WW_AXIS__?: { bone: string; axis: 'x' | 'y' | 'z'; rad: number }
  }).__WW_AXIS__
  if (axis) {
    const v = axis.axis === 'x' ? new Vector3(1, 0, 0) : axis.axis === 'y' ? new Vector3(0, 1, 0) : new Vector3(0, 0, 1)
    const bone = root.getObjectByName(`mixamorig${axis.bone}`)
    if (bone) {
      bone.quaternion.multiply(new Quaternion().setFromAxisAngle(v, axis.rad))
    }
  }
  endWandPose(root)
}

export function jumpClipAt(now: number, actor: Actor): BodyClip {
  const dur = Math.max(0.05, actor.actionUntil - actor.actionStart)
  const p = Math.max(0, Math.min(1, (now - actor.actionStart) / dur))
  if (actor.airY > 0.35 && actor.vy > 0) return 'jump_air'
  if (p < 0.28) return 'jump_takeoff'
  if (p < 0.64 || actor.airY > 0.12) return 'jump_air'
  return 'jump_land'
}

export function locoClip(actor: Actor, now: number): BodyClip {
  if (actor.action === 'jump') return jumpClipAt(now, actor)
  if (actor.action === 'dodge') {
    const dur = Math.max(0.05, actor.actionUntil - actor.actionStart)
    const p = (now - actor.actionStart) / dur
    return p > 0.62 ? 'roll_recover' : 'roll'
  }
  if (actor.ducking && actor.speed > 0.6) return 'crouch_walk'
  if (actor.ducking || actor.action === 'duck') return 'crouch_idle'
  if (actor.action === 'run' || actor.speed > 9.5) return 'run'
  if (actor.action === 'walk' || actor.speed > 0.6) return 'walk'
  return 'idle'
}

export function spellClipFor(actor: Actor): SpellClip | null {
  if (actor.action !== 'cast' && actor.action !== 'combo') return null
  const name = actor.castAnim
  if (SPELL_CLIPS.includes(name as SpellClip)) return name as SpellClip
  const mapped = ['spell1', 'spell2', 'spell3', 'levioso', 'descendo'] as const
  return mapped[actor.castStyle % mapped.length]
}

export function releaseTime(meta: Record<string, ClipMeta>, spell: string, fallback = 0.42) {
  const rec = meta[spell]
  if (rec?.releaseTime != null) return rec.releaseTime
  if (rec?.release != null && rec.duration) return rec.release * rec.duration
  return fallback * (rec?.duration ?? 1.2)
}

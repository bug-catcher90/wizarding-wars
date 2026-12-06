import {
  AnimationAction,
  AnimationClip,
  AnimationMixer,
  Color,
  DoubleSide,
  LoopOnce,
  LoopRepeat,
  Material,
  Mesh,
  MeshStandardMaterial,
  SkinnedMesh,
  Object3D,
  Quaternion,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector3,
  type Object3DEventMap,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { eyeColor, hairColor, skinTone, type Appearance, type Gender } from '../../data/appearance'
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
  unifySkeleton,
  freezeBindInverses,
  restoreBindInverses,
} from './mixamoRig'
import {
  applyWandGrip,
  beginWandPose,
  endWandPose,
  retuneWand,
  poseCrouchArms,
  poseWandCast,
  setupWandRig,
  type CastKind,
} from './wandCast'

export const CHARACTER_URL = '/models/character/wizard.glb'
export const CLIPS_URL = '/models/character/clips.json'
export const WARDROBE_URL = '/models/character/wardrobe.json'

export type GearSlot = 'outfit' | 'shoes' | 'handwear' | 'robes' | 'headwear' | 'facewear'
export type Worn = Partial<Record<GearSlot, boolean>>

/**
 * Written by the character build. `hide` lists slot bit masks (bit order is
 * `slots`): a mesh is hidden while every slot of any one mask is worn, which
 * is how skin and under-layers disappear exactly where a garment covers them.
 */
export type WardrobeMeta = {
  slots: GearSlot[]
  meshes: Record<string, { slot: GearSlot | 'body'; hide: number[]; tint?: 'robe' | 'accent' }>
  /** How far a slot raises the figure, e.g. boot soles under the bare foot. */
  lift?: Partial<Record<GearSlot, number>>
  appearance?: {
    /** The shape key and the uniform scale that make each sex from the neutral figure. */
    genders: Record<Gender, { shape: string; scale: number }>
    /** Per hair style, its meshes and the slot masks that hide each of them. */
    hair: Record<string, Record<string, number[]>>
  }
}

export const NOTHING_WORN: Worn = {}
export const FULL_GEAR: Worn = { outfit: true, shoes: true, handwear: true, robes: true, headwear: true, facewear: true }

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
  wardrobe: WardrobeMeta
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
      fetch(WARDROBE_URL)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ]).then(([gltf, loco, meta, wardrobe]) => {
      freezeBindInverses(gltf.scene)
      return {
        scene: gltf.scene,
        clips: gltf.animations,
        loco,
        meta: meta as Record<string, ClipMeta>,
        wardrobe: (wardrobe ?? { slots: [], meshes: {} }) as WardrobeMeta,
      }
    })
  }
  return kitPromise
}

type Shapes = { base: Float32Array; deltas: Record<string, Float32Array>; current: string | null }

/**
 * The GLB carries the two sexes as morph targets. A wizard never blends
 * between them, so each copy keeps them on the CPU and writes the one it
 * wears into its own vertices: no morphing in the shader, and correct normals.
 */
function stashShapes(root: Object3D) {
  root.traverse((o) => {
    const mesh = o as Mesh
    const geo = mesh.geometry
    const morphs = mesh.isMesh ? geo?.morphAttributes.position : undefined
    if (!morphs?.length || !mesh.morphTargetDictionary) return
    const pos = geo.attributes.position
    const base = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      base[i * 3] = pos.getX(i)
      base[i * 3 + 1] = pos.getY(i)
      base[i * 3 + 2] = pos.getZ(i)
    }
    const deltas: Record<string, Float32Array> = {}
    for (const [name, index] of Object.entries(mesh.morphTargetDictionary)) {
      const attr = morphs[index]
      if (!attr) continue
      const d = new Float32Array(pos.count * 3)
      for (let i = 0; i < pos.count; i++) {
        d[i * 3] = attr.getX(i) - (geo.morphTargetsRelative ? 0 : base[i * 3])
        d[i * 3 + 1] = attr.getY(i) - (geo.morphTargetsRelative ? 0 : base[i * 3 + 1])
        d[i * 3 + 2] = attr.getZ(i) - (geo.morphTargetsRelative ? 0 : base[i * 3 + 2])
      }
      deltas[name] = d
    }
    geo.userData.wwShapes = { base, deltas, current: null } satisfies Shapes
    geo.morphAttributes = {}
    mesh.morphTargetDictionary = undefined
    mesh.morphTargetInfluences = undefined
  })
}

/** `hair` keeps only that style's meshes, for the many wizards of a match. */
export function cloneCharacter(kit: CharacterKit, only?: { hair: string }) {
  restoreBindInverses(kit.scene)
  const cloned = cloneSkinned(kit.scene) as Object3D<Object3DEventMap>
  const styles = kit.wardrobe.appearance?.hair
  if (only && styles) {
    const keep = new Set(Object.keys(styles[only.hair] ?? {}))
    const spare: Object3D[] = []
    cloned.traverse((o) => {
      if (!keep.has(o.name) && Object.values(styles).some((meshes) => o.name in meshes)) spare.push(o)
    })
    for (const o of spare) o.removeFromParent()
  }
  uniqueSkinnedGeometry(cloned)
  stripMixamoNames(cloned)
  unifySkeleton(cloned)
  stashShapes(cloned)
  return cloned
}

const hairNames = new WeakMap<WardrobeMeta, Set<string>>()

function hairMeshNames(wardrobe: WardrobeMeta) {
  let names = hairNames.get(wardrobe)
  if (!names) {
    names = new Set(Object.values(wardrobe.appearance?.hair ?? {}).flatMap((meshes) => Object.keys(meshes)))
    hairNames.set(wardrobe, names)
  }
  return names
}

/** Show what the figure wears, its hair, and hide what each worn slot covers. */
function refreshVisibility(root: Object3D, wardrobe: WardrobeMeta) {
  const worn = (root.userData.wwWorn ?? {}) as Worn
  const style = (root.userData.wwHair ?? 'buzz') as string
  let mask = 0
  wardrobe.slots.forEach((slot, i) => {
    if (worn[slot]) mask |= 1 << i
  })
  const hair = hairMeshNames(wardrobe)
  const chosen = wardrobe.appearance?.hair[style] ?? {}
  root.traverse((o) => {
    const rec = wardrobe.meshes[o.name]
    if (rec) {
      const on = rec.slot === 'body' || !!worn[rec.slot]
      o.visible = on && !rec.hide.some((m) => (mask & m) === m)
    } else if (hair.has(o.name) || o.name === 'Hair' || o.name === 'HairCap' || o.name.startsWith('Hair_')) {
      const hide = chosen[o.name]
      o.visible = hide != null && !hide.some((m) => (mask & m) === m)
    }
  })
  let lift = 0
  for (const slot of wardrobe.slots) if (worn[slot]) lift = Math.max(lift, wardrobe.lift?.[slot] ?? 0)
  root.position.y = lift
}

/** Show the meshes a loadout wears and hide what each worn slot covers. */
export function setClothing(root: Object3D, wardrobe: WardrobeMeta, worn: Worn) {
  root.userData.wwWorn = worn
  refreshVisibility(root, wardrobe)
}

const textureLoader = new TextureLoader()
const textures = new Map<string, Promise<Texture>>()

function loadTexture(url: string) {
  let hit = textures.get(url)
  if (!hit) {
    hit = textureLoader.loadAsync(url).then((tex) => {
      tex.flipY = false
      tex.colorSpace = SRGBColorSpace
      tex.anisotropy = 4
      return tex
    })
    textures.set(url, hit)
  }
  return hit
}

const SKIN_DIR = '/models/character/skin'
const EYES_DIR = '/models/character/eyes'
const HAIR_DIR = '/models/character/hair'
/** Mean brightness of the hair pictures (appearance_textures.py), so a swatch reads true. */
const HAIR_LEVEL = 0.6

function handWeights(mesh: Mesh): Float32Array | null {
  const skinned = mesh as SkinnedMesh
  if (!skinned.isSkinnedMesh || !skinned.skeleton || !skinned.geometry.attributes.skinIndex) return null
  const bones = skinned.skeleton.bones
  const handish = (n: string) => /Hand|Thumb|Index|Middle|Ring|Pinky/.test(n)
  const si = skinned.geometry.attributes.skinIndex
  const sw = skinned.geometry.attributes.skinWeight
  const out = new Float32Array(si.count)
  for (let i = 0; i < si.count; i++) {
    let w = 0
    for (let k = 0; k < 4; k++) {
      const b = bones[si.getComponent(i, k)]
      if (b && handish(b.name)) w += sw.getComponent(i, k)
    }
    out[i] = w
  }
  return out
}

function setGender(root: Object3D, wardrobe: WardrobeMeta, gender: Gender) {
  const rec = wardrobe.appearance?.genders[gender]
  if (!rec) return
  root.traverse((o) => {
    const mesh = o as Mesh
    const shapes = mesh.isMesh ? (mesh.geometry.userData.wwShapes as Shapes | undefined) : undefined
    if (!shapes || shapes.current === rec.shape) return
    const delta = shapes.deltas[rec.shape]
    const pos = mesh.geometry.attributes.position
    const base = shapes.base
    const dedicatedHand = /hand|glove/i.test(o.name) && !/head/i.test(o.name)
    const hands = dedicatedHand ? null : handWeights(mesh)
    for (let i = 0; i < pos.count; i++) {
      const k = i * 3
      // Sex shape keys warp Mixamo fingers off the bind. Keep the palm
      // and digits on the grip mesh the wand solver was authored against.
      const keep = dedicatedHand || (hands != null && hands[i] > 0.35)
      const dx = !keep && delta ? delta[k] : 0
      const dy = !keep && delta ? delta[k + 1] : 0
      const dz = !keep && delta ? delta[k + 2] : 0
      pos.setXYZ(i, base[k] + dx, base[k + 1] + dy, base[k + 2] + dz)
    }
    pos.needsUpdate = true
    shapes.current = rec.shape
    mesh.geometry.computeVertexNormals()
    mesh.geometry.computeBoundingSphere()
  })
}

/** Uniform scale that makes this sex, to put on a parent of the skinned root. */
export function genderScale(wardrobe: WardrobeMeta, gender: Gender) {
  return wardrobe.appearance?.genders[gender]?.scale ?? 1
}

type LookMaterials = {
  skin?: MeshStandardMaterial
  eyes?: MeshStandardMaterial
  hair?: MeshStandardMaterial
  flat: Map<Material, MeshStandardMaterial>
  owned: Set<Material>
}

/**
 * Dress one figure in a player's look: body sex, skin tone, hair style and
 * colour, eye colour. Shapes, colours and visibility change at once; the
 * promise resolves when the pictures for this look are on the figure.
 */
export function applyAppearance(root: Object3D, wardrobe: WardrobeMeta, look: Appearance): Promise<void> {
  root.userData.wwLook = look
  root.userData.wwHair = look.hair
  setGender(root, wardrobe, look.gender)
  refreshVisibility(root, wardrobe)
  retuneWand(root, look.hand ?? 'right')

  const mats = (root.userData.wwMaterials ??= { flat: new Map(), owned: new Set() }) as LookMaterials
  const tone = skinTone(look.skin)
  const strand = new Color(hairColor(look.hairColor).color)
  const hairMeshes = hairMeshNames(wardrobe)
  // Copies of the figure share materials; one that is recoloured needs its own.
  const own = (mesh: Mesh) => {
    const src = mesh.material as MeshStandardMaterial
    if (mats.owned.has(src)) return src
    let mat = mats.flat.get(src)
    if (!mat) {
      mat = src.clone()
      mats.flat.set(src, mat)
      mats.owned.add(mat)
    }
    mesh.material = mat
    return mat
  }
  root.traverse((o) => {
    const mesh = o as Mesh
    if (!mesh.isMesh || Array.isArray(mesh.material)) return
    if (wardrobe.meshes[o.name]?.slot === 'body') {
      // Fresh material: cloning the GLB's shares a map with the last WebGL context.
      mats.skin ??= new MeshStandardMaterial({ roughness: 0.62, metalness: 0, color: '#ffffff' })
      mesh.material = mats.skin
    } else if (o.name === 'Eyes') {
      mats.eyes ??= new MeshStandardMaterial({ roughness: 0.22, metalness: 0, color: '#ffffff' })
      mesh.material = mats.eyes
    } else if (o.name.startsWith('Hair_')) {
      mats.hair ??= new MeshStandardMaterial({ roughness: 0.52, metalness: 0, side: DoubleSide, alphaTest: 0.42, alphaToCoverage: true })
      mesh.material = mats.hair
    } else if (hairMeshes.has(o.name)) {
      // The cropped shell and the cap under the fitted styles: plain hair colour.
      own(mesh).color.copy(strand).multiplyScalar(o.name === 'HairCap' ? 0.55 : 0.9)
    } else if (o.name === 'Eyebrows') {
      own(mesh).color.copy(strand).multiplyScalar(0.6)
    }
  })
  mats.skin?.color.setRGB(tone.tint[0], tone.tint[1], tone.tint[2])
  mats.hair?.color.copy(strand).multiplyScalar(1 / HAIR_LEVEL)

  const current = () => root.userData.wwLook === look
  const jobs: Promise<void>[] = []
  const put = (mat: MeshStandardMaterial | undefined, url: string) => {
    if (!mat) return
    jobs.push(
      loadTexture(url)
        .then((tex) => {
          if (!current() || mat.map === tex) return
          mat.map = tex
          tex.needsUpdate = true
          mat.needsUpdate = true
        })
        .catch((err) => console.error('[appearance]', url, err)),
    )
  }
  put(mats.skin, `${SKIN_DIR}/${tone.base}-${look.gender}.jpg`)
  put(mats.eyes, `${EYES_DIR}/${eyeColor(look.eyes).id}.jpg`)
  if (wardrobe.appearance?.hair[look.hair] && Object.keys(wardrobe.appearance.hair[look.hair]).some((n) => n.startsWith('Hair_'))) {
    put(mats.hair, `${HAIR_DIR}/${look.hair}.png`)
  }
  if (mats.eyes) mats.eyes.color.set('#ffffff')
  return Promise.all(jobs).then(() => undefined)
}

const tinted = new WeakSet<object>()

/** Recolour the robe cloth and the accent pieces (lining, hat band) of one character. */
export function tintWardrobe(root: Object3D, wardrobe: WardrobeMeta, colors: { robe?: string; accent?: string }) {
  root.traverse((o) => {
    const group = wardrobe.meshes[o.name]?.tint
    const mesh = o as Mesh
    if (!group || !mesh.isMesh || Array.isArray(mesh.material)) return
    const want = colors[group]
    if (!want) return
    // Clones share materials; a tinted character needs its own.
    if (!tinted.has(mesh.material)) {
      mesh.material = mesh.material.clone()
      tinted.add(mesh.material)
    }
    ;(mesh.material as MeshStandardMaterial).color = new Color(want)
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
  const leftHand = (root.userData.wwLook as { hand?: string } | undefined)?.hand === 'left'
  if (body === 'idle') poseWandReady(root, 0.7, leftHand ? 'Left' : 'Right')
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

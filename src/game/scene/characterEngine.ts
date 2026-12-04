import { AnimationClip, AnimationMixer, LoopOnce, LoopRepeat, Object3D, Quaternion, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { rebindToMixamoTemplate, sanitizeMixamoClip } from './mixamoRig'

/**
 * Mixamo X-Bot locomotion, converted with FBX2glTF (same rest as
 * deevid-mixamo-assets: local +Y bones, rest quats in T-pose).
 *
 * Drop another clip from that pack into `public/models/mixamo/anims/` and add
 * its URL here — after `rebindToMixamoTemplate` the body plays it directly.
 */
export const MIXAMO_TEMPLATE_URL = '/models/mixamo/anims/Neutral_Idle.glb'

/**
 * Only locomotion is a Mixamo clip. Spells and crouch-walk are the idle/crouch
 * body with an upper-body overlay — same mesh, same neck, same bind.
 */
const CLIP_URLS = {
  idle: '/models/mixamo/anims/Neutral_Idle.glb',
  walk: '/models/mixamo/anims/Walking.glb',
  run: '/models/mixamo/anims/Slow_Run.glb',
  jump: '/models/mixamo/anims/Jump.glb',
  crouch: '/models/mixamo/anims/Crouch_Idle.glb',
  roll: '/models/mixamo/anims/Dive_Roll.glb',
} as const

export const LOCO_URLS = CLIP_URLS

export const LOCO_NAMES = [
  'idle',
  'walk',
  'run',
  'jump',
  'crouch',
  'crouchWalk',
  'roll',
  'spell1',
  'spell2',
  'spell3',
  'spell4',
  'spell5',
  'crouchSpell1',
  'crouchSpell2',
  'crouchSpell3',
  'crouchSpell4',
  'crouchSpell5',
] as const

export type LocoName = (typeof LOCO_NAMES)[number]

const LOCO_RATE: Record<LocoName, number> = {
  idle: 1,
  walk: 1.04,
  run: 1.08,
  jump: 1.42,
  crouch: 1,
  crouchWalk: 1.08,
  roll: 4.2,
  spell1: 1.55,
  spell2: 1.55,
  spell3: 1.7,
  spell4: 1.48,
  spell5: 1.58,
  crouchSpell1: 1.55,
  crouchSpell2: 1.55,
  crouchSpell3: 1.7,
  crouchSpell4: 1.48,
  crouchSpell5: 1.58,
}

const loader = new GLTFLoader()

let templatePromise: Promise<Object3D> | null = null
let clipsPromise: Promise<Record<LocoName, AnimationClip>> | null = null

export function loadMixamoTemplate() {
  if (!templatePromise) {
    templatePromise = loader.loadAsync(MIXAMO_TEMPLATE_URL).then((gltf) => gltf.scene.clone(true))
  }
  return templatePromise
}

export function loadLocoClips() {
  if (!clipsPromise) {
    clipsPromise = Promise.all(
      (Object.keys(CLIP_URLS) as (keyof typeof CLIP_URLS)[]).map(async (name) => {
        const gltf = await loader.loadAsync(CLIP_URLS[name])
        const clip = sanitizeMixamoClip(gltf.animations[0])
        clip.name = name
        return [name, clip] as const
      }),
    ).then((entries) => {
      const loaded = Object.fromEntries(entries) as Record<keyof typeof CLIP_URLS, AnimationClip>
      const fromIdle = (name: LocoName, duration: number) => {
        const c = loaded.idle.clone()
        c.name = name
        c.duration = duration
        return c
      }
      const fromCrouch = (name: LocoName, duration: number) => {
        const c = loaded.crouch.clone()
        c.name = name
        c.duration = duration
        return c
      }
      return {
        ...loaded,
        crouchWalk: fromCrouch('crouchWalk', 1.15),
        spell1: fromIdle('spell1', 0.28),
        spell2: fromIdle('spell2', 0.28),
        spell3: fromIdle('spell3', 0.22),
        spell4: fromIdle('spell4', 0.32),
        spell5: fromIdle('spell5', 0.28),
        crouchSpell1: fromCrouch('crouchSpell1', 0.28),
        crouchSpell2: fromCrouch('crouchSpell2', 0.28),
        crouchSpell3: fromCrouch('crouchSpell3', 0.22),
        crouchSpell4: fromCrouch('crouchSpell4', 0.32),
        crouchSpell5: fromCrouch('crouchSpell5', 0.28),
      } as Record<LocoName, AnimationClip>
    })
  }
  return clipsPromise
}

export type LocoKit = {
  template: Object3D
  clips: Record<LocoName, AnimationClip>
}

let kitPromise: Promise<LocoKit> | null = null

export function loadLocoKit() {
  if (!kitPromise) {
    kitPromise = Promise.all([loadMixamoTemplate(), loadLocoClips()]).then(([template, clips]) => ({
      template,
      clips,
    }))
  }
  return kitPromise
}

export function hipRest(root: Object3D) {
  const hips = root.getObjectByName('mixamorigHips') ?? root.getObjectByName('mixamorig:Hips')
  return hips ? hips.position.clone() : new Vector3(0, 1, 0)
}

/** Keep bounce/crouch/jump height, plant the clip in place on our hips. */
export function retargetClipHips(clip: AnimationClip, srcHip: Vector3, dstHip: Vector3, xzKeep = 0.35) {
  const c = clip.clone()
  const track = c.tracks.find((t) => t.name.endsWith('Hips.position'))
  if (!track) return c
  const v = track.values
  for (let i = 0; i < v.length; i += 3) {
    const dy = v[i + 1] - srcHip.y
    v[i] = dstHip.x + (v[i] - srcHip.x) * xzKeep
    v[i + 1] = dstHip.y + dy
    v[i + 2] = dstHip.z
  }
  return c
}

/** Keep the gait, shrink swaggering arm/shoulder arcs toward the clip's mean pose. */
function dampenQuatTracks(clip: AnimationClip, re: RegExp, keep: number) {
  const q = new Quaternion()
  const avg = new Quaternion()
  const out = new Quaternion()
  for (const track of clip.tracks) {
    if (!re.test(track.name) || !track.name.endsWith('.quaternion')) continue
    const v = track.values
    const n = v.length / 4
    if (n < 2) continue
    avg.set(0, 0, 0, 0)
    for (let i = 0; i < n; i++) {
      q.set(v[i * 4], v[i * 4 + 1], v[i * 4 + 2], v[i * 4 + 3])
      if (i && q.dot(avg) < 0) q.set(-q.x, -q.y, -q.z, -q.w)
      avg.x += q.x
      avg.y += q.y
      avg.z += q.z
      avg.w += q.w
    }
    avg.normalize()
    for (let i = 0; i < n; i++) {
      q.set(v[i * 4], v[i * 4 + 1], v[i * 4 + 2], v[i * 4 + 3])
      if (q.dot(avg) < 0) q.set(-q.x, -q.y, -q.z, -q.w)
      out.copy(avg).slerp(q, keep)
      v[i * 4] = out.x
      v[i * 4 + 1] = out.y
      v[i * 4 + 2] = out.z
      v[i * 4 + 3] = out.w
    }
  }
}

export function bindBodyToMixamo(body: Object3D, kit: LocoKit) {
  rebindToMixamoTemplate(body, kit.template)
  const src = hipRest(kit.template)
  const dst = hipRest(body)
  const clips = {} as Record<LocoName, AnimationClip>
  for (const name of LOCO_NAMES) {
    const srcClip = kit.clips[name]
    if (!srcClip) continue
    const planted = 0.35
    const clip = retargetClipHips(srcClip, src, dst, planted)
    if (name === 'walk') {
      dampenQuatTracks(clip, /(Shoulder|ForeArm|LeftArm|RightArm|LeftHand|RightHand)(?![A-Za-z])/, 0.62)
    }
    clips[name] = clip
  }
  return clips
}

export function playLoco(
  _mixer: AnimationMixer,
  actions: Record<string, ReturnType<AnimationMixer['clipAction']>>,
  current: { name: string },
  want: LocoName,
  fade = 0.18,
  opts?: { loop?: boolean; timeScale?: number },
) {
  if (want === current.name) return actions[want]
  const next = actions[want]
  const prev = actions[current.name]
  if (!next) return prev
  const loop = opts?.loop ?? (want !== 'jump' && want !== 'roll')
  next.reset()
  next.setEffectiveTimeScale(opts?.timeScale ?? LOCO_RATE[want] ?? 1)
  if (loop) {
    next.setLoop(LoopRepeat, Infinity)
    next.clampWhenFinished = false
  } else {
    next.setLoop(LoopOnce, 1)
    next.clampWhenFinished = true
  }
  next.fadeIn(fade).play()
  prev?.fadeOut(fade)
  current.name = want
  return next
}

export function preloadMixamoAnims() {
  void loadLocoKit()
}

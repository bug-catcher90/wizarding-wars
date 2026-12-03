import { AnimationClip, AnimationMixer, LoopOnce, LoopRepeat, Object3D, Vector3 } from 'three'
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

export const LOCO_URLS = {
  idle: '/models/mixamo/anims/Neutral_Idle.glb',
  walk: '/models/mixamo/anims/Sword_And_Shield_Walk.glb',
  run: '/models/mixamo/anims/Slow_Run.glb',
  jump: '/models/mixamo/anims/Jump.glb',
  crouch: '/models/mixamo/anims/Crouch_Idle.glb',
  roll: '/models/mixamo/anims/Dive_Roll.glb',
} as const

export type LocoName = keyof typeof LOCO_URLS

export const LOCO_NAMES = Object.keys(LOCO_URLS) as LocoName[]

const LOCO_RATE: Record<LocoName, number> = {
  idle: 1,
  walk: 1.08,
  run: 1.08,
  jump: 1.42,
  crouch: 1,
  roll: 4.2,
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
      LOCO_NAMES.map(async (name) => {
        const gltf = await loader.loadAsync(LOCO_URLS[name])
        const clip = sanitizeMixamoClip(gltf.animations[0])
        clip.name = name
        return [name, clip] as const
      }),
    ).then((entries) => Object.fromEntries(entries) as Record<LocoName, AnimationClip>)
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
export function retargetClipHips(clip: AnimationClip, srcHip: Vector3, dstHip: Vector3) {
  const c = clip.clone()
  const track = c.tracks.find((t) => t.name.endsWith('Hips.position'))
  if (!track) return c
  const v = track.values
  for (let i = 0; i < v.length; i += 3) {
    const dy = v[i + 1] - srcHip.y
    v[i] = dstHip.x + (v[i] - srcHip.x) * 0.35
    v[i + 1] = dstHip.y + dy
    v[i + 2] = dstHip.z
  }
  return c
}

export function bindBodyToMixamo(body: Object3D, kit: LocoKit) {
  rebindToMixamoTemplate(body, kit.template)
  const src = hipRest(kit.template)
  const dst = hipRest(body)
  const clips = {} as Record<LocoName, AnimationClip>
  for (const name of LOCO_NAMES) {
    clips[name] = retargetClipHips(kit.clips[name], src, dst)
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

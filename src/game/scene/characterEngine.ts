import { AnimationClip, AnimationMixer, LoopOnce, LoopRepeat, Object3D, Quaternion, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { rebindToMixamoTemplate, sanitizeMixamoClip } from './mixamoRig'

/**
 * Mixamo X-Bot clips from deevid-mixamo-assets (FBX2glTF, local +Y, T-pose rest).
 * After `rebindToMixamoTemplate` the body plays them as local copies — same
 * path as walk. Spell motion is authored clips, not Euler waves.
 */
export const MIXAMO_TEMPLATE_URL = '/models/mixamo/anims/Neutral_Idle.glb'

const CLIP_URLS = {
  idle: '/models/mixamo/anims/Neutral_Idle.glb',
  walk: '/models/mixamo/anims/Walking.glb',
  run: '/models/mixamo/anims/Slow_Run.glb',
  jump: '/models/mixamo/anims/Jump.glb',
  crouch: '/models/mixamo/anims/Crouch_Idle.glb',
  crouchWalk: '/models/mixamo/anims/Crouch_Walking.glb',
  roll: '/models/mixamo/anims/Dive_Roll.glb',
  spell1: '/models/mixamo/anims/Standing_2H_Magic_Attack_01.glb',
  spell2: '/models/mixamo/anims/Standing_2H_Magic_Attack_02.glb',
  spell3: '/models/mixamo/anims/Pointing_Forward.glb',
  spell4: '/models/mixamo/anims/Standing_2H_Cast_Spell_01.glb',
  spell5: '/models/mixamo/anims/Throw.glb',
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
  spell1: 1,
  spell2: 1,
  spell3: 1.7,
  spell4: 1,
  spell5: 1.15,
  crouchSpell1: 1,
  crouchSpell2: 1,
  crouchSpell3: 1,
  crouchSpell4: 1,
  crouchSpell5: 1,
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
      const crouchCast = (name: LocoName, overlay: AnimationClip) => {
        const c = overlayUpperBody(loaded.crouch, overlay)
        c.name = name
        return c
      }
      return {
        ...loaded,
        crouchSpell1: crouchCast('crouchSpell1', loaded.spell1),
        crouchSpell2: crouchCast('crouchSpell2', loaded.spell2),
        crouchSpell3: crouchCast('crouchSpell3', loaded.spell3),
        crouchSpell4: crouchCast('crouchSpell4', loaded.spell4),
        crouchSpell5: crouchCast('crouchSpell5', loaded.spell5),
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

/**
 * Keep crouched legs/hips from `base`, take spine/arms/hands/fingers from the
 * standing cast so crouch spells are the same Mixamo wave, not Euler keys.
 */
function overlayUpperBody(base: AnimationClip, overlay: AnimationClip) {
  const c = base.clone()
  const byName = new Map(overlay.tracks.map((t) => [t.name, t]))
  const UPPER =
    /(Spine2|LeftShoulder|RightShoulder|LeftArm|RightArm|LeftForeArm|RightForeArm|LeftHand|RightHand|Thumb|Index|Middle|Ring|Pinky)/
  const used = new Set<string>()
  c.tracks = c.tracks.map((t) => {
    if (!UPPER.test(t.name)) return t
    const src = byName.get(t.name)
    if (!src) return t
    used.add(t.name)
    return src.clone()
  })
  for (const [name, track] of byName) {
    if (UPPER.test(name) && !used.has(name)) c.tracks.push(track.clone())
  }
  c.duration = overlay.duration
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
    const planted = /spell/i.test(name) ? 0 : 0.35
    const clip = retargetClipHips(srcClip, src, dst, planted)
    if (name === 'walk') {
      dampenQuatTracks(clip, /(Shoulder|ForeArm|LeftArm|RightArm|LeftHand|RightHand)(?![A-Za-z])/, 0.62)
    }
    if (/spell/i.test(name)) {
      dampenQuatTracks(clip, /(Head|Neck)(?![A-Za-z])/, 0.38)
    }
    // Grafted Remy hands are bound to Hand, not Mixamo finger joints.
    // Playing those tracks shears the mesh into claws.
    clip.tracks = clip.tracks.filter((t) => !/(Thumb|Index|Middle|Ring|Pinky)/i.test(t.name))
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

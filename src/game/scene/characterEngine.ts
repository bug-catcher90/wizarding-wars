import { AnimationClip, AnimationMixer, LoopOnce, LoopRepeat, Object3D, Quaternion, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { rebindToMixamoTemplate, sanitizeMixamoClip } from './mixamoRig'

/**
 * Mixamo X-Bot clips from deevid-mixamo-assets (FBX2glTF, local +Y, T-pose rest).
 * After `rebindToMixamoTemplate` the body plays them as local copies — same
 * path as walk. Spells are Neutral_Idle plus 1H wand-ready / wrist-flick waves.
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
      const fromIdle = (name: LocoName, duration: number) => {
        const c = loaded.idle.clone()
        c.name = name
        c.duration = duration
        return c
      }
      const crouchBody = (name: LocoName, duration: number, walk: boolean) => {
        const c = overlayIdleArms(walk ? loaded.crouchWalk : loaded.crouch, loaded.idle)
        c.name = name
        c.duration = duration
        return c
      }
      return {
        ...loaded,
        crouch: overlayIdleArms(loaded.crouch, loaded.idle),
        crouchWalk: overlayIdleArms(loaded.crouchWalk, loaded.idle),
        spell1: fromIdle('spell1', 1.28),
        spell2: fromIdle('spell2', 1.28),
        spell3: fromIdle('spell3', 1.05),
        spell4: fromIdle('spell4', 1.78),
        spell5: fromIdle('spell5', 1.48),
        crouchSpell1: crouchBody('crouchSpell1', 1.28, false),
        crouchSpell2: crouchBody('crouchSpell2', 1.28, false),
        crouchSpell3: crouchBody('crouchSpell3', 1.05, false),
        crouchSpell4: crouchBody('crouchSpell4', 1.78, false),
        crouchSpell5: crouchBody('crouchSpell5', 1.48, false),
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

/**
 * Plant the clip on our hips. Jump height comes from the body position, so a
 * jump clip must not add its own hop. A roll may dip, but it must not rise
 * above the stand or the exit looks like a jump.
 */
export function retargetClipHips(
  clip: AnimationClip,
  srcHip: Vector3,
  dstHip: Vector3,
  xzKeep = 0.35,
  vertical: 'keep' | 'plant' | 'dip' = 'keep',
) {
  const c = clip.clone()
  const track = c.tracks.find((t) => t.name.endsWith('Hips.position'))
  if (!track) return c
  const v = track.values
  for (let i = 0; i < v.length; i += 3) {
    const dy = v[i + 1] - srcHip.y
    const y = vertical === 'plant' ? 0 : vertical === 'dip' ? Math.min(0, dy) : dy
    v[i] = dstHip.x + (v[i] - srcHip.x) * xzKeep
    v[i + 1] = dstHip.y + y
    v[i + 2] = dstHip.z
  }
  return c
}

/**
 * Mixamo crouch is a rifle ready. Keep the squat, freeze standing-idle arms
 * so the left hand is empty and the right can take a wand grip.
 */
function overlayIdleArms(base: AnimationClip, idle: AnimationClip) {
  const c = base.clone()
  const ARMS =
    /(LeftShoulder|RightShoulder|LeftArm|RightArm|LeftForeArm|RightForeArm|LeftHand|RightHand)(?![A-Za-z])/
  const idleBy = new Map(idle.tracks.map((t) => [t.name, t]))
  c.tracks = c.tracks.filter((t) => !ARMS.test(t.name))
  for (const [name, track] of idleBy) {
    if (!ARMS.test(name)) continue
    const frozen = track.clone()
    const vs = track.getValueSize()
    const first = Array.from(track.values.slice(0, vs))
    frozen.times = new Float32Array([0, c.duration])
    frozen.values = new Float32Array([...first, ...first])
    c.tracks.push(frozen)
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
    const planted = /spell/i.test(name) ? 0 : 0.35
    const clip = retargetClipHips(srcClip, src, dst, planted)
    if (name === 'walk') {
      dampenQuatTracks(clip, /(ForeArm|LeftArm|RightArm|LeftHand|RightHand)(?![A-Za-z])/, 0.62)
      dampenQuatTracks(clip, /(Shoulder|Neck|Head)(?![A-Za-z])/, 0.28)
    }
    if (name === 'run') {
      dampenQuatTracks(clip, /(Shoulder|Neck|Head)(?![A-Za-z])/, 0.18)
    }
    // Nude MakeHuman hands have Mixamo finger groups. Keep those tracks.
    // (Remy grafts were the claw bug; this pipeline does not graft Remy.)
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

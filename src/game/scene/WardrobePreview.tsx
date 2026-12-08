import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  AnimationMixer,
  Group,
  Mesh,
  Object3D,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
  type Texture,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { ARCHETYPE_BY_ID } from '../../data/archetypes'
import type { WardrobeLoadout } from '../../data/wardrobe'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { loadClothesKit, loadDonorScene, type ClothesKit } from './clothesKit'
import {
  bindBodyToMixamo,
  loadLocoKit,
  playLoco,
  type LocoKit,
  type LocoName,
} from './characterEngine'
import {
  attachPreviewWand,
  fitHeightScale,
  measureStandingHeight,
  poseCrouchCast,
  poseCrouchWandReady,
  poseHands,
  poseStandCast,
  poseUnhunch,
  stripMixamoNames,
  uniqueSkinnedGeometry,
} from './mixamoRig'
import { applyBodyShape, bakeBodyMorphs, blendDeltoidSkin, dressOutfit, graftDonorHeadAndHands } from './outfit'

export type Locomotion = LocoName

type Pack = {
  bodyUrl: string
  bodyBuffer: ArrayBuffer
  kit: ClothesKit
  loco: LocoKit
  maps: {
    leatherDiff: Texture
    leatherNor: Texture
    fabricNor: Texture
    fabricRough: Texture
    woolDiff: Texture
    cottonDiff: Texture
  }
}

export type WardrobeRig = {
  holder: Group
  cloned: Object3D
  clips: ReturnType<typeof bindBodyToMixamo>
}

const packCache: Record<string, Pack> = {}

function tile(t: Texture, srgb = false, rep = 4) {
  t.wrapS = t.wrapT = RepeatWrapping
  t.repeat.set(rep, rep)
  t.anisotropy = 8
  if (srgb) t.colorSpace = SRGBColorSpace
  return t
}

export function loadWardrobePack(url: string): Promise<Pack> {
  if (packCache[url]) return Promise.resolve(packCache[url])
  const tex = new TextureLoader()
  return Promise.all([
    fetch(url).then((r) => r.arrayBuffer()),
    loadClothesKit(),
    loadLocoKit(),
    tex.loadAsync('/textures/leather_diff.jpg'),
    tex.loadAsync('/textures/leather_nor.jpg'),
    tex.loadAsync('/textures/fabric_nor.jpg'),
    tex.loadAsync('/textures/fabric_rough.jpg'),
    tex.loadAsync('/textures/wool_diff.jpg'),
    tex.loadAsync('/textures/cotton_diff.jpg'),
  ]).then(([bodyBuffer, kit, loco, leatherDiff, leatherNor, fabricNor, fabricRough, woolDiff, cottonDiff]) => {
    const next: Pack = {
      bodyUrl: url,
      bodyBuffer,
      kit,
      loco,
      maps: {
        leatherDiff: tile(leatherDiff, true, 2),
        leatherNor: tile(leatherNor, false, 2),
        fabricNor: tile(fabricNor, false, 6),
        fabricRough: tile(fabricRough, false, 6),
        woolDiff: tile(woolDiff, true, 6),
        cottonDiff: tile(cottonDiff, true, 8),
      },
    }
    packCache[url] = next
    return next
  })
}

function parseBody(buffer: ArrayBuffer): Promise<Object3D> {
  return new Promise((resolve, reject) => {
    new GLTFLoader().parse(
      buffer.slice(0),
      '',
      (gltf: GLTF) => {
        uniqueSkinnedGeometry(gltf.scene)
        stripMixamoNames(gltf.scene)
        resolve(gltf.scene)
      },
      reject,
    )
  })
}

export async function buildWardrobeFigure(url: string, archetypeId: string, loadout: WardrobeLoadout, pack: Pack): Promise<WardrobeRig> {
  const arch = ARCHETYPE_BY_ID[archetypeId] ?? ARCHETYPE_BY_ID['cinder-warden']
  const frost = arch.id === 'frost-binder'
  const cloned = await parseBody(pack.bodyBuffer)
  applyBodyShape(
    cloned,
    frost ? { feminine: 1, masculine: 0 } : { masculine: 1, feminine: 0, muscular: 0 },
  )
  bakeBodyMorphs(cloned)
  cloned.updateMatrixWorld(true)
  dressOutfit(
    cloned,
    {
      hair: arch.hair,
      skin: arch.skin,
      shirt: frost ? '#f4f6f8' : '#f7f7f4',
      trousers: '#111113',
      shoes: '#1c1410',
      robe: arch.cloak,
    },
    pack.maps,
    loadout,
    pack.kit,
  )
  const clips = bindBodyToMixamo(cloned, pack.loco)
  blendDeltoidSkin(cloned)
  attachPreviewWand(cloned)
  const donor = cloneSkinned(await loadDonorScene(frost))
  uniqueSkinnedGeometry(donor)
  stripMixamoNames(donor)
  donor.updateMatrixWorld(true)
  graftDonorHeadAndHands(cloned, donor, arch.skin, { hair: !!loadout.hair })
  cloned.updateMatrixWorld(true)
  const dim = measureStandingHeight(cloned)
  const targetH = frost ? 1.68 : 1.78
  const fit = fitHeightScale(dim.height, targetH)
  const holder = new Group()
  holder.add(cloned)
  holder.scale.setScalar(fit)
  holder.position.set(0, -dim.minY * fit, 0)
  holder.userData.baseY = -dim.minY * fit
  holder.userData.wardrobeFigure = true
  cloned.traverse((o) => {
    const mesh = o as Mesh
    if (mesh.isMesh) mesh.frustumCulled = false
  })
  console.log('[wardrobe-rig]', {
    url,
    fit: +fit.toFixed(3),
    minY: +dim.minY.toFixed(3),
    height: +dim.height.toFixed(3),
    hair: loadout.hair,
    clips: Object.keys(clips),
  })
  return { holder, cloned, clips }
}

export function WardrobeFigure({
  rig,
  yaw,
  locomotion,
}: {
  rig: WardrobeRig
  yaw: number
  locomotion: Locomotion
}) {
  const mixer = useMemo(() => new AnimationMixer(rig.cloned), [rig.cloned])
  const actions = useMemo(() => {
    const map: Record<string, ReturnType<AnimationMixer['clipAction']>> = {}
    for (const [name, clip] of Object.entries(rig.clips)) map[name] = mixer.clipAction(clip)
    return map
  }, [rig.clips, mixer])
  const current = useRef({ name: '' })

  useEffect(() => {
    current.current.name = ''
    playLoco(mixer, actions, current.current, 'idle', 0, { loop: true })
    return () => {
      mixer.stopAllAction()
      current.current.name = ''
    }
  }, [actions, mixer])

  useEffect(() => {
    playLoco(
      mixer,
      actions,
      current.current,
      locomotion,
      /spell/i.test(locomotion) ? 0.12 : 0.18,
      { loop: true },
    )
  }, [actions, mixer, locomotion])

  useFrame((_, dt) => {
    const debug = window as Window & { __WW_ROOT__?: Object3D; __WW_T__?: number }
    debug.__WW_ROOT__ = rig.cloned
    const act = actions[locomotion]
    if (act && debug.__WW_T__ != null) {
      for (const [name, a] of Object.entries(actions)) {
        if (!a) continue
        if (name === locomotion) {
          a.enabled = true
          a.paused = true
          a.setEffectiveWeight(1)
          a.time = debug.__WW_T__ * Math.max(0.01, a.getClip().duration)
        } else {
          a.setEffectiveWeight(0)
          a.paused = true
        }
      }
      mixer.update(0)
    } else {
      if (act) act.paused = false
      mixer.update(dt)
    }
    const dur = Math.max(0.01, act?.getClip().duration ?? 1)
    const t = debug.__WW_T__ ?? (act ? (act.time % dur) / dur : 0)
    if (locomotion === 'idle' || locomotion === 'walk' || locomotion === 'run') poseUnhunch(rig.cloned)
    if (locomotion === 'crouch' || locomotion === 'crouchWalk') poseCrouchWandReady(rig.cloned)
    if (locomotion === 'spell1') poseStandCast(rig.cloned, 'ltr', t)
    if (locomotion === 'spell2') poseStandCast(rig.cloned, 'rtl', t)
    if (locomotion === 'spell3') poseStandCast(rig.cloned, 'point', t)
    if (locomotion === 'spell4') poseStandCast(rig.cloned, 'lift', t)
    if (locomotion === 'spell5') poseStandCast(rig.cloned, 'slam', t)
    if (locomotion === 'crouchSpell1') poseCrouchCast(rig.cloned, 'ltr', t)
    if (locomotion === 'crouchSpell2') poseCrouchCast(rig.cloned, 'rtl', t)
    if (locomotion === 'crouchSpell3') poseCrouchCast(rig.cloned, 'point', t)
    if (locomotion === 'crouchSpell4') poseCrouchCast(rig.cloned, 'lift', t)
    if (locomotion === 'crouchSpell5') poseCrouchCast(rig.cloned, 'slam', t)
    if (!/^(walk|run|jump|roll)$/.test(locomotion)) poseHands(rig.cloned)
    rig.holder.rotation.y = yaw
  })
  return <primitive object={rig.holder} />
}

export function disposeFigure(object: Object3D) {
  object.traverse((o) => {
    const mesh = o as Mesh
    if (!mesh.isMesh || !mesh.userData.generatedOutfit) return
    mesh.geometry.dispose()
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    mats.forEach((m) => m.dispose())
  })
}

export function disposeRig(rig: WardrobeRig) {
  disposeFigure(rig.holder)
}

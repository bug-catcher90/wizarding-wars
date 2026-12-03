import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  AnimationMixer,
  Group,
  LoopRepeat,
  Mesh,
  Object3D,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
  type Texture,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { ARCHETYPE_BY_ID } from '../../data/archetypes'
import type { WardrobeLoadout } from '../../data/wardrobe'
import { loadClothesKit, type ClothesKit } from './clothesKit'
import {
  captureWorldBind,
  fitHeightScale,
  measureStandingHeight,
  poseNaturalStand,
  poseWalkArms,
  retargetLocalCopy,
  sanitizeMixamoClip,
  stripMixamoNames,
  type BindPose,
} from './mixamoRig'
import { applyBodyShape, bakeBodyMorphs, dressOutfit } from './outfit'

export type Locomotion = 'idle' | 'walk'

type Pack = {
  gltf: GLTF
  xbot: GLTF
  kit: ClothesKit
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
  driver: Object3D
  clips: ReturnType<typeof sanitizeMixamoClip>[]
  srcBind: BindPose
  dstBind: BindPose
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
  const gltfLoader = new GLTFLoader()
  const tex = new TextureLoader()
  return Promise.all([
    gltfLoader.loadAsync(url),
    gltfLoader.loadAsync('/models/xbot.glb'),
    loadClothesKit(),
    tex.loadAsync('/textures/leather_diff.jpg'),
    tex.loadAsync('/textures/leather_nor.jpg'),
    tex.loadAsync('/textures/fabric_nor.jpg'),
    tex.loadAsync('/textures/fabric_rough.jpg'),
    tex.loadAsync('/textures/wool_diff.jpg'),
    tex.loadAsync('/textures/cotton_diff.jpg'),
  ]).then(([gltf, xbot, kit, leatherDiff, leatherNor, fabricNor, fabricRough, woolDiff, cottonDiff]) => {
    const next: Pack = {
      gltf,
      xbot,
      kit,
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

export function buildWardrobeFigure(url: string, archetypeId: string, loadout: WardrobeLoadout, pack: Pack): WardrobeRig {
  const arch = ARCHETYPE_BY_ID[archetypeId] ?? ARCHETYPE_BY_ID['cinder-warden']
  const frost = arch.id === 'frost-binder'
  const cloned = cloneSkinned(pack.gltf.scene)
  const driver = cloneSkinned(pack.xbot.scene)
  stripMixamoNames(cloned)
  stripMixamoNames(driver)
  applyBodyShape(
    cloned,
    frost ? { feminine: 1, masculine: 0 } : { masculine: 1, feminine: 0, muscular: 0.35 },
  )
  bakeBodyMorphs(cloned)
  cloned.updateMatrixWorld(true)
  driver.updateMatrixWorld(true)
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
  cloned.updateMatrixWorld(true)
  const dstBind = captureWorldBind(cloned)
  const srcBind = captureWorldBind(driver)
  const dim = measureStandingHeight(cloned)
  const targetH = frost ? 1.68 : 1.78
  const fit = fitHeightScale(dim.height, targetH)
  const holder = new Group()
  holder.add(cloned)
  holder.scale.setScalar(fit)
  holder.position.set(0, -dim.minY * fit, 0)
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
    clips: pack.xbot.animations.map((c) => c.name),
  })
  return {
    holder,
    cloned,
    driver,
    clips: pack.xbot.animations.map(sanitizeMixamoClip),
    srcBind,
    dstBind,
  }
}

function clipAction(
  actions: Record<string, ReturnType<AnimationMixer['clipAction']>>,
  want: string,
) {
  if (actions[want]) return actions[want]
  const hit = Object.keys(actions).find((name) => name.toLowerCase().includes(want))
  return hit ? actions[hit] : undefined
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
  const mixer = useMemo(() => new AnimationMixer(rig.driver), [rig.driver])
  const actions = useMemo(() => {
    const map: Record<string, ReturnType<AnimationMixer['clipAction']>> = {}
    for (const clip of rig.clips) map[clip.name] = mixer.clipAction(clip)
    return map
  }, [rig.clips, mixer])
  const current = useRef<string>('')

  useEffect(() => {
    const idle = clipAction(actions, 'idle')
    idle?.reset().setLoop(LoopRepeat, Infinity).setEffectiveTimeScale(0.85).play()
    current.current = 'idle'
    return () => {
      mixer.stopAllAction()
      current.current = ''
    }
  }, [actions, mixer])

  useEffect(() => {
    const want = locomotion === 'walk' ? 'walk' : 'idle'
    if (want === current.current) return
    const next = clipAction(actions, want)
    const prev = current.current ? clipAction(actions, current.current) : undefined
    if (!next) return
    next.reset().setLoop(LoopRepeat, Infinity).setEffectiveTimeScale(want === 'idle' ? 0.85 : 1).fadeIn(0.16).play()
    prev?.fadeOut(0.14)
    current.current = want
  }, [actions, locomotion])

  useFrame((_, dt) => {
    mixer.update(dt)
    retargetLocalCopy(rig.driver, rig.cloned, rig.srcBind, rig.dstBind)
    if (locomotion === 'walk') poseWalkArms(rig.cloned, rig.driver)
    else poseNaturalStand(rig.cloned)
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

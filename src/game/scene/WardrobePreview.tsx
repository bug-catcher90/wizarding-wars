import { useFrame } from '@react-three/fiber'
import {
  AnimationMixer,
  Box3,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  LoopRepeat,
  Mesh,
  Object3D,
  RepeatWrapping,
  SkinnedMesh,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
  type Texture,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { ARCHETYPE_BY_ID } from '../../data/archetypes'
import type { WardrobeLoadout } from '../../data/wardrobe'
import {
  captureWorldBind,
  measureStandingHeight,
  retargetBindDelta,
  sanitizeMixamoClip,
  stripMixamoNames,
} from './mixamoRig'
import { dressOutfit } from './outfit'

type Pack = {
  gltf: GLTF
  xbot: GLTF
  maps: {
    leatherDiff: Texture
    leatherNor: Texture
    fabricNor: Texture
    fabricRough: Texture
    woolDiff: Texture
    cottonDiff: Texture
  }
}

const packCache: Record<string, Pack> = {}
const _box = new Box3()
const _size = new Vector3()
const _v = new Vector3()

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
    tex.loadAsync('/textures/leather_diff.jpg'),
    tex.loadAsync('/textures/leather_nor.jpg'),
    tex.loadAsync('/textures/fabric_nor.jpg'),
    tex.loadAsync('/textures/fabric_rough.jpg'),
    tex.loadAsync('/textures/wool_diff.jpg'),
    tex.loadAsync('/textures/cotton_diff.jpg'),
  ]).then(([gltf, xbot, leatherDiff, leatherNor, fabricNor, fabricRough, woolDiff, cottonDiff]) => {
    const next: Pack = {
      gltf,
      xbot,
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

function bakeMesh(sk: Mesh | SkinnedMesh): Mesh | null {
  if (!sk.visible) return null
  sk.updateWorldMatrix(true, false)
  const geo = sk.geometry.clone() as BufferGeometry
  const skinned = sk as SkinnedMesh
  if (skinned.isSkinnedMesh && geo.attributes.skinIndex && geo.attributes.position) {
    const pos = geo.attributes.position
    const baked = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      _v.fromBufferAttribute(pos, i)
      skinned.applyBoneTransform(i, _v)
      baked[i * 3] = _v.x
      baked[i * 3 + 1] = _v.y
      baked[i * 3 + 2] = _v.z
    }
    geo.setAttribute('position', new Float32BufferAttribute(baked, 3))
    geo.deleteAttribute('skinIndex')
    geo.deleteAttribute('skinWeight')
  }
  geo.applyMatrix4(sk.matrixWorld)
  geo.computeVertexNormals()
  const srcMat = Array.isArray(sk.material) ? sk.material[0] : sk.material
  const mesh = new Mesh(geo, srcMat.clone())
  mesh.frustumCulled = false
  mesh.name = sk.name
  return mesh
}

export function buildWardrobeFigure(url: string, archetypeId: string, loadout: WardrobeLoadout, pack: Pack) {
  const arch = ARCHETYPE_BY_ID[archetypeId] ?? ARCHETYPE_BY_ID['cinder-warden']
  const frost = arch.id === 'frost-binder'
  const cloned = cloneSkinned(pack.gltf.scene)
  const driver = cloneSkinned(pack.xbot.scene)
  stripMixamoNames(cloned)
  stripMixamoNames(driver)
  cloned.updateMatrixWorld(true)
  driver.updateMatrixWorld(true)
  const dstBind = captureWorldBind(cloned)
  const srcBind = captureWorldBind(driver)
  dressOutfit(
    cloned,
    {
      hair: arch.hair,
      skin: arch.skin,
      shirt: frost ? '#f4f6f8' : '#f4f1ea',
      trousers: frost ? '#1a2436' : '#2c2a32',
      shoes: '#2a1810',
      robe: arch.cloak,
    },
    pack.maps,
    loadout,
  )
  const clips = pack.xbot.animations.map(sanitizeMixamoClip)
  const mixer = new AnimationMixer(driver)
  const clip = clips.find((c) => /idle/i.test(c.name)) ?? clips[0]
  if (clip) mixer.clipAction(clip).setLoop(LoopRepeat, Infinity).play()
  mixer.update(0.35)
  retargetBindDelta(driver, cloned, srcBind, dstBind)
  cloned.updateMatrixWorld(true)

  const holder = new Group()
  cloned.traverse((obj) => {
    const mesh = obj as Mesh
    if (!mesh.isMesh) return
    const baked = bakeMesh(mesh)
    if (baked) holder.add(baked)
  })
  holder.updateMatrixWorld(true)
  _box.setFromObject(holder)
  _box.getSize(_size)
  const targetH = frost ? 1.68 : 1.78
  const s = _size.y > 0.01 ? targetH / _size.y : 1
  holder.scale.setScalar(s)
  holder.position.set(0, -_box.min.y * s, 0)
  holder.userData.wardrobeFigure = true
  console.log('[wardrobe-bake]', {
    url,
    size: [_size.x, _size.y, _size.z].map((n) => +n.toFixed(3)),
    s: +s.toFixed(3),
    minY: +_box.min.y.toFixed(3),
    children: holder.children.map((c) => c.name),
    unskinnedH: measureStandingHeight(cloned).height,
  })
  return holder
}

export function WardrobeFigure({ object, yaw }: { object: Group; yaw: number }) {
  useFrame(() => {
    object.rotation.y = yaw
  })
  return <primitive object={object} />
}

export function disposeFigure(object: Object3D) {
  object.traverse((o) => {
    const mesh = o as Mesh
    if (!mesh.isMesh) return
    mesh.geometry.dispose()
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    mats.forEach((m) => m.dispose())
  })
}

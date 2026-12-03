import { useFrame } from '@react-three/fiber'
import {
  Box3,
  BufferGeometry,
  Group,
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
import { loadClothesKit, type ClothesKit } from './clothesKit'
import { measureStandingHeight, poseNaturalStand, stripMixamoNames } from './mixamoRig'
import { applyBodyShape, bakeBodyMorphs, dressOutfit } from './outfit'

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

const _bakeV = new Vector3()

function bakeMesh(sk: Mesh | SkinnedMesh): Mesh | null {
  if (!sk.visible) return null
  sk.updateWorldMatrix(true, false)
  const geo = sk.geometry.clone() as BufferGeometry
  const pos = geo.attributes.position
  const skinned = sk as SkinnedMesh
  const inf = skinned.morphTargetInfluences
  const morphs = geo.morphAttributes.position
  if (inf && morphs?.length) {
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i)
      let y = pos.getY(i)
      let z = pos.getZ(i)
      for (let m = 0; m < inf.length; m++) {
        const w = inf[m]
        if (!w || !morphs[m]) continue
        x += morphs[m].getX(i) * w
        y += morphs[m].getY(i) * w
        z += morphs[m].getZ(i) * w
      }
      pos.setXYZ(i, x, y, z)
    }
  }
  if (skinned.isSkinnedMesh && skinned.skeleton && skinned.geometry.attributes.skinIndex) {
    skinned.skeleton.update()
    const src = inf && morphs?.length ? pos : skinned.geometry.attributes.position
    for (let i = 0; i < pos.count; i++) {
      _bakeV.fromBufferAttribute(src, i)
      skinned.applyBoneTransform(i, _bakeV)
      pos.setXYZ(i, _bakeV.x, _bakeV.y, _bakeV.z)
    }
  }
  geo.deleteAttribute('skinIndex')
  geo.deleteAttribute('skinWeight')
  geo.morphAttributes = {}
  geo.applyMatrix4(sk.matrixWorld)
  geo.computeVertexNormals()
  const srcMat = Array.isArray(sk.material) ? sk.material[0] : sk.material
  const mesh = new Mesh(geo, srcMat.clone())
  mesh.frustumCulled = false
  mesh.name = sk.name
  mesh.renderOrder = sk.renderOrder
  return mesh
}

export function buildWardrobeFigure(url: string, archetypeId: string, loadout: WardrobeLoadout, pack: Pack) {
  const arch = ARCHETYPE_BY_ID[archetypeId] ?? ARCHETYPE_BY_ID['cinder-warden']
  const frost = arch.id === 'frost-binder'
  const cloned = cloneSkinned(pack.gltf.scene)
  stripMixamoNames(cloned)
  applyBodyShape(
    cloned,
    frost ? { feminine: 1, masculine: 0 } : { masculine: 1, feminine: 0, muscular: 0.35 },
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
  poseNaturalStand(cloned)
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

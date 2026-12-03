import { Object3D } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'

export type ClothesKit = {
  hair: Object3D
  eyebrows: Object3D
  shirt: Object3D
  trousers: Object3D
  shoes: Object3D
  robe: Object3D
}

let kitPromise: Promise<ClothesKit> | null = null

function sceneOf(gltf: GLTF) {
  return gltf.scene
}

const donorCache: Record<string, Promise<Object3D>> = {}

export function donorUrlFor(frost: boolean) {
  return frost ? '/models/mixamo/Megan.glb' : '/models/mixamo/Remy.glb'
}

/** Cached Mixamo donor scene. Clone + uniqueSkinnedGeometry before mutating. */
export function loadDonorScene(frost: boolean): Promise<Object3D> {
  const url = donorUrlFor(frost)
  if (!donorCache[url]) {
    donorCache[url] = new GLTFLoader().loadAsync(url).then((gltf) => gltf.scene)
  }
  return donorCache[url]
}

export function loadClothesKit(): Promise<ClothesKit> {
  if (kitPromise) return kitPromise
  const loader = new GLTFLoader()
  kitPromise = Promise.all([
    loader.loadAsync('/models/human/hair.glb'),
    loader.loadAsync('/models/human/eyebrows.glb'),
    loader.loadAsync('/models/clothes/shirt.glb'),
    loader.loadAsync('/models/clothes/trousers.glb'),
    loader.loadAsync('/models/clothes/shoes.glb'),
    loader.loadAsync('/models/clothes/robe.glb'),
  ]).then(([hair, eyebrows, shirt, trousers, shoes, robe]) => ({
    hair: sceneOf(hair),
    eyebrows: sceneOf(eyebrows),
    shirt: sceneOf(shirt),
    trousers: sceneOf(trousers),
    shoes: sceneOf(shoes),
    robe: sceneOf(robe),
  }))
  return kitPromise
}

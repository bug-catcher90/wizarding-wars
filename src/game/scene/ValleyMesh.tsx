import { useEnvironment, useGLTF, useTexture } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  BoxGeometry,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PointLight,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  type Object3D,
  type Texture,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BAY_FILE } from '../../data/bayManifest'
import { DRESS_FILE } from '../../data/dressManifest'
import { KIT_FILE } from '../../data/kitManifest'
import { buildTerrainChunks } from '../../data/terrainSeal'
import { INSTANCES, LIGHTS, PROPS, RIVER, type Instance, type Prop } from '../../data/valley'
import { assetRecord, composeInstance } from './instanceFit'
import { useCanvasQuality } from '../graphics'
import { useGame } from '../../state/store'

function stamp(tex: Texture, color = true) {
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.colorSpace = color ? SRGBColorSpace : NoColorSpace
  tex.anisotropy = 4
}

function chunkGeometry(items: Prop[]) {
  if (items.length === 0) return null
    const parts = items.flatMap((p) => {
    if (![p.x, p.y, p.z, p.sx, p.sy, p.sz].every(Number.isFinite)) return []
    const g = new BoxGeometry(Math.max(0.02, p.sx), Math.max(0.02, p.sy), Math.max(0.02, p.sz))
    const uv = g.attributes.uv
    // Match terrain pave scale (~world / 3.25) so bridge cobble reads like road splat.
    const period = p.k === 'cobble' ? 3.25 : 2.2
    const uScale = Math.max(p.sx, p.sz) / period
    const vScale = Math.max(0.4, p.sy) / period
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * uScale, uv.getY(i) * vScale)
    if (p.rx) g.rotateX(p.rx)
    if (p.ry) g.rotateY(p.ry)
    if (p.rz) g.rotateZ(p.rz)
    g.translate(p.x, p.y, p.z)
    return [g]
  })
  const merged = mergeGeometries(parts)
  for (const g of parts) g.dispose()
  return merged
}

function kitGeometry(source: Mesh, root: Object3D) {
  source.updateWorldMatrix(true, false)
  root.updateWorldMatrix(true, false)
  const rel = new Matrix4().copy(root.matrixWorld).invert().multiply(source.matrixWorld)
  const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
  const moved = rel.elements.some((value, index) => Math.abs(value - identity[index]) > 1e-5)
  if (!moved) return source.geometry
  const geometry = source.geometry.clone()
  geometry.applyMatrix4(rel)
  return geometry
}

function findMesh(root: Object3D, name: string) {
  const node = root.getObjectByName(name)
  if (!node) return null
  if ((node as Mesh).isMesh) return node as Mesh
  let found: Mesh | null = null
  node.traverse((child) => {
    if (!found && (child as Mesh).isMesh) found = child as Mesh
  })
  return found
}

function Terrain({ maps }: { maps: Record<string, Texture> }) {
  const chunks = useMemo(() => {
    return buildTerrainChunks().map((chunk) => {
      const geo = new BufferGeometry()
      geo.setAttribute('position', new Float32BufferAttribute(chunk.positions, 3))
      geo.setAttribute('splat', new Float32BufferAttribute(chunk.weights, 3))
      geo.setIndex(chunk.indices)
      geo.computeVertexNormals()
      return geo
    })
  }, [])
  const material = useMemo(() => {
    const mat = new MeshStandardMaterial({
      color: '#ffffff',
      map: maps.grass,
      roughness: 0.96,
      metalness: 0,
      side: DoubleSide,
    })
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uGrass = { value: maps.grass }
      shader.uniforms.uDirt = { value: maps.dirt }
      shader.uniforms.uRock = { value: maps.stone }
      shader.uniforms.uPave = { value: maps.cobble }
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vSplat;\nvarying vec3 vWPos;\nvarying vec3 vWNrm;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = splat;\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;')
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvWNrm = normalize(mat3(modelMatrix) * objectNormal);')
      shader.vertexShader = `attribute vec3 splat;\n${shader.vertexShader}`
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vSplat;
          varying vec3 vWPos;
          varying vec3 vWNrm;
          uniform sampler2D uGrass;
          uniform sampler2D uDirt;
          uniform sampler2D uRock;
          uniform sampler2D uPave;
          vec3 tri(sampler2D tex, vec3 p, vec3 n) {
            vec3 bn = abs(n);
            bn /= bn.x + bn.y + bn.z + 0.0001;
            vec3 cx = texture2D(tex, p.yz).rgb;
            vec3 cy = texture2D(tex, p.xz).rgb;
            vec3 cz = texture2D(tex, p.xy).rgb;
            return cx * bn.x + cy * bn.y + cz * bn.z;
          }`,
        )
        .replace(
          '#include <map_fragment>',
          `
          vec3 wn = normalize(vWNrm);
          float slope = smoothstep(0.18, 0.52, 1.0 - clamp(wn.y, 0.0, 1.0));
          vec3 p = vWPos / 2.6;
          vec3 grass = tri(uGrass, p, wn);
          float grassLuma = dot(grass, vec3(0.25, 0.62, 0.13));
          grass = mix(vec3(grassLuma * 0.78, grassLuma * 0.84, grassLuma * 0.62), grass, 0.32);
          vec3 dirt = tri(uDirt, p * 0.85, wn);
          vec3 rock = tri(uRock, p * 0.7, wn);
          vec3 pave = tri(uPave, p * 0.8, wn);
          float wP = vSplat.r;
          float wG = vSplat.g;
          float wD = vSplat.b;
          float sum = max(0.001, wP + wG + wD);
          vec3 albedo = (pave * wP + grass * wG + dirt * wD) / sum;
          albedo = mix(albedo, rock, slope * (1.0 - wP));
          diffuseColor.rgb *= albedo;
          `,
        )
    }
    mat.customProgramCacheKey = () => 'valley-splat'
    return mat
  }, [maps])
  return (
    <group>
      {chunks.map((geo, i) => (
        <mesh key={i} geometry={geo} material={material} receiveShadow />
      ))}
    </group>
  )
}

function Water() {
  const material = useMemo(() => {
    const mat = new MeshStandardMaterial({ color: '#3e92c2', transparent: true, opacity: 0.72, roughness: 0.18, metalness: 0.08 })
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = { value: 0 }
      mat.userData.shader = shader
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vFlow;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlow = (modelMatrix * vec4(transformed, 1.0)).xyz;')
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vFlow;\nuniform float uTime;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           float ripple = sin(vFlow.x * 0.45 + uTime * 1.3) * sin(vFlow.z * 0.28 - uTime * 0.8);
           diffuseColor.rgb += vec3(0.06, 0.09, 0.07) * ripple;`,
        )
    }
    return mat
  }, [])
  useFrame(({ clock }) => {
    const shader = material.userData.shader as { uniforms: { uTime: { value: number } } } | undefined
    if (shader) shader.uniforms.uTime.value = clock.elapsedTime
  })
  const geo = useMemo(() => {
    const half = 5
    const positions: number[] = []
    const indices: number[] = []
    for (let i = 0; i < RIVER.length; i++) {
      const prev = RIVER[Math.max(0, i - 1)]
      const next = RIVER[Math.min(RIVER.length - 1, i + 1)]
      let dx = next[0] - prev[0]
      let dz = next[1] - prev[1]
      const len = Math.hypot(dx, dz) || 1
      dx /= len
      dz /= len
      const y = 0.46
      positions.push(RIVER[i][0] - dz * half, y, RIVER[i][1] + dx * half)
      positions.push(RIVER[i][0] + dz * half, y, RIVER[i][1] - dx * half)
    }
    for (let i = 0; i < RIVER.length - 1; i++) {
      const a = i * 2
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(positions, 3))
    g.setIndex(indices)
    g.computeVertexNormals()
    return g
  }, [])
  return <mesh geometry={geo} material={material} />
}

function keepPlant(item: Instance, foliage: number) {
  if (foliage >= 0.99) return true
  const soft = item.asset.startsWith('tree') || item.asset === 'canopy' || item.asset === 'grass' || item.asset === 'shrub' || item.asset === 'reed' || item.asset === 'flower'
  if (!soft) return true
  const n = Math.sin(item.x * 12.9898 + item.z * 78.233) * 43758.5453
  return n - Math.floor(n) < foliage
}

const SOLID = new Set(['stone', 'plaster', 'timber', 'clay', 'slate', 'wood', 'dirt', 'cobble'])
const windTime = { value: 0 }
const flameTime = { value: 0 }
const flameAmp = { value: 1 }
const flameMats = new Map<string, MeshStandardMaterial>()

function dressFlame(source: MeshStandardMaterial, kind: 'flame' | 'ember') {
  const key = `${source.uuid}:${kind}`
  const cached = flameMats.get(key)
  if (cached) return cached
  const mat = source.clone()
  mat.emissive = new Color(kind === 'flame' ? '#ff7a28' : '#ff4d14')
  mat.emissiveIntensity = kind === 'flame' ? 3.8 : 2.6
  mat.toneMapped = false
  mat.side = DoubleSide
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFlame = flameTime
    shader.uniforms.uAmp = flameAmp
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uFlame;\nuniform float uAmp;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float flick = sin(uFlame * 8.4 + position.x * 19.0 + position.y * 13.0);
         float sway = cos(uFlame * 6.1 + position.z * 15.0);
         transformed.x += flick * 0.011 * uAmp;
         transformed.z += sway * 0.008 * uAmp;`,
      )
  }
  mat.customProgramCacheKey = () => `flame-${kind}`
  flameMats.set(key, mat)
  return mat
}

function windLeaf(material: MeshStandardMaterial) {
  if (material.userData.wind) return
  material.userData.wind = true
  const previous = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    previous?.(shader, renderer)
    shader.uniforms.uWind = windTime
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWind;')
      .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       #ifdef USE_INSTANCING
       vec3 windP = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
       #else
       vec3 windP = vec3(0.0);
       #endif
       float gust = sin(uWind * 1.25 + windP.x * 0.31 + windP.z * 0.22);
       float lift = smoothstep(-0.2, 0.85, transformed.y);
       transformed.x += gust * 0.045 * lift;
       transformed.z += gust * 0.03 * lift;`,
    )
  }
  const prior = material.customProgramCacheKey.bind(material)
  material.customProgramCacheKey = () => `${prior()}:wind`
}

function KitBatch({ geometry, material, items, shadow }: { geometry: BufferGeometry; material: MeshStandardMaterial; items: Instance[]; shadow: boolean }) {
  const ref = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const matrix = new Matrix4()
    items.forEach((item, index) => {
      composeInstance(item, matrix)
      mesh.setMatrixAt(index, matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
    if (!geometry.boundingSphere) geometry.computeBoundingSphere()
    mesh.computeBoundingSphere()
  }, [geometry, items])
  return <instancedMesh ref={ref} args={[geometry, material, items.length]} castShadow={shadow} receiveShadow />
}

function ValleyLights({ calm }: { calm: boolean }) {
  const refs = useRef<Array<PointLight | null>>([])
  useFrame(() => {
    const t = flameTime.value
    LIGHTS.forEach((lamp, i) => {
      const light = refs.current[i]
      if (!light) return
      const base = lamp.intensity ?? 7
      const warm = (lamp.color ?? '#ffc48a').toLowerCase().startsWith('#ff')
      const wobble = !calm && warm ? Math.sin(t * 7.2 + i * 1.7) * 0.055 + Math.sin(t * 12.6 + i * 0.6) * 0.028 : 0
      light.intensity = base * (1 + wobble)
    })
  })
  return (
    <>
      {LIGHTS.map((lamp, i) => (
        <pointLight
          key={`lamp-${i}`}
          ref={(node) => {
            refs.current[i] = node
          }}
          position={[lamp.x, lamp.y, lamp.z]}
          color={lamp.color ?? '#ffc48a'}
          intensity={lamp.intensity ?? 7}
          distance={lamp.distance ?? 14}
          decay={2}
        />
      ))}
    </>
  )
}

export function ValleyMesh() {
  const foliage = useCanvasQuality().foliage
  const reduced = useGame((s) => s.settings.reducedMotion)
  useFrame(({ clock }) => {
    windTime.value = clock.elapsedTime
    flameTime.value = clock.elapsedTime
    flameAmp.value = reduced ? 0 : 1
  })
  const gltf = useGLTF(KIT_FILE)
  const dress = useGLTF(DRESS_FILE)
  const bay = useGLTF(BAY_FILE)
  const glassSky = useEnvironment({ files: '/textures/ollivanders/src/kloofendal_48d_partly_cloudy_puresky_1k.hdr' })
  const maps = useTexture({
    plaster: '/textures/generated/plaster.jpg',
    clay: '/textures/generated/clay.jpg',
    timber: '/textures/generated/timber.jpg',
    dirt: '/textures/generated/dirt.jpg',
    grass: '/textures/generated/grass.jpg',
    stone: '/textures/stone_diff.jpg',
    slate: '/textures/slate_diff.jpg',
    cobble: '/textures/cobble_diff.jpg',
    stoneNor: '/textures/stone_nor.jpg',
    stoneRough: '/textures/stone_rough.jpg',
    cobbleNor: '/textures/cobble_nor.jpg',
    cobbleRough: '/textures/cobble_rough.jpg',
    slateNor: '/textures/slate_nor.jpg',
    // Ollivanders materials pass — dedicated sets (HL-quiet weathering)
    olliStone: '/textures/ollivanders/stone_diff.jpg',
    olliStoneNor: '/textures/ollivanders/stone_nor.png',
    olliStoneRough: '/textures/ollivanders/stone_rough.jpg',
    olliSlate: '/textures/ollivanders/slate_diff.jpg',
    olliSlateNor: '/textures/ollivanders/slate_nor.png',
    olliTimber: '/textures/ollivanders/timber_diff.jpg',
    olliWalnut: '/textures/ollivanders/furniture_diff.jpg?v=interior33b',
    olliWalnutNor: '/textures/ollivanders/furniture_nor.png?v=interior33b',
    olliWalnutRough: '/textures/ollivanders/furniture_rough.jpg?v=interior33b',
    olliFloor: '/textures/ollivanders/floor_diff.jpg?v=interior33b',
    olliInk: '/textures/ollivanders/ink_diff.jpg',
    olliTimberNor: '/textures/ollivanders/timber_nor.png',
    olliTimberRough: '/textures/ollivanders/timber_rough.jpg',
    olliPlaster: '/textures/ollivanders/plaster_diff.jpg',
    olliPlasterNor: '/textures/ollivanders/plaster_nor.png',
    olliPlasterRough: '/textures/ollivanders/plaster_rough.jpg',
    olliPlasterHeight: '/textures/ollivanders/plaster_height.png',
    olliStoneHeight: '/textures/ollivanders/stone_height.png',
    olliTimberHeight: '/textures/ollivanders/timber_height.png',
    olliSlateRough: '/textures/ollivanders/slate_rough.jpg',
    olliSlateHeight: '/textures/ollivanders/slate_height.png',
    olliGlassRough: '/textures/ollivanders/glass_rough.jpg',
    olliIron: '/textures/ollivanders/iron_diff.jpg',
    olliIronRough: '/textures/ollivanders/iron_rough.jpg',
    olliHay: '/textures/ollivanders/hay_diff.jpg',
    olliCase: '/textures/ollivanders/case_surface.png',
  })
  const built = useMemo(() => {
    for (const [name, tex] of Object.entries(maps))
      stamp(tex, !/(Nor|Rough|Height)$/.test(name))
    const mat = (color: string, map?: Texture, roughness = 0.88, metalness = 0.02, normal?: Texture, rough?: Texture) =>
      new MeshStandardMaterial({
        color,
        map,
        normalMap: normal,
        roughnessMap: rough,
        roughness,
        metalness,
        side: DoubleSide,
      })
    const materials: Record<string, MeshStandardMaterial> = {
      stone: mat('#e4dfd4', maps.stone, 0.92, 0.02, maps.stoneNor, maps.stoneRough),
      plaster: mat('#f4efe4', maps.plaster, 0.94),
      timber: mat('#c48955', maps.timber, 0.78),
      clay: mat('#d4653c', maps.clay, 0.82),
      slate: mat('#8b93a0', maps.slate, 0.74, 0.06, maps.slateNor),
      wood: mat('#c4925c', maps.timber, 0.8),
      dirt: mat('#c4a06a', maps.dirt, 0.96),
      cobble: mat('#d4cfc4', maps.cobble, 0.92, 0.02, maps.cobbleNor, maps.cobbleRough),
      leaf: mat('#3f7a32', maps.grass, 0.86),
      wheat: mat('#d7b44a', maps.grass, 0.86),
      hay: mat('#ffffff', maps.olliHay, 0.96),
      herb: mat('#5ea84a', maps.grass, 0.84),
      cloth: mat('#9a3d4c', undefined, 0.84),
      metal: mat('#b7bcc2', undefined, 0.32, 0.45),
      glow: new MeshStandardMaterial({ color: '#ffc27a', emissive: '#ff9b3a', emissiveIntensity: 1.6, roughness: 0.35, side: DoubleSide }),
      bottle: new MeshStandardMaterial({
        color: '#7ddeaf',
        transparent: true,
        opacity: 0.82,
        roughness: 0.18,
        side: DoubleSide,
      }),
      glass: new MeshStandardMaterial({
        color: '#6a8078',
        transparent: true,
        opacity: 0.38,
        roughness: 0.12,
        metalness: 0.02,
        depthWrite: false,
        side: DoubleSide,
      }),
      water: mat('#5aa4cc', undefined, 0.2, 0.1),
      plasterFoam: mat('#f4f7fb', maps.plaster, 0.7),
    }
    const groups = new Map<string, Prop[]>()
    for (const prop of PROPS) {
      if (prop.draw === false) continue
      const kind = prop.k === 'plaster' && prop.z > 120 ? 'plasterFoam' : prop.k
      const cell = `${kind}:${Math.floor((prop.x + 120) / 60)}:${Math.floor((prop.z + 120) / 60)}`
      const list = groups.get(cell)
      if (list) list.push(prop)
      else groups.set(cell, [prop])
    }
    const meshes: Array<{ geo: BufferGeometry; kind: string; shadow: boolean }> = []
    for (const [cell, items] of groups) {
      const kind = cell.split(':')[0]
      const geo = chunkGeometry(items)
      if (!geo) continue
      meshes.push({ geo, kind, shadow: SOLID.has(kind) })
    }
    const batches = new Map<string, Instance[]>()
    for (const item of INSTANCES) {
      const cell = `${item.asset}:${Math.floor((item.x + 120) / 60)}:${Math.floor((item.z + 120) / 60)}`
      const list = batches.get(cell)
      if (list) list.push(item)
      else batches.set(cell, [item])
    }
    const kits: Array<{ key: string; geometry: BufferGeometry; material: MeshStandardMaterial; items: Instance[]; shadow: boolean }> = []
    for (const [key, items] of batches) {
      const asset = items[0].asset
      const record = assetRecord(asset)
      const parts = record?.parts?.length ? record.parts : [{ node: record?.node ?? asset, material: record?.material ?? 'wood' }]
      for (const part of parts) {
        if (part.node.startsWith('bay_ollivanders__door_') || part.node === 'bay_ollivanders__counter_lid') continue
        const hosts: Array<[Object3D, Mesh | null]> = [
          [gltf.scene, findMesh(gltf.scene, part.node)],
          [dress.scene, findMesh(dress.scene, part.node)],
          [bay.scene, findMesh(bay.scene, part.node)],
        ]
        const hosted = hosts.find((entry) => entry[1])
        if (!hosted || !hosted[1]) continue
        const source = hosted[1]
        const geometry = kitGeometry(source, hosted[0])
        const embedded = source.material
        const embeddedMat = (Array.isArray(embedded) ? embedded[0] : embedded) as MeshStandardMaterial | undefined
        let material = part.material === 'source' && embeddedMat?.isMeshStandardMaterial ? embeddedMat : (materials[part.material] ?? materials.wood)
        if (part.material === 'source' && material) {
          material.side = DoubleSide
          if (material.alphaTest > 0) material.transparent = false
        }
        const innTint: Record<string, string> = {
          'bay_inn__plaster': '#f4e7d2',
          'bay_inn__timber': '#3d2414',
          'bay_inn__paint': '#7a1e28',
          'bay_inn__soot': '#24160f',
          'bay_inn__teal': '#3e5c66',
          // Near-white multipliers — ollivanders PBR maps carry weathering
          'bay_ollivanders__sage': '#ffffff',
          'bay_ollivanders__timber': '#ffffff',
          'bay_ollivanders__paint': '#b88868',
          'bay_ollivanders__gold': '#e0b24a',
          'bay_ollivanders__gilt': '#7a6234',
          'bay_ollivanders__ink': '#ffffff',
          'bay_ollivanders__leaf': '#3a7a32',
          'bay_ollivanders__moss': '#4a8a3a',
          'bay_ollivanders__bloom': '#8a6ab0',
          'bay_ollivanders__stone': '#ffffff',
          'bay_ollivanders__slate': '#f2f3f4',
          'bay_ollivanders__wood': '#6a4e36',
          'bay_ollivanders__plaster': '#ffffff',
          'bay_wand_counter__paint': '#1a2038',
          'bay_wand_shelf__label': '#c4a574',
          'bay_wand_shelf__burgundy': '#c44a3a',
          'bay_wand_shelf__olive': '#6a8a40',
          'bay_wand_shelf__tan': '#d4a060',
          'bay_wand_shelf__black': '#2a2018',
          'bay_wand_box__label': '#6a5238',
          'bay_wand_pot__leaf': '#3a7a32',
          'bay_wand_coatrack__cloth': '#2a3a6a',
          'bay_wand_bulb__glass': '#ffc878',
          'bay_pippin__plaster': '#efe4d0',
          'bay_pippin__timber': '#3a2412',
          'bay_pippin__paint': '#2f5a38',
        }
        const tint = innTint[part.node]
        if (tint && material.isMeshStandardMaterial) {
          material = material.clone()
          material.color.set(tint)
          material.needsUpdate = true
        }
        // Same rocky wall stone on Ollivanders N/S/E as the other shells (not cobble pavement)
        const stoneNodes = new Set(['bay_inn__stone', 'bay_pippin__stone', 'bay_ollivanders__stone'])
        const slateNodes = new Set(['bay_inn__slate', 'bay_ollivanders__slate', 'bay_pippin__slate'])
        const plasterNodes = new Set(['bay_ollivanders__plaster', 'bay_pippin__plaster', 'bay_ollivanders__sage'])
        const timberNodes = new Set([
          'bay_ollivanders__timber',
          'bay_pippin__timber',
          'bay_ollivanders__wood',
          'bay_ollivanders__joinery',
          'bay_pippin__wood',
          'bay_wand_shelf__wood',
          'bay_wand_counter__wood',
          'bay_wand_counter__top',
          'bay_wand_ladder__wood',
          'bay_wand_box__wood',
          'bay_wand_rack__wood',
          'bay_wand_tools__wood',
          'bay_wand_cage__wood',
          'bay_wand_coatrack__wood',
          'bay_wand_broom__wood',
          'bay_wand_parcel__wood',
        ])
        if (stoneNodes.has(part.node) && material.isMeshStandardMaterial) {
          material = material.clone()
          const olli = part.node === 'bay_ollivanders__stone'
          material.map = olli ? maps.olliStone : maps.stone
          material.normalMap = olli ? maps.olliStoneNor : maps.stoneNor
          material.roughnessMap = olli ? maps.olliStoneRough : maps.stoneRough
          material.color.set(innTint[part.node] ?? '#ffffff')
          material.roughness = olli ? 0.94 : 0.92
          if (material.normalScale) {
            material.normalScale.set(olli ? 0.62 : 1.2, olli ? 0.62 : 1.2)
          }
          if (olli) {
            material.bumpMap = maps.olliStoneHeight
            material.bumpScale = 0.012
            material.vertexColors = true
          }
          material.needsUpdate = true
        }
        if (slateNodes.has(part.node) && material.isMeshStandardMaterial) {
          material = material.clone()
          const olli = part.node === 'bay_ollivanders__slate'
          material.map = olli ? maps.olliSlate : maps.slate
          material.normalMap = olli ? maps.olliSlateNor : maps.slateNor
          material.color.set(innTint[part.node] ?? '#ffffff')
          material.roughness = olli ? 0.86 : 0.82
          if (olli) {
            material.roughnessMap = maps.olliSlateRough
            material.bumpMap = maps.olliSlateHeight
            material.bumpScale = 0.035
            material.vertexColors = true
            if (material.normalScale) material.normalScale.set(0.9, 0.9)
          }
          material.needsUpdate = true
        }
        if (plasterNodes.has(part.node) && material.isMeshStandardMaterial) {
          material = material.clone()
          const olli = part.node.startsWith('bay_ollivanders__')
          material.map = olli ? maps.olliPlaster : maps.plaster
          if (olli) material.normalMap = maps.olliPlasterNor
          material.color.set(innTint[part.node] ?? '#f0e6d4')
          material.roughness = olli ? 0.92 : 0.94
          if (olli) {
            material.roughnessMap = maps.olliPlasterRough
            material.bumpMap = maps.olliPlasterHeight
            material.bumpScale = 0.004
            material.vertexColors = true
            if (material.normalScale) material.normalScale.set(0.4, 0.4)
          }
          material.needsUpdate = true
        }
        const caseTimber = part.node.startsWith('bay_ollivanders__case_') && part.node.endsWith('__timber')
        const olliFurn = part.node.startsWith('bay_ollivanders__furn_')
        const olliJoinery = part.node === 'bay_ollivanders__joinery' || olliFurn
        if ((timberNodes.has(part.node) || caseTimber || olliFurn) && material.isMeshStandardMaterial) {
          material = material.clone()
          const olli = part.node.startsWith('bay_ollivanders__')
          const olliBoards = part.node === 'bay_ollivanders__wood'
          material.map = olliJoinery ? maps.olliWalnut : olliBoards ? maps.olliFloor : olli ? maps.olliTimber : maps.timber
          if (olli && !olliJoinery) {
            material.normalMap = maps.olliTimberNor
            material.roughnessMap = maps.olliTimberRough
            if (material.normalScale) material.normalScale.set(0.85, 0.85)
            material.bumpMap = maps.olliTimberHeight
            material.bumpScale = 0.008
            material.vertexColors = true
          }
          material.color.set(olliJoinery ? '#eef0ee' : olli ? '#ffffff' : '#c48955')
          material.roughness = olliJoinery ? 0.99 : olli ? 0.82 : 0.8
          if (olliJoinery) {
            material.normalMap = maps.olliWalnutNor
            material.roughnessMap = maps.olliWalnutRough
            material.metalness = 0
            material.envMapIntensity = 0.02
            if (material.normalScale) material.normalScale.set(1.0, 1.0)
            material.bumpMap = null
            material.vertexColors = true
          }
          material.needsUpdate = true
        }
        if (
          (part.node.endsWith('__leaf') || part.node.endsWith('__moss')) &&
          material.isMeshStandardMaterial
        ) {
          material = material.clone()
          material.map = maps.grass
          material.color.set(part.node.endsWith('__moss') ? '#5a9a45' : '#3f8a35')
          material.roughness = 0.92
          material.needsUpdate = true
        }
        if (part.node.endsWith('__glass') && material.isMeshStandardMaterial) {
          material = material.clone()
          const olliGlass = part.node.startsWith('bay_ollivanders__')
          if (olliGlass) {
            material.color.set('#c9d5cc')
            material.emissive.set('#000000')
            material.emissiveIntensity = 0
            material.opacity = 0.62
            material.roughnessMap = maps.olliGlassRough
            material.metalness = 0
            material.envMap = glassSky
            material.envMapIntensity = 0.9
            material.roughness = 0.08
          } else {
            material.color.set('#6e5438')
            material.emissive.set('#ffb45a')
            material.emissiveIntensity = 0.22
            material.opacity = 0.55
          }
          material.transparent = true
          material.needsUpdate = true
        }
        if (
          (part.node === 'bay_ollivanders__lamp_desk' ||
            part.node === 'bay_ollivanders__lamp_roof' ||
            part.node === 'bay_ollivanders__shade') &&
          material.isMeshStandardMaterial
        ) {
          material = material.clone()
          material.emissiveIntensity = part.node === 'bay_ollivanders__shade' ? 0.18 : 0.85
          material.toneMapped = true
          material.needsUpdate = true
        }
        if (part.node === 'bay_ollivanders__ink' && material.isMeshStandardMaterial) {
          material = material.clone()
          material.map = maps.olliInk
          material.color.set('#ffffff')
          material.roughness = 0.64
          material.metalness = 0.02
          material.needsUpdate = true
        }
        if (
          (part.node === 'bay_ollivanders__stock' || part.node === 'bay_ollivanders__cloth') &&
          material.isMeshStandardMaterial
        ) {
          material = material.clone()
          material.vertexColors = true
          material.color.set('#ffffff')
          material.metalness = 0
          if (part.node === 'bay_ollivanders__stock') {
            material.map = maps.olliCase
            material.roughness = 0.82
          } else {
            material.roughness = 0.98
            material.envMapIntensity = 0.03
          }
          material.needsUpdate = true
        }
        if (part.node === 'bay_ollivanders__gilt' && material.isMeshStandardMaterial) {
          material = material.clone()
          material.color.set('#c4a05a')
          material.metalness = 0.58
          material.roughness = 0.42
          material.needsUpdate = true
        }
        if (part.node === 'bay_ollivanders__iron' && material.isMeshStandardMaterial) {
          material = material.clone()
          material.map = maps.olliIron
          material.roughnessMap = maps.olliIronRough
          material.color.set('#ffffff')
          material.metalness = 0.86
          material.roughness = 0.55
          material.needsUpdate = true
        }
        if ((part.node.endsWith('__flame') || part.node.endsWith('__ember')) && material.isMeshStandardMaterial) {
          material = dressFlame(material, part.node.endsWith('__ember') ? 'ember' : 'flame')
        }
        const glassy = part.material === 'glass' || part.material === 'glow' || part.material === 'bottle' || material.transparent
        const leafy = material.alphaTest > 0.01
        if (leafy) windLeaf(material)
        const houseWood =
          !part.node.startsWith('bay_inn__') &&
          !part.node.startsWith('bay_ollivanders__') &&
          !part.node.startsWith('bay_pippin__') &&
          !part.node.startsWith('bay_wand_') &&
          (/__(wood|top|panel)$/.test(part.node) ||
            part.node === 'table' ||
            part.node === 'chair' ||
            part.node === 'bench' ||
            part.node === 'stool' ||
            part.node === 'plank')
        const pushKit = (kitItems: Instance[], kitMaterial: MeshStandardMaterial, suffix: string) => {
          if (kitItems.length === 0) return
          kits.push({
            key: `${key}:${part.node}${suffix}`,
            geometry,
            material: kitMaterial,
            items: kitItems,
            shadow: !glassy && !leafy,
          })
        }
        if (houseWood) {
          const inside: Instance[] = []
          const outside: Instance[] = []
          for (const item of items) {
            if (item.x > 7.6 && item.x < 22.4 && item.z > 5.6 && item.z < 20.4) inside.push(item)
            else outside.push(item)
          }
          if (inside.length > 0) {
            const stained = material.clone()
            stained.color.set('#3d2414')
            stained.roughness = Math.min(1, Math.max(stained.roughness, 0.72))
            pushKit(inside, stained, ':oak')
          }
          pushKit(outside, material, '')
        } else {
          pushKit(items, material, '')
        }
      }
    }
    return { materials, meshes, kits }
  }, [gltf, dress, bay, maps, glassSky])

  return (
    <group>
      <Terrain maps={maps} />
      <Water />
      {built.meshes.map((mesh, i) => (
        <mesh key={i} geometry={mesh.geo} material={built.materials[mesh.kind] ?? built.materials.stone} castShadow={mesh.shadow} receiveShadow />
      ))}
      {built.kits.map((batch) => {
        const items = batch.items.filter((item) => keepPlant(item, foliage))
        if (items.length === 0) return null
        return <KitBatch key={`${batch.key}:${items.length}`} geometry={batch.geometry} material={batch.material} items={items} shadow={batch.shadow} />
      })}
      <ValleyLights calm={reduced} />
    </group>
  )
}

useGLTF.preload(KIT_FILE)
useGLTF.preload(DRESS_FILE)
useGLTF.preload(BAY_FILE)

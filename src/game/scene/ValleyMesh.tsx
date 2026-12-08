import { useTexture } from '@react-three/drei'
import { useMemo } from 'react'
import {
  BoxGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  MeshStandardMaterial,
  DoubleSide,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { groundY, LIGHTS, PROPS, RIVER, sampleColor, type Prop } from '../../data/valley'

function stamp(tex: Texture) {
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.colorSpace = SRGBColorSpace
  tex.anisotropy = 4
}

function chunkGeometry(items: Prop[]) {
  if (items.length === 0) return null
  const parts = items.map((p) => {
    const g = new BoxGeometry(Math.max(0.02, p.sx), Math.max(0.02, p.sy), Math.max(0.02, p.sz))
    const uv = g.attributes.uv
    const uScale = Math.max(p.sx, p.sz) / 2.2
    const vScale = Math.max(0.4, p.sy) / 2.2
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * uScale, uv.getY(i) * vScale)
    if (p.rx) g.rotateX(p.rx)
    if (p.ry) g.rotateY(p.ry)
    if (p.rz) g.rotateZ(p.rz)
    g.translate(p.x, p.y, p.z)
    return g
  })
  const merged = mergeGeometries(parts)
  for (const g of parts) g.dispose()
  return merged
}

function Terrain() {
  const chunks = useMemo(() => {
    const out: BufferGeometry[] = []
    const n = 108
    const div = 4
    for (let cz = 0; cz < div; cz++) {
      for (let cx = 0; cx < div; cx++) {
        const x0 = Math.floor((cx * n) / div)
        const x1 = Math.floor(((cx + 1) * n) / div)
        const z0 = Math.floor((cz * n) / div)
        const z1 = Math.floor(((cz + 1) * n) / div)
        const cols = x1 - x0 + 1
        const rows = z1 - z0 + 1
        const positions: number[] = []
        const colors: number[] = []
        const uvs: number[] = []
        const indices: number[] = []
        for (let iz = 0; iz < rows; iz++) {
          for (let ix = 0; ix < cols; ix++) {
            const x = -120 + ((x0 + ix) / n) * 240
            const z = -120 + ((z0 + iz) / n) * 240
            positions.push(x, groundY(x, z), z)
            const [r, g, b] = sampleColor(x, z)
            colors.push(r / 255, g / 255, b / 255)
            uvs.push(x / 9, z / 9)
          }
        }
        for (let iz = 0; iz < rows - 1; iz++) {
          for (let ix = 0; ix < cols - 1; ix++) {
            const a = iz * cols + ix
            indices.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1)
          }
        }
        const geo = new BufferGeometry()
        geo.setAttribute('position', new Float32BufferAttribute(positions, 3))
        geo.setAttribute('color', new Float32BufferAttribute(colors, 3))
        geo.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
        geo.setIndex(indices)
        geo.computeVertexNormals()
        out.push(geo)
      }
    }
    return out
  }, [])
  return (
    <group>
      {chunks.map((geo, i) => (
        <mesh key={i} geometry={geo} receiveShadow castShadow>
          <meshStandardMaterial vertexColors roughness={0.96} metalness={0} side={DoubleSide} />
        </mesh>
      ))}
    </group>
  )
}

function Water() {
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
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial color="#3e92c2" transparent opacity={0.72} roughness={0.18} metalness={0.08} />
    </mesh>
  )
}

function Street() {
  const source = useTexture('/textures/cobble_diff.jpg')
  const cobble = useMemo(() => {
    const tex = source.clone()
    stamp(tex)
    tex.repeat.set(4, 16)
    return tex
  }, [source])
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 2.4, 26]} receiveShadow>
      <planeGeometry args={[7.2, 40]} />
      <meshStandardMaterial map={cobble} roughness={0.94} metalness={0} />
    </mesh>
  )
}

const SOLID = new Set(['stone', 'plaster', 'timber', 'clay', 'slate', 'wood', 'dirt', 'cobble'])

export function ValleyMesh() {
  const maps = useTexture({
    plaster: '/textures/generated/plaster.jpg',
    clay: '/textures/generated/clay.jpg',
    timber: '/textures/generated/timber.jpg',
    dirt: '/textures/generated/dirt.jpg',
    grass: '/textures/generated/grass.jpg',
    stone: '/textures/stone_diff.jpg',
    slate: '/textures/slate_diff.jpg',
    cobble: '/textures/cobble_diff.jpg',
  })
  const built = useMemo(() => {
    for (const tex of Object.values(maps)) stamp(tex)
    const mat = (color: string, map?: Texture, roughness = 0.88, metalness = 0.02, fill = 0.14) =>
      new MeshStandardMaterial({ color, map, roughness, metalness, side: DoubleSide, emissive: color, emissiveIntensity: fill })
    const materials: Record<string, MeshStandardMaterial> = {
      stone: mat('#e4dfd4', maps.stone, 0.9, 0.02, 0.12),
      plaster: mat('#f7f3ea', maps.plaster, 0.94, 0.02, 0.22),
      timber: mat('#c48955', maps.timber, 0.78, 0.02, 0.24),
      clay: mat('#d4653c', maps.clay, 0.82),
      slate: mat('#8b93a0', maps.slate, 0.72, 0.08),
      wood: mat('#c4925c', maps.timber, 0.8, 0.02, 0.22),
      dirt: mat('#c4a06a', maps.dirt, 0.96),
      cobble: mat('#d4cfc4', maps.cobble, 0.9),
      leaf: mat('#4f8f3e', maps.grass, 0.82),
      wheat: mat('#e2c15a', maps.grass, 0.86),
      herb: mat('#73b85a', maps.grass, 0.8),
      cloth: mat('#9a3d4c', undefined, 0.84),
      metal: mat('#b7bcc2', undefined, 0.32, 0.45),
      glow: new MeshStandardMaterial({ color: '#ffc27a', emissive: '#ff9b3a', emissiveIntensity: 1.6, roughness: 0.35, side: DoubleSide }),
      bottle: new MeshStandardMaterial({
        color: '#7ddeaf',
        emissive: '#1c5a3c',
        emissiveIntensity: 0.25,
        transparent: true,
        opacity: 0.82,
        roughness: 0.18,
        side: DoubleSide,
      }),
      glass: new MeshStandardMaterial({
        color: '#d7f3e6',
        transparent: true,
        opacity: 0.4,
        roughness: 0.06,
        metalness: 0.04,
        depthWrite: false,
        side: DoubleSide,
      }),
      water: mat('#5aa4cc', undefined, 0.2, 0.1),
      plasterFoam: mat('#f4f7fb', maps.plaster, 0.7),
    }
    const groups = new Map<string, Prop[]>()
    const arches: Prop[] = []
    for (const prop of PROPS) {
      if (prop.k === 'arch') {
        arches.push(prop)
        continue
      }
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
    return { materials, meshes, arches }
  }, [maps])

  return (
    <group>
      <Terrain />
      <Street />
      <Water />
      {built.meshes.map((mesh, i) => (
        <mesh key={i} geometry={mesh.geo} material={built.materials[mesh.kind] ?? built.materials.stone} castShadow={mesh.shadow} receiveShadow />
      ))}
      {built.arches.map((arch, i) => (
        <mesh key={`arch-${i}`} position={[arch.x, arch.y, arch.z]} rotation={[0, arch.ry ?? 0, 0]} material={built.materials.stone} castShadow>
          <torusGeometry args={[arch.sx, arch.sy, 8, 18, Math.PI]} />
        </mesh>
      ))}
      {LIGHTS.map(([x, y, z], i) => (
        <pointLight key={`lamp-${i}`} position={[x, y, z]} color="#ffc48a" intensity={9} distance={14} decay={2} />
      ))}
    </group>
  )
}

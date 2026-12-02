import { Environment, Stars } from '@react-three/drei'
import { TEAM_BY_ID } from '../../data/teams'
import { useWorldTextures, type WorldTextures } from './materials'

function StoneMat({ maps, repeat }: { maps: WorldTextures; repeat?: [number, number] }) {
  const rx = repeat?.[0]
  const ry = repeat?.[1]
  return (
    <meshPhysicalMaterial
      map={maps.stoneDiff}
      normalMap={maps.stoneNor}
      roughnessMap={maps.stoneRough}
      roughness={0.82}
      metalness={0.04}
      envMapIntensity={0.55}
      color="#c8b49a"
      {...(rx && ry ? {} : {})}
    />
  )
}

function Window({ x, y, z, w = 1.1, h = 1.8 }: { x: number; y: number; z: number; w?: number; h?: number }) {
  return (
    <group position={[x, y, z]}>
      <mesh>
        <boxGeometry args={[w + 0.16, h + 0.16, 0.18]} />
        <meshStandardMaterial color="#2a2018" metalness={0.35} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0, 0.04]}>
        <boxGeometry args={[w, h, 0.08]} />
        <meshStandardMaterial color="#ffc078" emissive="#ff9a3a" emissiveIntensity={3.2} toneMapped={false} />
      </mesh>
    </group>
  )
}

function Crenels({ length, z, y = 6.2 }: { length: number; z: number; y?: number }) {
  const n = Math.floor(length / 2.2)
  return (
    <group>
      {Array.from({ length: n }).map((_, i) => (
        <mesh key={i} position={[-length / 2 + 1.2 + i * 2.2, y, z]}>
          <boxGeometry args={[1.05, 1.15, 1.15]} />
          <meshStandardMaterial color="#5a4a40" roughness={0.9} />
        </mesh>
      ))}
    </group>
  )
}

function Lamp({ x, z, maps }: { x: number; z: number; maps: WorldTextures }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.42, 0.5, 0.24, 12]} />
        <meshStandardMaterial color="#c9a227" metalness={0.85} roughness={0.25} />
      </mesh>
      <mesh position={[0, 1.7, 0]}>
        <cylinderGeometry args={[0.09, 0.12, 3.2, 12]} />
        <meshStandardMaterial map={maps.stoneDiff} color="#3a2e28" roughness={0.5} metalness={0.3} />
      </mesh>
      <mesh position={[0, 3.35, 0]}>
        <sphereGeometry args={[0.22, 10, 10]} />
        <meshStandardMaterial color="#d4b15a" metalness={0.8} roughness={0.2} />
      </mesh>
      <mesh position={[0, 3.72, 0]}>
        <sphereGeometry args={[0.38, 16, 16]} />
        <meshStandardMaterial color="#ffd7a0" emissive="#ffb060" emissiveIntensity={4.5} toneMapped={false} />
      </mesh>
      <mesh position={[0, 4.12, 0]}>
        <cylinderGeometry args={[0.28, 0.36, 0.16, 8]} />
        <meshStandardMaterial color="#d4b15a" metalness={0.85} roughness={0.22} />
      </mesh>
      <pointLight position={[0, 3.7, 0]} color="#ffb060" intensity={18} distance={16} decay={2} />
    </group>
  )
}

function Banner({ x, z, rot, color }: { x: number; z: number; rot: number; color: string }) {
  return (
    <group position={[x, 7.4, z]} rotation={[0, rot, 0]}>
      <mesh position={[0, 0.2, 0]}>
        <cylinderGeometry args={[0.05, 0.05, 3.6, 8]} />
        <meshStandardMaterial color="#d4b15a" metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[0.7, -0.15, 0]} rotation={[0.08, 0, 0]}>
        <planeGeometry args={[1.45, 2.6]} />
        <meshPhysicalMaterial color={color} roughness={0.55} side={2} sheen={0.4} sheenColor={color} />
      </mesh>
    </group>
  )
}

function Wing({
  x,
  z,
  rot,
  teamId,
  maps,
}: {
  x: number
  z: number
  rot: number
  teamId: string
  maps: WorldTextures
}) {
  const t = TEAM_BY_ID[teamId]
  return (
    <group position={[x, 0, z]} rotation={[0, rot, 0]}>
      <mesh position={[0, 4.1, 0]} castShadow receiveShadow>
        <boxGeometry args={[14, 8.2, 11]} />
        <StoneMat maps={maps} />
      </mesh>
      <mesh position={[0, 8.7, 0]} castShadow>
        <boxGeometry args={[15.2, 1.2, 12.2]} />
        <meshStandardMaterial map={maps.slateDiff} normalMap={maps.slateNor} color="#2a1c18" roughness={0.7} />
      </mesh>
      <mesh position={[0, 10.4, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[8.4, 3.4, 4]} />
        <meshStandardMaterial map={maps.slateDiff} color="#241410" roughness={0.65} />
      </mesh>
      <mesh position={[0, 2.2, 5.7]}>
        <boxGeometry args={[3.2, 4.4, 0.5]} />
        <meshStandardMaterial color="#120c0a" />
      </mesh>
      <mesh position={[0, 2.2, 5.85]}>
        <boxGeometry args={[2.4, 3.6, 0.12]} />
        <meshStandardMaterial color="#ffb060" emissive="#c56a18" emissiveIntensity={1.6} />
      </mesh>
      <Window x={-3.6} y={5.4} z={5.55} />
      <Window x={3.6} y={5.4} z={5.55} />
      <mesh position={[0, 0.04, 7.2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[6.5, 5]} />
        <meshStandardMaterial color={t.colors.primary} roughness={0.7} />
      </mesh>
      <Banner x={0} z={6.2} rot={0} color={t.colors.primary} />
    </group>
  )
}

function Keep({ maps }: { maps: WorldTextures }) {
  return (
    <group>
      <mesh position={[0, 6, 0]} castShadow receiveShadow>
        <boxGeometry args={[16, 12, 16]} />
        <StoneMat maps={maps} />
      </mesh>
      <mesh position={[0, 13.4, 0]} castShadow>
        <boxGeometry args={[12, 3.2, 12]} />
        <StoneMat maps={maps} />
      </mesh>
      <mesh position={[0, 16.6, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[9.2, 4.4, 4]} />
        <meshStandardMaterial map={maps.slateDiff} color="#1e1410" roughness={0.6} />
      </mesh>
      {[[-6.6, -6.6], [6.6, -6.6], [-6.6, 6.6], [6.6, 6.6]].map(([x, z]) => (
        <group key={`${x}${z}`} position={[x, 0, z]}>
          <mesh position={[0, 8.5, 0]} castShadow>
            <cylinderGeometry args={[1.7, 2.0, 17, 10]} />
            <StoneMat maps={maps} />
          </mesh>
          <mesh position={[0, 17.6, 0]}>
            <coneGeometry args={[2.3, 2.6, 8]} />
            <meshStandardMaterial map={maps.slateDiff} color="#241410" />
          </mesh>
          <Window x={0} y={10} z={1.85} w={0.7} h={1.3} />
        </group>
      ))}
      <mesh position={[0, 2.6, 8.1]}>
        <boxGeometry args={[4.4, 5.2, 0.6]} />
        <meshStandardMaterial color="#120c0a" />
      </mesh>
      <mesh position={[0, 2.6, 8.25]}>
        <boxGeometry args={[3.4, 4.4, 0.1]} />
        <meshStandardMaterial color="#ffb060" emissive="#e08930" emissiveIntensity={2.4} toneMapped={false} />
      </mesh>
      <Window x={-4.2} y={8.2} z={8.05} />
      <Window x={4.2} y={8.2} z={8.05} />
      <Window x={-4.2} y={8.2} z={-8.05} />
      <Window x={4.2} y={8.2} z={-8.05} />
      {[-3, -1, 1, 3].map((s) => (
        <mesh key={s} position={[0, 0.18 + (3 - Math.abs(s)) * 0.16, 8.8 + Math.abs(s) * 0.35]} rotation={[-0.12, 0, 0]}>
          <boxGeometry args={[7.2 - Math.abs(s) * 0.4, 0.28, 1.1]} />
          <meshStandardMaterial map={maps.cobbleDiff} color="#6a5a4a" roughness={0.5} />
        </mesh>
      ))}
      {/* Inlaid courtyard sigil */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.07, 0]}>
        <ringGeometry args={[5.6, 6.3, 64]} />
        <meshStandardMaterial color="#d4b15a" metalness={0.7} roughness={0.28} emissive="#8a6a28" emissiveIntensity={0.25} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, Math.PI / 8]} position={[0, 0.08, 0]}>
        <ringGeometry args={[2.1, 2.45, 8]} />
        <meshStandardMaterial color="#d4b15a" metalness={0.75} roughness={0.25} />
      </mesh>
    </group>
  )
}

export function Castle() {
  const maps = useWorldTextures()
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[120, 120, 1, 1]} />
        <meshPhysicalMaterial
          map={maps.cobbleDiff}
          normalMap={maps.cobbleNor}
          roughnessMap={maps.cobbleRough}
          roughness={0.28}
          metalness={0.12}
          clearcoat={0.55}
          clearcoatRoughness={0.18}
          envMapIntensity={1.15}
          color="#8a7a6a"
        />
      </mesh>
      <Keep maps={maps} />
      <Wing x={-32} z={0} rot={-Math.PI / 2} teamId="vesperlyn" maps={maps} />
      <Wing x={32} z={0} rot={Math.PI / 2} teamId="caelith" maps={maps} />
      <Wing x={0} z={32} rot={Math.PI} teamId="briarholt" maps={maps} />
      <Wing x={0} z={-32} rot={0} teamId="noxara" maps={maps} />

      {[-40, 40].map((x) =>
        [-40, 40].map((z) => (
          <group key={`${x}${z}`} position={[x, 0, z]}>
            <mesh position={[0, 9, 0]} castShadow>
              <cylinderGeometry args={[3.1, 3.6, 18, 12]} />
              <StoneMat maps={maps} />
            </mesh>
            <mesh position={[0, 19, 0]}>
              <coneGeometry args={[4.2, 3.8, 8]} />
              <meshStandardMaterial map={maps.slateDiff} color="#1a100c" />
            </mesh>
            <Window x={0} y={11} z={3.2} w={0.8} h={1.5} />
          </group>
        )),
      )}

      <mesh position={[0, 3.4, -44.5]} castShadow receiveShadow>
        <boxGeometry args={[78, 6.8, 2.4]} />
        <StoneMat maps={maps} />
      </mesh>
      <mesh position={[0, 3.4, 44.5]} castShadow receiveShadow>
        <boxGeometry args={[78, 6.8, 2.4]} />
        <StoneMat maps={maps} />
      </mesh>
      <mesh position={[-44.5, 3.4, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.4, 6.8, 78]} />
        <StoneMat maps={maps} />
      </mesh>
      <mesh position={[44.5, 3.4, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.4, 6.8, 78]} />
        <StoneMat maps={maps} />
      </mesh>
      <Crenels length={70} z={-44.5} />
      <Crenels length={70} z={44.5} />

      <mesh position={[-18, 1.7, 18]} castShadow>
        <boxGeometry args={[6.4, 3.4, 6.4]} />
        <StoneMat maps={maps} />
      </mesh>
      <mesh position={[-18, 3.8, 18]}>
        <cylinderGeometry args={[0.85, 1.05, 1.1, 16]} />
        <meshStandardMaterial color="#6a3a28" emissive="#ff6a2a" emissiveIntensity={0.55} />
      </mesh>
      <mesh position={[18, 0.22, -18]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.4, 3.4, 48]} />
        <meshStandardMaterial color="#d4b15a" emissive="#d4b15a" emissiveIntensity={0.7} metalness={0.6} />
      </mesh>
      <mesh position={[18, 0.3, -18]}>
        <cylinderGeometry args={[1.1, 1.1, 0.2, 24]} />
        <meshStandardMaterial color="#2a2038" emissive="#8b6cff" emissiveIntensity={0.45} />
      </mesh>

      <Lamp x={-11} z={-11} maps={maps} />
      <Lamp x={11} z={-11} maps={maps} />
      <Lamp x={-11} z={11} maps={maps} />
      <Lamp x={11} z={11} maps={maps} />
      <Lamp x={-22} z={6} maps={maps} />
      <Lamp x={22} z={-6} maps={maps} />
      <Lamp x={6} z={-22} maps={maps} />
      <Lamp x={-6} z={22} maps={maps} />
    </group>
  )
}

export function Atmosphere() {
  return (
    <>
      <color attach="background" args={['#07060c']} />
      <fog attach="fog" args={['#0b0912', 22, 78]} />
      <hemisphereLight args={['#6a7aaa', '#1a100c', 0.28]} />
      <ambientLight intensity={0.07} color="#2a221c" />
      <directionalLight position={[14, 10, -18]} intensity={0.55} color="#ffb070" />
      <directionalLight
        position={[-24, 38, 18]}
        intensity={0.7}
        color="#c8d4ff"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={2}
        shadow-camera-far={90}
        shadow-camera-left={-40}
        shadow-camera-right={40}
        shadow-camera-top={40}
        shadow-camera-bottom={-40}
      />
      <Environment files="/hdr/moonlit.hdr" environmentIntensity={0.42} />
      <Stars radius={90} depth={40} count={700} factor={2.8} fade speed={0.4} />
      <Castle />
    </>
  )
}

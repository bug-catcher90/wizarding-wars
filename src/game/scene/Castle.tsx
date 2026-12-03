import { Environment, Stars } from '@react-three/drei'
import { useMemo } from 'react'
import { DoubleSide } from 'three'
import { TEAM_BY_ID } from '../../data/teams'
import { archFillGeo, archFrameGeo } from './gothic'
import { useWorldTextures, type WorldTextures } from './materials'

function StoneMat({ maps }: { maps: WorldTextures }) {
  return (
    <meshPhysicalMaterial
      map={maps.stoneDiff}
      normalMap={maps.stoneNor}
      roughnessMap={maps.stoneRough}
      roughness={0.8}
      metalness={0.05}
      envMapIntensity={0.58}
      color="#c4b094"
    />
  )
}

function SlateMat({ maps }: { maps: WorldTextures }) {
  return <meshStandardMaterial map={maps.slateDiff} normalMap={maps.slateNor} color="#241410" roughness={0.62} />
}

function TraceryWindow({
  x,
  y,
  z,
  w = 1.35,
  h = 2.7,
  rot = 0,
}: {
  x: number
  y: number
  z: number
  w?: number
  h?: number
  rot?: number
}) {
  const frame = useMemo(() => archFrameGeo(w, h, 0.28, 0.16), [w, h])
  const glow = useMemo(() => archFillGeo(w * 0.92, h * 0.94, 0.06), [w, h])
  return (
    <group position={[x, y, z]} rotation={[0, rot, 0]}>
      <mesh geometry={frame} castShadow>
        <meshStandardMaterial color="#2a2018" metalness={0.32} roughness={0.42} />
      </mesh>
      <mesh geometry={glow} position={[0, 0, 0.02]}>
        <meshStandardMaterial color="#ffc078" emissive="#ff9a3a" emissiveIntensity={3.4} toneMapped={false} />
      </mesh>
      <mesh position={[0, h * 0.38, 0.08]}>
        <boxGeometry args={[0.07, h * 0.72, 0.08]} />
        <meshStandardMaterial color="#1a140e" metalness={0.25} roughness={0.4} />
      </mesh>
      <mesh position={[0, h * 0.34, 0.08]}>
        <boxGeometry args={[w * 0.88, 0.07, 0.08]} />
        <meshStandardMaterial color="#1a140e" metalness={0.25} roughness={0.4} />
      </mesh>
      <mesh position={[0, h * 0.78, 0.1]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.16, 0.03, 8, 16]} />
        <meshStandardMaterial color="#d4b15a" metalness={0.7} roughness={0.3} />
      </mesh>
    </group>
  )
}

function GothicDoor({
  z,
  w = 3.6,
  h = 7.2,
  rot = 0,
}: {
  z: number
  w?: number
  h?: number
  rot?: number
}) {
  const frame = useMemo(() => archFrameGeo(w, h, 0.7, 0.42), [w, h])
  const dark = useMemo(() => archFillGeo(w * 0.96, h * 0.98, 0.2), [w, h])
  return (
    <group position={[0, 0, z]} rotation={[0, rot, 0]}>
      <mesh geometry={frame} position={[0, 0, 0]} castShadow>
        <meshStandardMaterial color="#5a4a40" roughness={0.72} metalness={0.08} />
      </mesh>
      <mesh geometry={dark} position={[0, 0, -0.08]}>
        <meshStandardMaterial color="#120c0a" roughness={0.85} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[(w * 0.22) * side, h * 0.28, 0.12]} castShadow>
          <boxGeometry args={[w * 0.42, h * 0.55, 0.12]} />
          <meshStandardMaterial color="#3a2418" roughness={0.55} metalness={0.08} />
        </mesh>
      ))}
      <mesh position={[0, h * 0.55, 0.18]}>
        <sphereGeometry args={[0.09, 10, 10]} />
        <meshStandardMaterial color="#d4b15a" metalness={0.85} roughness={0.22} />
      </mesh>
      {[-1.1, 1.1].map((s) => (
        <mesh key={s} position={[s, 0.16, 0.55]} rotation={[-0.08, 0, 0]}>
          <boxGeometry args={[2.2, 0.22, 1.15]} />
          <meshStandardMaterial color="#6a5a4a" roughness={0.55} />
        </mesh>
      ))}
    </group>
  )
}

function Buttress({ x, z, rot = 0 }: { x: number; z: number; rot?: number }) {
  return (
    <group position={[x, 0, z]} rotation={[0, rot, 0]}>
      <mesh position={[0, 5.2, 0.9]} castShadow>
        <boxGeometry args={[1.35, 10.4, 2.2]} />
        <meshStandardMaterial color="#8a7a68" roughness={0.82} />
      </mesh>
      <mesh position={[0, 11.4, 0.2]} rotation={[0.55, 0, 0]} castShadow>
        <boxGeometry args={[1.2, 0.55, 3.4]} />
        <meshStandardMaterial color="#7a6a58" roughness={0.8} />
      </mesh>
    </group>
  )
}

function Crenels({ length, z, y = 10.6 }: { length: number; z: number; y?: number }) {
  const n = Math.floor(length / 2.15)
  return (
    <group>
      {Array.from({ length: n }).map((_, i) => (
        <mesh key={i} position={[-length / 2 + 1.1 + i * 2.15, y, z]} castShadow>
          <boxGeometry args={[1.05, 1.25, 1.35]} />
          <meshStandardMaterial color="#5a4a40" roughness={0.88} />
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

function Banner({ x, z, rot, color, y = 11.6 }: { x: number; z: number; rot: number; color: string; y?: number }) {
  return (
    <group position={[x, y, z]} rotation={[0, rot, 0]}>
      <mesh position={[0, 0.2, 0]}>
        <cylinderGeometry args={[0.05, 0.05, 4.2, 8]} />
        <meshStandardMaterial color="#d4b15a" metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[0.78, -0.35, 0]} rotation={[0.08, 0, 0]}>
        <planeGeometry args={[1.55, 2.9]} />
        <meshPhysicalMaterial color={color} roughness={0.52} side={DoubleSide} sheen={0.45} sheenColor={color} />
      </mesh>
    </group>
  )
}

function KeepFace({
  rot,
  teamId,
}: {
  rot: number
  teamId: string
}) {
  const t = TEAM_BY_ID[teamId]
  return (
    <group rotation={[0, rot, 0]}>
      <GothicDoor z={9.15} />
      <TraceryWindow x={-5.2} y={11.2} z={9.12} />
      <TraceryWindow x={5.2} y={11.2} z={9.12} />
      <TraceryWindow x={-2.6} y={15.4} z={9.12} w={1.05} h={2.1} />
      <TraceryWindow x={2.6} y={15.4} z={9.12} w={1.05} h={2.1} />
      <TraceryWindow x={0} y={15.4} z={9.12} w={1.05} h={2.1} />
      <mesh position={[0, 9.4, 9.35]}>
        <boxGeometry args={[18.4, 0.28, 0.45]} />
        <meshStandardMaterial color="#d4b15a" metalness={0.55} roughness={0.35} />
      </mesh>
      <Banner x={-6.4} z={9.5} rot={0} color={t.colors.primary} y={13.2} />
      <Banner x={6.4} z={9.5} rot={0} color={t.colors.secondary} y={13.2} />
      <Buttress x={-8.2} z={9.1} />
      <Buttress x={8.2} z={9.1} />
    </group>
  )
}

function Keep({ maps }: { maps: WorldTextures }) {
  return (
    <group>
      <mesh position={[0, 10.2, 0]} castShadow receiveShadow>
        <boxGeometry args={[18.2, 20.4, 18.2]} />
        <StoneMat maps={maps} />
      </mesh>
      <mesh position={[0, 21.2, 0]} castShadow>
        <boxGeometry args={[14.4, 3.6, 14.4]} />
        <StoneMat maps={maps} />
      </mesh>
      <mesh position={[0, 24.6, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[10.4, 5.2, 4]} />
        <SlateMat maps={maps} />
      </mesh>
      {[[-8.4, -8.4], [8.4, -8.4], [-8.4, 8.4], [8.4, 8.4]].map(([x, z]) => (
        <group key={`${x}${z}`} position={[x, 0, z]}>
          <mesh position={[0, 12.2, 0]} castShadow>
            <boxGeometry args={[3.1, 24.4, 3.1]} />
            <StoneMat maps={maps} />
          </mesh>
          <mesh position={[0, 25.4, 0]}>
            <coneGeometry args={[2.4, 3.2, 4]} />
            <SlateMat maps={maps} />
          </mesh>
          <TraceryWindow x={0} y={14} z={1.65} w={0.7} h={1.6} />
        </group>
      ))}
      <KeepFace rot={0} teamId="briarholt" />
      <KeepFace rot={Math.PI / 2} teamId="caelith" />
      <KeepFace rot={Math.PI} teamId="vesperlyn" />
      <KeepFace rot={-Math.PI / 2} teamId="noxara" />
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
  const door = useMemo(() => archFrameGeo(2.8, 5.6, 0.55, 0.32), [])
  const dark = useMemo(() => archFillGeo(2.55, 5.3, 0.16), [])
  return (
    <group position={[x, 0, z]} rotation={[0, rot, 0]}>
      <mesh position={[0, 5.6, 0]} castShadow receiveShadow>
        <boxGeometry args={[16, 11.2, 12]} />
        <StoneMat maps={maps} />
      </mesh>
      <mesh position={[0, 11.6, 0]} castShadow>
        <boxGeometry args={[17.2, 1.15, 13.2]} />
        <SlateMat maps={maps} />
      </mesh>
      <mesh position={[0, 14.2, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[9.2, 4.2, 4]} />
        <SlateMat maps={maps} />
      </mesh>
      <mesh geometry={door} position={[0, 0, 6.15]} castShadow>
        <meshStandardMaterial color="#4a3a30" roughness={0.7} />
      </mesh>
      <mesh geometry={dark} position={[0, 0, 6.05]}>
        <meshStandardMaterial color="#120c0a" />
      </mesh>
      <mesh position={[0, 2.4, 6.22]}>
        <boxGeometry args={[2.1, 4.6, 0.1]} />
        <meshStandardMaterial color="#ffb060" emissive="#c56a18" emissiveIntensity={1.7} />
      </mesh>
      <TraceryWindow x={-4.4} y={6.8} z={6.05} />
      <TraceryWindow x={4.4} y={6.8} z={6.05} />
      <mesh position={[0, 0.04, 7.4]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[6.5, 5]} />
        <meshStandardMaterial color={t.colors.primary} roughness={0.7} />
      </mesh>
      <Banner x={0} z={6.4} rot={0} color={t.colors.primary} y={10.2} />
      <Buttress x={-7.2} z={6.1} />
      <Buttress x={7.2} z={6.1} />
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
            <mesh position={[0, 11.5, 0]} castShadow>
              <boxGeometry args={[6.2, 23, 6.2]} />
              <StoneMat maps={maps} />
            </mesh>
            <mesh position={[0, 24.2, 0]} rotation={[0, Math.PI / 4, 0]}>
              <coneGeometry args={[4.6, 4.4, 4]} />
              <SlateMat maps={maps} />
            </mesh>
            <TraceryWindow x={0} y={13} z={3.2} w={0.85} h={1.8} />
          </group>
        )),
      )}

      <mesh position={[0, 5.2, -44.5]} castShadow receiveShadow>
        <boxGeometry args={[78, 10.4, 2.8]} />
        <StoneMat maps={maps} />
      </mesh>
      <mesh position={[0, 5.2, 44.5]} castShadow receiveShadow>
        <boxGeometry args={[78, 10.4, 2.8]} />
        <StoneMat maps={maps} />
      </mesh>
      <mesh position={[-44.5, 5.2, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.8, 10.4, 78]} />
        <StoneMat maps={maps} />
      </mesh>
      <mesh position={[44.5, 5.2, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.8, 10.4, 78]} />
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
      <fog attach="fog" args={['#0b0912', 26, 92]} />
      <hemisphereLight args={['#6a7aaa', '#1a100c', 0.36]} />
      <ambientLight intensity={0.1} color="#2a221c" />
      <directionalLight position={[14, 10, -18]} intensity={0.62} color="#ffb070" />
      <directionalLight
        position={[-24, 38, 18]}
        intensity={0.78}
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
      <Environment files="/hdr/moonlit.hdr" environmentIntensity={0.46} />
      <Stars radius={90} depth={40} count={700} factor={2.8} fade speed={0.4} />
      <Castle />
    </>
  )
}

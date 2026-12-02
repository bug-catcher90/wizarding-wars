import { TEAM_BY_ID } from '../../data/teams'

function Banner({ x, z, rot, color }: { x: number; z: number; rot: number; color: string }) {
  return (
    <group position={[x, 6.2, z]} rotation={[0, rot, 0]}>
      <mesh position={[0, 1.4, 0]}>
        <planeGeometry args={[1.6, 2.8]} />
        <meshStandardMaterial color={color} roughness={0.55} metalness={0.1} side={2} />
      </mesh>
      <mesh position={[0, 2.9, 0]}>
        <boxGeometry args={[0.08, 0.08, 0.08]} />
        <meshStandardMaterial color="#d4b15a" metalness={0.8} roughness={0.2} />
      </mesh>
    </group>
  )
}

function Tower({ x, z, h = 16 }: { x: number; z: number; h?: number }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, h / 2, 0]} castShadow>
        <cylinderGeometry args={[2.6, 3.1, h, 8]} />
        <meshStandardMaterial color="#5a4a40" roughness={0.9} />
      </mesh>
      <mesh position={[0, h + 1.6, 0]} castShadow>
        <coneGeometry args={[3.4, 3.4, 8]} />
        <meshStandardMaterial color="#2a1814" roughness={0.7} />
      </mesh>
      <mesh position={[0, h + 0.1, 0]}>
        <cylinderGeometry args={[3.0, 3.0, 0.6, 8]} />
        <meshStandardMaterial color="#3a2e28" />
      </mesh>
      <pointLight position={[0, 8, 0]} color="#ffb060" intensity={4} distance={18} />
    </group>
  )
}

function Dorm({
  x,
  z,
  rot,
  teamId,
}: {
  x: number
  z: number
  rot: number
  teamId: string
}) {
  const t = TEAM_BY_ID[teamId]
  return (
    <group position={[x, 0, z]} rotation={[0, rot, 0]}>
      <mesh position={[0, 3.2, 0]} castShadow>
        <boxGeometry args={[12, 6.4, 9]} />
        <meshStandardMaterial color="#4a3c34" roughness={0.92} />
      </mesh>
      <mesh position={[0, 7.1, 0]} castShadow>
        <boxGeometry args={[13.2, 1.4, 10]} />
        <meshStandardMaterial color={t.colors.cloth} roughness={0.7} />
      </mesh>
      <mesh position={[0, 8.6, 0]}>
        <boxGeometry args={[4, 2.4, 4]} />
        <meshStandardMaterial color="#3a2e28" />
      </mesh>
      <mesh position={[0, 1.6, 4.6]}>
        <boxGeometry args={[2.4, 3.2, 0.4]} />
        <meshStandardMaterial color="#1a1010" />
      </mesh>
      <mesh position={[0, 0.08, 6.2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[5, 4]} />
        <meshStandardMaterial color={t.colors.primary} roughness={0.8} />
      </mesh>
      <Banner x={0} z={5.1} rot={0} color={t.colors.primary} />
      <pointLight position={[0, 4, 5]} color={t.colors.secondary} intensity={3.2} distance={12} />
    </group>
  )
}

function Lamp({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 1.6, 0]}>
        <cylinderGeometry args={[0.12, 0.18, 3.2, 6]} />
        <meshStandardMaterial color="#2a2018" metalness={0.4} />
      </mesh>
      <mesh position={[0, 3.3, 0]}>
        <sphereGeometry args={[0.32, 10, 10]} />
        <meshStandardMaterial color="#ffcc77" emissive="#ffaa44" emissiveIntensity={2.2} />
      </mesh>
    </group>
  )
}

export function Castle() {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[110, 110]} />
        <meshStandardMaterial color="#4a3c30" roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} receiveShadow>
        <circleGeometry args={[22, 48]} />
        <meshStandardMaterial color="#4d6244" roughness={0.95} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <ringGeometry args={[7.4, 8.2, 48]} />
        <meshStandardMaterial color="#d4b15a" emissive="#8a6a28" emissiveIntensity={0.35} />
      </mesh>

      {/* Keep */}
      <mesh position={[0, 5, 0]} castShadow>
        <boxGeometry args={[10, 10, 10]} />
        <meshStandardMaterial color="#4e4038" roughness={0.88} />
      </mesh>
      <mesh position={[0, 11.2, 0]} castShadow>
        <boxGeometry args={[7, 3.2, 7]} />
        <meshStandardMaterial color="#3a302a" />
      </mesh>
      <mesh position={[0, 14.2, 0]}>
        <coneGeometry args={[5.4, 3.6, 4]} />
        <meshStandardMaterial color="#241410" />
      </mesh>
      <mesh position={[0, 0.6, 0]}>
        <cylinderGeometry args={[2.4, 2.6, 1.2, 16]} />
        <meshStandardMaterial color="#6a7a88" metalness={0.3} roughness={0.4} />
      </mesh>
      <mesh position={[0, 1.4, 0]}>
        <sphereGeometry args={[1.1, 16, 12]} />
        <meshStandardMaterial color="#9ec8e8" transparent opacity={0.55} emissive="#7fd7ff" emissiveIntensity={0.8} />
      </mesh>

      <Dorm x={-32} z={0} rot={-Math.PI / 2} teamId="vesperlyn" />
      <Dorm x={32} z={0} rot={Math.PI / 2} teamId="caelith" />
      <Dorm x={0} z={32} rot={Math.PI} teamId="briarholt" />
      <Dorm x={0} z={-32} rot={0} teamId="noxara" />

      <Tower x={-40} z={-40} />
      <Tower x={40} z={-40} />
      <Tower x={-40} z={40} />
      <Tower x={40} z={40} />

      {/* Outer walls */}
      <mesh position={[0, 3, -44.5]} castShadow>
        <boxGeometry args={[70, 6, 2]} />
        <meshStandardMaterial color="#4a3e36" roughness={0.95} />
      </mesh>
      <mesh position={[0, 3, 44.5]} castShadow>
        <boxGeometry args={[70, 6, 2]} />
        <meshStandardMaterial color="#4a3e36" roughness={0.95} />
      </mesh>
      <mesh position={[-44.5, 3, 0]} castShadow>
        <boxGeometry args={[2, 6, 70]} />
        <meshStandardMaterial color="#4a3e36" roughness={0.95} />
      </mesh>
      <mesh position={[44.5, 3, 0]} castShadow>
        <boxGeometry args={[2, 6, 70]} />
        <meshStandardMaterial color="#4a3e36" roughness={0.95} />
      </mesh>

      {/* Stations */}
      <mesh position={[-18, 1.6, 18]} castShadow>
        <boxGeometry args={[6, 3.2, 6]} />
        <meshStandardMaterial color="#3a2a22" />
      </mesh>
      <mesh position={[-18, 3.6, 18]}>
        <cylinderGeometry args={[0.9, 1.1, 1.2, 8]} />
        <meshStandardMaterial color="#6a3a28" emissive="#ff6a2a" emissiveIntensity={0.4} />
      </mesh>
      <mesh position={[18, 1.2, -18]}>
        <cylinderGeometry args={[3.2, 3.2, 0.4, 24]} />
        <meshStandardMaterial color="#2a2038" emissive="#8b6cff" emissiveIntensity={0.35} />
      </mesh>
      <mesh position={[18, 1.5, -18]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.6, 2.4, 24]} />
        <meshStandardMaterial color="#d4b15a" emissive="#d4b15a" emissiveIntensity={0.6} />
      </mesh>

      <Lamp x={-10} z={-10} />
      <Lamp x={10} z={-10} />
      <Lamp x={-10} z={10} />
      <Lamp x={10} z={10} />
      <Lamp x={-22} z={0} />
      <Lamp x={22} z={0} />

      {[-16, 16].map((x) =>
        [-16, 16].map((z) => (
          <group key={`${x}-${z}`} position={[x, 0, z]}>
            <mesh position={[0, 1.4, 0]}>
              <coneGeometry args={[1.3, 2.8, 7]} />
              <meshStandardMaterial color="#1e3a24" />
            </mesh>
            <mesh position={[0, 0.2, 0]}>
              <cylinderGeometry args={[0.22, 0.28, 0.6, 6]} />
              <meshStandardMaterial color="#3a2a1c" />
            </mesh>
          </group>
        )),
      )}
    </group>
  )
}

export function Atmosphere() {
  return (
    <>
      <color attach="background" args={['#1a1020']} />
      <fog attach="fog" args={['#1a1020', 48, 120]} />
      <ambientLight intensity={0.45} color="#ffd8b0" />
      <hemisphereLight args={['#8aa0d8', '#4a3020', 1.15]} />
      <directionalLight position={[-18, 32, 16]} intensity={1.35} color="#fff4d8" />
      <directionalLight position={[20, 14, -10]} intensity={0.7} color="#ffb060" />
      <Castle />
    </>
  )
}

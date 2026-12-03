import { useMemo } from 'react'
import { Color, DoubleSide } from 'three'

export function WizardFace({
  skin,
  hair,
  accent,
  longHair,
}: {
  skin: string
  hair: string
  accent: string
  longHair: boolean
}) {
  const skinCol = useMemo(() => new Color(skin), [skin])
  const hairCol = useMemo(() => new Color(hair), [hair])
  const lip = useMemo(() => new Color(skin).multiplyScalar(0.62).lerp(new Color('#7a3038'), 0.35), [skin])
  return (
    <group position={[0, 0.09, 0.02]}>
      <mesh castShadow>
        <sphereGeometry args={[0.098, 28, 22]} />
        <meshPhysicalMaterial
          color={skinCol}
          roughness={0.38}
          metalness={0}
          sheen={0.28}
          sheenColor={skinCol}
          envMapIntensity={0.55}
        />
      </mesh>
      <mesh position={[0, -0.042, 0.018]} scale={[0.82, 0.58, 0.78]} castShadow>
        <sphereGeometry args={[0.086, 16, 12]} />
        <meshPhysicalMaterial color={skinCol} roughness={0.44} metalness={0} envMapIntensity={0.4} />
      </mesh>

      {([-1, 1] as const).map((side) => (
        <group key={side} position={[0.034 * side, 0.018, 0.082]}>
          <mesh>
            <sphereGeometry args={[0.0175, 12, 10]} />
            <meshStandardMaterial color="#f7f2e8" roughness={0.24} />
          </mesh>
          <mesh position={[0.001 * side, -0.001, 0.007]}>
            <sphereGeometry args={[0.011, 10, 10]} />
            <meshStandardMaterial color={accent} roughness={0.18} />
          </mesh>
          <mesh position={[0.001 * side, -0.001, 0.014]}>
            <sphereGeometry args={[0.005, 8, 8]} />
            <meshStandardMaterial color="#0a080c" />
          </mesh>
          <mesh position={[-0.004 * side, 0.004, 0.017]}>
            <sphereGeometry args={[0.0022, 6, 6]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
          <mesh position={[0, 0.02, 0.002]} rotation={[0.18, 0, side * -0.18]} scale={[1.15, 0.22, 0.45]}>
            <boxGeometry args={[0.034, 0.01, 0.01]} />
            <meshStandardMaterial color={hairCol} roughness={0.68} />
          </mesh>
        </group>
      ))}

      <mesh position={[0, -0.004, 0.094]} rotation={[0.55, 0, 0]}>
        <coneGeometry args={[0.015, 0.04, 7]} />
        <meshStandardMaterial color={skinCol} roughness={0.5} />
      </mesh>
      <mesh position={[0, -0.038, 0.088]} rotation={[0.2, 0, 0]} scale={[1.05, 0.28, 0.42]}>
        <sphereGeometry args={[0.024, 8, 8]} />
        <meshStandardMaterial color={lip} roughness={0.42} />
      </mesh>

      {([-1, 1] as const).map((side) => (
        <mesh key={`ear-${side}`} position={[0.09 * side, 0, 0.004]} rotation={[0, 0, side * -0.32]} scale={[0.3, 1, 0.62]} castShadow>
          <sphereGeometry args={[0.026, 8, 8]} />
          <meshStandardMaterial color={skinCol} roughness={0.5} />
        </mesh>
      ))}

      <mesh position={[0, 0.028, -0.028]} rotation={[0.32, 0, 0]} castShadow>
        <sphereGeometry args={[0.126, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.72]} />
        <meshStandardMaterial
          color={hairCol}
          roughness={0.48}
          emissive={hairCol}
          emissiveIntensity={0.14}
          side={DoubleSide}
        />
      </mesh>
      <mesh position={[0, 0.01, -0.1]} castShadow>
        <sphereGeometry args={[0.07, 12, 10]} />
        <meshStandardMaterial color={hairCol} roughness={0.55} emissive={hairCol} emissiveIntensity={0.1} />
      </mesh>
      {([-1, 1] as const).map((side) => (
        <mesh key={`side-${side}`} position={[0.078 * side, 0.0, 0.01]} rotation={[0.1, side * 0.4, 0]} scale={[0.45, 1, 0.7]} castShadow>
          <sphereGeometry args={[0.05, 10, 8]} />
          <meshStandardMaterial color={hairCol} roughness={0.62} />
        </mesh>
      ))}
      {longHair ? (
        <>
          <mesh position={[0, -0.1, -0.1]} rotation={[0.55, 0, 0]} castShadow>
            <cylinderGeometry args={[0.048, 0.022, 0.32, 8]} />
            <meshStandardMaterial color={hairCol} roughness={0.64} />
          </mesh>
          {([-1, 1] as const).map((side) => (
            <mesh key={`fall-${side}`} position={[0.05 * side, -0.08, 0.02]} rotation={[0.35, side * 0.2, 0]} castShadow>
              <cylinderGeometry args={[0.018, 0.01, 0.2, 6]} />
              <meshStandardMaterial color={hairCol} roughness={0.64} />
            </mesh>
          ))}
        </>
      ) : (
        <mesh position={[0, -0.02, -0.08]} scale={[1, 0.55, 0.7]} castShadow>
          <sphereGeometry args={[0.05, 10, 8]} />
          <meshStandardMaterial color={hairCol} roughness={0.62} />
        </mesh>
      )}
    </group>
  )
}

import { useGLTF, useTexture } from '@react-three/drei'
import { useLayoutEffect, useMemo } from 'react'
import {
  Color,
  DoubleSide,
  Mesh,
  MeshPhysicalMaterial,
  SRGBColorSpace,
} from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { makeHatGeometry } from './gown'

useGLTF.preload('/models/head/LeePerrySmith.glb')

export function WizardHead({
  variant,
  hair,
  accent,
  pointed,
  cloak,
}: {
  variant: 'cinder' | 'frost'
  hair: string
  accent: string
  pointed: boolean
  cloak: string
}) {
  const { scene } = useGLTF('/models/head/LeePerrySmith.glb')
  const maps = useTexture({
    col: variant === 'frost' ? '/textures/head/head_frost.jpg' : '/textures/head/head_cinder.jpg',
    nor: '/textures/head/head_nor.jpg',
    spec: '/textures/head/head_spec.jpg',
  })
  const cloned = useMemo(() => cloneSkinned(scene), [scene])
  const hairCol = useMemo(() => new Color(hair), [hair])
  const hatGeo = useMemo(() => makeHatGeometry(), [])

  useLayoutEffect(() => {
    maps.col.colorSpace = SRGBColorSpace
    maps.col.flipY = false
    maps.nor.flipY = false
    maps.spec.flipY = false
    cloned.traverse((o) => {
      const mesh = o as Mesh
      if (!mesh.isMesh) return
      const mat = new MeshPhysicalMaterial({
        map: maps.col,
        normalMap: maps.nor,
        roughnessMap: maps.spec,
        roughness: 0.48,
        metalness: 0,
        sheen: 0.35,
        sheenColor: new Color(variant === 'frost' ? '#f2e8dc' : '#e6c2a0'),
        envMapIntensity: 0.55,
      })
      mesh.material = mat
      mesh.castShadow = true
      mesh.frustumCulled = false
    })
  }, [cloned, maps, variant])

  const iris = variant === 'frost' ? accent : '#3a4a32'

  return (
    <group scale={0.031} position={[0, 0.08, 0.02]}>
      <primitive object={cloned} />
      {([-1, 1] as const).map((side) => (
        <group key={side} position={[0.78 * side, 0.32, 2.05]} rotation={[0.06, side * -0.08, 0]}>
          <mesh>
            <sphereGeometry args={[0.16, 16, 12]} />
            <meshPhysicalMaterial color="#f4eee6" roughness={0.18} metalness={0.02} />
          </mesh>
          <mesh position={[0, 0, 0.07]}>
            <sphereGeometry args={[0.1, 14, 12]} />
            <meshStandardMaterial color={iris} roughness={0.22} />
          </mesh>
          <mesh position={[0, 0, 0.13]}>
            <sphereGeometry args={[0.045, 10, 8]} />
            <meshStandardMaterial color="#0a080c" />
          </mesh>
          <mesh position={[-0.03 * side, 0.03, 0.15]}>
            <sphereGeometry args={[0.018, 8, 8]} />
            <meshStandardMaterial color="#ffffff" />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 1.15, -0.35]} rotation={[0.45, 0, 0]} scale={[1.08, 0.72, 1.2]} castShadow>
        <sphereGeometry args={[2.35, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.7]} />
        <meshStandardMaterial color={hairCol} roughness={0.55} envMapIntensity={0.35} side={DoubleSide} />
      </mesh>
      <mesh position={[0, 0.2, -2.05]} scale={[1.2, 0.9, 0.75]} castShadow>
        <sphereGeometry args={[1.55, 14, 10]} />
        <meshStandardMaterial color={hairCol} roughness={0.58} />
      </mesh>
      {([-1, 1] as const).map((side) => (
        <mesh key={`side-${side}`} position={[1.85 * side, 0.05, 0.15]} rotation={[0.1, side * 0.4, 0]} scale={[0.45, 1.1, 0.7]} castShadow>
          <sphereGeometry args={[1.05, 12, 10]} />
          <meshStandardMaterial color={hairCol} roughness={0.6} />
        </mesh>
      ))}
      {variant === 'frost' && (
        <mesh position={[0, -1.1, -1.7]} rotation={[0.55, 0, 0]} castShadow>
          <cylinderGeometry args={[0.95, 0.35, 3.4, 10]} />
          <meshStandardMaterial color={hairCol} roughness={0.62} />
        </mesh>
      )}
      {pointed && (
        <mesh geometry={hatGeo} position={[0, 3.15, -0.15]} scale={18} rotation={[0.1, 0, 0]} castShadow>
          <meshPhysicalMaterial
            color={cloak}
            roughness={0.5}
            metalness={0.04}
            sheen={0.55}
            sheenColor={cloak}
            envMapIntensity={0.65}
          />
        </mesh>
      )}
    </group>
  )
}

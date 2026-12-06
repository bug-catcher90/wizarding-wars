import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, type ReactNode } from 'react'
import { PerspectiveCamera } from 'three'
import type { Appearance } from '../data/appearance'
import { wornSlots } from '../data/wardrobe'
import { CharacterStudioFigure, type StudioPose } from '../game/scene/CharacterStudio'
import { useCanvasQuality } from '../game/graphics'
import { useGame } from '../state/store'

type DebugCam = { pos: [number, number, number]; look: [number, number, number]; fov?: number }

export function StudioCamera({
  pos = [0, 1.12, 5.3],
  look = [0, 0.98, 0],
  fov = 28,
}: {
  pos?: [number, number, number]
  look?: [number, number, number]
  fov?: number
}) {
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  const aim = () => {
    const debug = (window as Window & { __WW_CAM__?: DebugCam }).__WW_CAM__
    const persp = camera as PerspectiveCamera
    const p = debug?.pos ?? pos
    const l = debug?.look ?? look
    camera.position.set(p[0], p[1], p[2])
    camera.lookAt(l[0], l[1], l[2])
    camera.near = 0.08
    camera.far = 50
    if (persp.isPerspectiveCamera) {
      persp.fov = debug?.fov ?? fov
      persp.updateProjectionMatrix()
    }
  }
  useLayoutEffect(() => {
    gl.setSize(gl.domElement.clientWidth || window.innerWidth, gl.domElement.clientHeight || window.innerHeight, false)
    aim()
  }, [camera, gl])
  useFrame(aim)
  return null
}

export function StudioLights() {
  return (
    <>
      <ambientLight intensity={0.7} />
      <hemisphereLight args={['#d8e4f0', '#2a2018', 0.6]} />
      <directionalLight position={[1.4, 3.2, 3.2]} intensity={2.6} />
      <directionalLight position={[-2.2, 1.6, 1.6]} intensity={0.75} color="#8eb4d4" />
      <directionalLight position={[-2.6, 2.4, -3.2]} intensity={2.4} color="#ffd9a0" />
      <directionalLight position={[2.8, 1.8, -2.6]} intensity={1.6} color="#9fc4ff" />
      <pointLight position={[0, 1.6, 2.4]} intensity={1.3} distance={9} />
    </>
  )
}

/** Hogwarts-Legacy haze: no floor ring, just a dusty veil in our ink and gold. */
export function StudioFloor() {
  return (
    <>
      <fog attach="fog" args={['#1a120e', 4.2, 12]} />
      <mesh position={[0, 1.15, -3.2]}>
        <planeGeometry args={[22, 12]} />
        <meshBasicMaterial color="#2c1c12" transparent opacity={0.7} />
      </mesh>
      <mesh position={[-3.6, 1.5, -2.2]} rotation={[0, 0.45, 0]}>
        <planeGeometry args={[10, 9]} />
        <meshBasicMaterial color="#4a3420" transparent opacity={0.28} />
      </mesh>
      <mesh position={[4.0, 1.7, -2.4]} rotation={[0, -0.4, 0]}>
        <planeGeometry args={[10, 9]} />
        <meshBasicMaterial color="#3a2818" transparent opacity={0.22} />
      </mesh>
      <mesh position={[0.4, 2.2, -2.8]} rotation={[0.08, 0, 0]}>
        <planeGeometry args={[14, 8]} />
        <meshBasicMaterial color="#5a4030" transparent opacity={0.1} />
      </mesh>
    </>
  )
}

export function StudioCanvas({
  children,
  slid,
  alpha,
  className,
}: {
  children: ReactNode
  slid?: boolean
  alpha?: boolean
  className?: string
}) {
  const q = useCanvasQuality()
  return (
    <div className={`lg-stage ${slid ? 'slid' : ''} ${className ?? ''}`}>
      <Canvas
        camera={{ fov: 28, near: 0.08, far: 160, position: [0, 1.12, 5.3] }}
        dpr={q.dpr}
        shadows={q.shadows}
        gl={{ antialias: true, alpha: !!alpha, powerPreference: 'high-performance' }}
        style={{ width: '100%', height: '100%', display: 'block' }}
        resize={{ debounce: 0 }}
        onCreated={({ gl, size }) => {
          gl.setClearColor(alpha ? '#000000' : '#1a120e', alpha ? 0 : 1)
          gl.setSize(size.width || window.innerWidth, size.height || window.innerHeight, false)
        }}
      >
        {children}
      </Canvas>
    </div>
  )
}

export function PlayerFigure({
  yaw,
  pose,
  look,
  onSpellEnd,
}: {
  yaw: number
  pose?: Partial<StudioPose>
  look?: Appearance
  onSpellEnd?: () => void
}) {
  const appearance = useGame((s) => s.appearance)
  const wardrobe = useGame((s) => s.wardrobe)
  const worn = wornSlots(wardrobe)
  const next: StudioPose = {
    body: pose?.body ?? 'idle',
    spell: pose?.spell ?? null,
    stance: pose?.stance ?? 'stand',
    worn: pose?.worn ?? worn,
  }
  return <CharacterStudioFigure pose={next} yaw={yaw} look={look ?? appearance} onSpellEnd={onSpellEnd} />
}

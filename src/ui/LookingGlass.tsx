import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { PerspectiveCamera } from 'three'
import { ARCHETYPE_BY_ID } from '../data/archetypes'
import { CharacterStudioFigure, type StudioPose } from '../game/scene/CharacterStudio'
import type { BodyClip, SpellClip, Stance } from '../game/scene/characterPlayer'
import { sfx } from '../game/audio'
import { useGame } from '../state/store'

type DebugCam = { pos: [number, number, number]; look: [number, number, number]; fov?: number }

function WardrobeCamera() {
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  const aim = () => {
    const debug = (window as Window & { __WW_CAM__?: DebugCam }).__WW_CAM__
    const persp = camera as PerspectiveCamera
    if (debug) {
      camera.position.set(debug.pos[0], debug.pos[1], debug.pos[2])
      camera.lookAt(debug.look[0], debug.look[1], debug.look[2])
      camera.near = 0.04
      camera.far = 50
      if (persp.isPerspectiveCamera) {
        persp.fov = debug.fov ?? 28
        persp.updateProjectionMatrix()
      }
      return
    }
    camera.position.set(0, 1.08, 4.35)
    camera.near = 0.08
    camera.far = 50
    if (persp.isPerspectiveCamera) {
      persp.fov = 28
      persp.updateProjectionMatrix()
    }
    camera.lookAt(0, 0.86, 0)
  }
  useLayoutEffect(() => {
    gl.setSize(gl.domElement.clientWidth || window.innerWidth, gl.domElement.clientHeight || window.innerHeight, false)
    aim()
  }, [camera, gl])
  useFrame(aim)
  return null
}

const BODY_BUTTONS: { id: BodyClip | 'jump'; label: string }[] = [
  { id: 'idle', label: 'Stand' },
  { id: 'walk', label: 'Walk' },
  { id: 'run', label: 'Run' },
  { id: 'jump_takeoff', label: 'Takeoff' },
  { id: 'jump_air', label: 'Air' },
  { id: 'jump_land', label: 'Land' },
  { id: 'jump', label: 'Jump' },
  { id: 'crouch_enter', label: 'Crouch In' },
  { id: 'crouch_idle', label: 'Crouch' },
  { id: 'crouch_walk', label: 'Crouch Walk' },
  { id: 'crouch_exit', label: 'Crouch Out' },
  { id: 'roll', label: 'Roll' },
  { id: 'roll_recover', label: 'Recover' },
]

const SPELL_BUTTONS: { id: SpellClip; label: string }[] = [
  { id: 'spell1', label: 'Spell 1' },
  { id: 'spell2', label: 'Spell 2' },
  { id: 'spell3', label: 'Spell 3' },
  { id: 'levioso', label: 'Levioso' },
  { id: 'descendo', label: 'Descendo' },
]

const STANCE_BUTTONS: { id: Stance; label: string }[] = [
  { id: 'stand', label: 'Standing' },
  { id: 'walk', label: 'Walking' },
  { id: 'crouch', label: 'Crouching' },
]

export function LookingGlass() {
  const setPhase = useGame((s) => s.setPhase)
  const name = useGame((s) => s.playerName)
  const archetypeId = useGame((s) => s.selectedArchetype)
  const arch = ARCHETYPE_BY_ID[archetypeId] ?? ARCHETYPE_BY_ID['cinder-warden']
  const [yaw, setYaw] = useState(0)
  const [outfit, setOutfit] = useState(false)
  const [robe, setRobe] = useState(false)
  const [stance, setStance] = useState<Stance>('stand')
  const [body, setBody] = useState<StudioPose['body']>('idle')
  const [spell, setSpell] = useState<SpellClip | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
        e.preventDefault()
        setYaw((y) => y + 0.18)
      }
      if (e.code === 'KeyD' || e.code === 'ArrowRight') {
        e.preventDefault()
        setYaw((y) => y - 0.18)
      }
      if (e.code === 'KeyW' || e.code === 'ArrowUp') {
        e.preventDefault()
        setSpell(null)
        setStance(e.shiftKey ? 'stand' : 'walk')
        setBody(e.shiftKey ? 'run' : 'walk')
      }
      if (e.code === 'KeyS' || e.code === 'ArrowDown') {
        e.preventDefault()
        setSpell(null)
        setStance('stand')
        setBody('idle')
      }
      if (e.code === 'KeyR') {
        e.preventDefault()
        setSpell(null)
        setBody('run')
        setStance('stand')
      }
      if (e.code === 'KeyC') {
        e.preventDefault()
        setSpell(null)
        setStance('crouch')
        setBody(e.shiftKey ? 'crouch_walk' : 'crouch_idle')
      }
      if (e.code === 'KeyX') {
        e.preventDefault()
        setSpell(null)
        setStance('crouch')
        setBody('crouch_walk')
      }
      if (e.code === 'Space') {
        e.preventDefault()
        setSpell(null)
        setBody('jump')
      }
      if (e.code === 'KeyQ') {
        e.preventDefault()
        setSpell(null)
        setBody('roll')
      }
      if (e.code === 'KeyO') {
        e.preventDefault()
        setOutfit((v) => !v)
      }
      if (e.code === 'KeyL') {
        e.preventDefault()
        setRobe((v) => !v)
      }
      if (e.code === 'Digit1') {
        e.preventDefault()
        if (e.shiftKey) setStance('crouch')
        setSpell('spell1')
      }
      if (e.code === 'Digit2') {
        e.preventDefault()
        if (e.shiftKey) setStance('crouch')
        setSpell('spell2')
      }
      if (e.code === 'Digit3') {
        e.preventDefault()
        if (e.shiftKey) setStance('crouch')
        setSpell('spell3')
      }
      if (e.code === 'Digit4') {
        e.preventDefault()
        if (e.shiftKey) setStance('crouch')
        setSpell('levioso')
      }
      if (e.code === 'Digit5') {
        e.preventDefault()
        if (e.shiftKey) setStance('crouch')
        setSpell('descendo')
      }
      if (e.code === 'Escape') setPhase('title')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setPhase])

  const stats = useMemo(
    () => ({
      health: arch.maxHp * 14,
      defence: arch.stats.defense * 3,
      offence: arch.stats.damage * 3,
    }),
    [arch],
  )

  const pose: StudioPose = { body, spell, stance, outfit, robe }
  const layers = [!outfit && !robe ? 'nude' : null, outfit ? 'outfit' : null, robe ? 'robe' : null]
    .filter(Boolean)
    .join(' + ')

  return (
    <div className="app looking-glass">
      <div className="lg-stage">
        <Canvas
          camera={{ fov: 28, near: 0.08, far: 160, position: [0, 1.08, 4.35] }}
          dpr={[1, 1.5]}
          shadows
          gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
          style={{ width: '100%', height: '100%', display: 'block' }}
          resize={{ debounce: 0 }}
          onCreated={({ gl, size }) => {
            gl.setClearColor('#141c28', 1)
            gl.setSize(size.width || window.innerWidth, size.height || window.innerHeight, false)
          }}
        >
          <WardrobeCamera />
          <color attach="background" args={['#141c28']} />
          <fog attach="fog" args={['#141c28', 10, 22]} />
          <ambientLight intensity={0.9} />
          <hemisphereLight args={['#d8e4f0', '#2a2018', 0.6]} />
          <directionalLight position={[1.4, 3.2, 3.2]} intensity={2.6} />
          <directionalLight position={[-2.2, 1.6, 1.6]} intensity={0.75} color="#8eb4d4" />
          <pointLight position={[0, 1.6, 2.4]} intensity={1.3} distance={9} />
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
            <circleGeometry args={[2.1, 48]} />
            <meshStandardMaterial color="#1c2430" roughness={0.88} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
            <ringGeometry args={[0.72, 0.78, 48]} />
            <meshBasicMaterial color="#d4b15a" />
          </mesh>
          <CharacterStudioFigure pose={pose} yaw={yaw} onSpellEnd={() => setSpell(null)} />
        </Canvas>
      </div>

      <header className="lg-top">
        <div className="lg-identity">
          <div className="lg-level">
            <span>Studio</span>
            <b>01</b>
          </div>
          <div>
            <h1>{name || arch.name}</h1>
            <p className="lg-gold">{layers}</p>
          </div>
        </div>
        <div className="lg-stats">
          <div><span>Health</span><b>{stats.health}</b></div>
          <div><span>Defence</span><b>{stats.defence}</b></div>
          <div><span>Offence</span><b>{stats.offence}</b></div>
        </div>
      </header>

      <p className="lg-hint">
        Nude first, then O outfit, L robe. A/D turn. W walk, Shift+W run, C crouch, X crouch-walk, Space jump, Q roll.
        Stance then 1–5 casts. Shift+1–5 force crouch casts.
      </p>

      <div className="lg-slots left">
        <button className="lg-slot" onClick={() => { sfx.ui(); setOutfit((v) => !v) }}>
          <div className="lg-slot-label">Layer 1</div>
          <div className={`lg-slot-face ${outfit ? 'filled' : 'empty'}`}>
            <span>{outfit ? 'Outfit' : 'Nude'}</span>
          </div>
        </button>
        <button className="lg-slot" onClick={() => { sfx.ui(); setRobe((v) => !v) }}>
          <div className="lg-slot-label">Layer 2</div>
          <div className={`lg-slot-face ${robe ? 'filled' : 'empty'}`}>
            <span>{robe ? 'Robe' : 'Off'}</span>
          </div>
        </button>
      </div>

      <div className="lg-loco lg-loco-stance">
        {STANCE_BUTTONS.map((b) => (
          <button
            key={b.id}
            className={`btn ghost ${stance === b.id ? 'on' : ''}`}
            onClick={() => {
              sfx.ui()
              setStance(b.id)
              if (b.id === 'stand' && (body === 'walk' || body.startsWith('crouch'))) setBody('idle')
              if (b.id === 'walk') setBody('walk')
              if (b.id === 'crouch' && !String(body).startsWith('crouch')) setBody('crouch_idle')
            }}
          >
            {b.label}
          </button>
        ))}
      </div>

      <div className="lg-loco">
        {BODY_BUTTONS.map((b) => (
          <button
            key={b.id}
            className={`btn ghost ${body === b.id && !spell ? 'on' : ''}`}
            onClick={() => {
              sfx.ui()
              setSpell(null)
              setBody(b.id)
              if (b.id.startsWith('crouch')) setStance('crouch')
              else if (b.id === 'walk' || b.id === 'run') setStance(b.id === 'walk' ? 'walk' : 'stand')
              else setStance('stand')
            }}
          >
            {b.label}
          </button>
        ))}
        {SPELL_BUTTONS.map((b) => (
          <button
            key={b.id}
            className={`btn ghost ${spell === b.id ? 'on' : ''}`}
            onClick={() => {
              sfx.confirm()
              setSpell(b.id)
            }}
          >
            {b.label}
          </button>
        ))}
      </div>

      <footer className="lg-foot">
        <button
          className="btn ghost"
          onClick={() => {
            sfx.ui()
            setOutfit(false)
            setRobe(false)
            setStance('stand')
            setBody('idle')
            setSpell(null)
          }}
        >
          Nude reset
        </button>
        <button
          className="btn"
          onClick={() => {
            sfx.ui()
            setPhase('title')
          }}
        >
          Back
        </button>
      </footer>
    </div>
  )
}

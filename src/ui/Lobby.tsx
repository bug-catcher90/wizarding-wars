import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { Suspense, useEffect, type ReactNode } from 'react'
import { GAME_MODES } from '../data/servers'
import { Atmosphere } from '../game/scene/Castle'
import { sfx, unlockAudio } from '../game/audio'
import { useCanvasQuality } from '../game/graphics'
import { useGame } from '../state/store'
import { HudBack, HudBtn } from './HudChrome'
import { ProfileMark } from './ProfileMark'
import { PlayerFigure, StudioCamera, StudioCanvas, StudioLights } from './StudioStage'

export function Stage({ children }: { children: ReactNode }) {
  const q = useCanvasQuality()
  return (
    <div className="app">
      <div className="bg-3d">
        <Canvas camera={{ position: [30, 13, 38], fov: 38 }} dpr={q.dpr} shadows={q.shadows}>
          <Suspense fallback={null}>
            <Atmosphere />
            <OrbitControls enablePan={false} enableZoom={false} autoRotate autoRotateSpeed={0.18} target={[0, 7.4, 0]} />
          </Suspense>
        </Canvas>
      </div>
      <div className="vignette" />
      {children}
    </div>
  )
}

function begin() {
  unlockAudio()
  sfx.confirm()
  useGame.getState().setPhase('menu')
}

export function TitleScreen() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyX' || e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault()
        begin()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return (
    <Stage>
      <button type="button" className="overlay title-screen" onClick={begin} aria-label="Press X to start">
        <h1 className="title">Wizarding Wars</h1>
        <p className="press-x">Press X to start</p>
      </button>
    </Stage>
  )
}

const MENU: { phase: 'appearance' | 'gear' | 'skills' | 'settings' | 'gameSelect'; label: string }[] = [
  { phase: 'appearance', label: 'Appearance' },
  { phase: 'gear', label: 'Gear' },
  { phase: 'skills', label: 'Skills' },
  { phase: 'settings', label: 'Settings' },
  { phase: 'gameSelect', label: 'Go to War' },
]

export function MainMenu() {
  const setPhase = useGame((s) => s.setPhase)
  return (
    <Stage>
      <h1 className="menu-title">Wizarding Wars</h1>
      <div className="menu">
        <div className="menu-col">
          <div className="menu-id">
            <ProfileMark />
          </div>
          <nav className="menu-nav">
            {MENU.map((item) => (
              <button
                key={item.phase}
                className={`menu-link ${item.phase === 'gameSelect' ? 'war' : ''}`}
                onClick={() => {
                  unlockAudio()
                  sfx.ui()
                  setPhase(item.phase)
                }}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </div>
        <div className="menu-figure">
          <StudioCanvas alpha className="menu-stage">
            <StudioCamera pos={[0.35, 1.05, 4.2]} look={[0, 0.95, 0]} fov={26} />
            <StudioLights />
            <PlayerFigure yaw={0.35} />
          </StudioCanvas>
        </div>
      </div>
    </Stage>
  )
}

export function GameSelect() {
  const selected = useGame((s) => s.selectedGame)
  const select = useGame((s) => s.selectGame)
  const start = useGame((s) => s.startMatch)
  const setPhase = useGame((s) => s.setPhase)
  const chosen = GAME_MODES.find((m) => m.id === selected)
  return (
    <Stage>
      <div className="overlay" style={{ justifyContent: 'flex-start', paddingTop: 48 }}>
        <div className="nav">
          <span />
          <h2>Go to War</h2>
          <span className="muted">Pick a mode</span>
        </div>
        <div className="grid modes">
          {GAME_MODES.map((m) => (
            <button
              key={m.id}
              className={`card ${selected === m.id ? 'selected' : ''} ${m.locked ? 'locked' : ''}`}
              disabled={m.locked}
              onClick={() => {
                sfx.ui()
                select(m.id)
              }}
              onDoubleClick={() => {
                if (m.locked) return
                sfx.confirm()
                select(m.id)
                start()
              }}
            >
              <div className="tag">{m.tag}</div>
              <h3>{m.name}</h3>
              <p>{m.description}</p>
            </button>
          ))}
        </div>
        <div className="row">
          <button
            className="btn primary"
            disabled={!chosen || chosen.locked}
            onClick={() => {
              sfx.confirm()
              start()
            }}
          >
            Play
          </button>
        </div>
        <HudBack>
          <HudBtn
            onClick={() => {
              sfx.ui()
              setPhase('menu')
            }}
          >
            Back
          </HudBtn>
        </HudBack>
      </div>
    </Stage>
  )
}

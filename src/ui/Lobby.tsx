import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { Suspense, useEffect, type ReactNode } from 'react'
import { bracketForLevels } from '../data/balance'
import { GEAR_BY_ID } from '../data/gearCatalog'
import { CATALOG_BY_ID } from '../data/spellKit'
import { PRACTICE_SQUAD } from '../data/squad'
import { TALENT_BY_ID } from '../data/branches'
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

const MENU: { phase: 'appearance' | 'gear' | 'spells' | 'skills' | 'rewards' | 'settings' | 'gameSelect'; label: string }[] = [
  { phase: 'appearance', label: 'Appearance' },
  { phase: 'gear', label: 'Gear' },
  { phase: 'spells', label: 'Spells' },
  { phase: 'skills', label: 'Talents' },
  { phase: 'rewards', label: 'Rewards' },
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
  const setPhase = useGame((s) => s.setPhase)
  const enterLobby = () => {
    sfx.confirm()
    setPhase('lobby')
  }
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
                select(m.id)
                enterLobby()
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
            onClick={enterLobby}
          >
            Continue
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

export function WarLobby() {
  const name = useGame((s) => s.playerName)
  const level = useGame((s) => s.level)
  const ready = useGame((s) => s.ready)
  const setReady = useGame((s) => s.setReady)
  const start = useGame((s) => s.startMatch)
  const setPhase = useGame((s) => s.setPhase)
  const equipped = useGame((s) => s.equipped)
  const picks = useGame((s) => s.talentPicks)
  const spells = useGame((s) => s.spells)
  const mode = useGame((s) => s.selectedGame)
  const members = [{ name: name.trim() || 'You', level }, ...PRACTICE_SQUAD]
  const bracket = bracketForLevels(members.map((m) => m.level))
  const gear = Object.values(equipped)
    .map((id) => (id ? GEAR_BY_ID[id]?.name : null))
    .filter(Boolean)
    .join(', ')
  return (
    <Stage>
      <div className="overlay lobby">
        <div className="filigree sort-stage">
          <p className="kicker">{mode === 'duel-circle' ? 'Duel Circle' : 'Courtyard of Veils'}</p>
          <h1 className="title" style={{ fontSize: 42 }}>Lobby</h1>
          <p>Bracket {bracket.name}. Gear found in this match is tier {bracket.gearTier}.</p>
          <ul className="result-list">
            {members.map((m) => (
              <li key={m.name}>
                {m.name} · level {m.level}
                {m.name === (name.trim() || 'You') ? (ready ? ' · ready' : ' · not ready') : ' · ready'}
              </li>
            ))}
          </ul>
          <p>{gear}</p>
          <p>
            {CATALOG_BY_ID[spells.attacks[0]]?.name}, {CATALOG_BY_ID[spells.attacks[1]]?.name}, {CATALOG_BY_ID[spells.control]?.name},{' '}
            {CATALOG_BY_ID[spells.movement]?.name}
          </p>
          <p>
            {[picks.combat, picks.survival, picks.teamwork].map((id) => (id ? TALENT_BY_ID[id]?.name : 'No talent')).join(' · ')}
          </p>
          <div className="row">
            <button className="btn" onClick={() => setPhase('gear')}>Gear</button>
            <button className="btn" onClick={() => setPhase('spells')}>Spells</button>
            <button className="btn" onClick={() => setPhase('skills')}>Talents</button>
            <button className={`btn ${ready ? 'primary' : ''}`} onClick={() => setReady(!ready)}>
              {ready ? 'Ready' : 'Ready up'}
            </button>
            <button className="btn primary" disabled={!ready} onClick={() => { sfx.confirm(); start() }}>
              Start
            </button>
          </div>
        </div>
        <HudBack>
          <HudBtn onClick={() => setPhase('gameSelect')}>Back</HudBtn>
        </HudBack>
      </div>
    </Stage>
  )
}

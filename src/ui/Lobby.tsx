import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { Suspense, useEffect, useState, type ReactNode } from 'react'
import { bracketForLevels } from '../data/balance'
import type { Appearance } from '../data/appearance'
import { PRACTICE_SQUAD } from '../data/squad'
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

const DAILY = [
  { name: 'Win a courtyard match', have: 0, need: 1, xp: 250 },
  { name: 'Eliminate 3 rivals', have: 0, need: 3, xp: 250 },
  { name: 'Revive a teammate', have: 0, need: 1, xp: 250 },
]

const MATES: { name: string; level: number; look: Appearance; at: [number, number, number]; yaw: number }[] = [
  { name: 'Bram', level: PRACTICE_SQUAD[0].level, look: { gender: 'male', skin: 'bronze', hair: 'short02', hairColor: 'espresso', eyes: 'brown', hand: 'right' }, at: [-0.15, 0, 0.28], yaw: 0.02 },
  { name: 'Ivy', level: PRACTICE_SQUAD[1].level, look: { gender: 'female', skin: 'honey', hair: 'ponytail01', hairColor: 'auburn', eyes: 'blue', hand: 'right' }, at: [2.05, 0, 0.32], yaw: 0.16 },
  { name: 'Nell', level: PRACTICE_SQUAD[2].level, look: { gender: 'female', skin: 'olive', hair: 'braid01', hairColor: 'raven', eyes: 'grey', hand: 'left' }, at: [1.0, 0, 0.62], yaw: 0.06 },
]

const TOP: { phase: 'appearance' | 'gear' | 'spells' | 'skills' | 'settings'; label: string }[] = [
  { phase: 'appearance', label: 'Appearance' },
  { phase: 'gear', label: 'Gear' },
  { phase: 'spells', label: 'Spells' },
  { phase: 'skills', label: 'Talents' },
  { phase: 'settings', label: 'Settings' },
]

export function WarLobby() {
  const name = useGame((s) => s.playerName)
  const level = useGame((s) => s.level)
  const start = useGame((s) => s.startMatch)
  const setPhase = useGame((s) => s.setPhase)
  const mode = useGame((s) => s.selectedGame)
  const [arrived, setArrived] = useState(1)
  const [count, setCount] = useState<number | null>(null)
  const squad = [{ name: name.trim() || 'You', level }, ...PRACTICE_SQUAD]
  const bracket = bracketForLevels(squad.map((m) => m.level))
  const modeName = mode === 'duel-circle' ? 'Duel Circle' : 'Courtyard of Veils'
  const full = arrived >= 4

  useEffect(() => {
    const id = window.setInterval(() => setArrived((n) => Math.min(4, n + 1)), 1400)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    if (!full) {
      setCount(null)
      return
    }
    setCount(10)
    const id = window.setInterval(() => {
      setCount((current) => {
        if (current == null) return 9
        if (current <= 1) {
          window.clearInterval(id)
          sfx.confirm()
          start()
          return 0
        }
        return current - 1
      })
    }, 1000)
    return () => window.clearInterval(id)
  }, [full, start])

  const cancel = () => {
    sfx.ui()
    setPhase('gameSelect')
  }

  const status = full ? `Starting in ${count ?? 10}s` : arrived < 2 ? 'Searching for a match' : 'Waiting for others'

  return (
    <Stage>
      <StudioCanvas alpha className="war-figures">
        <StudioCamera pos={[1.15, 1.2, 6.8]} look={[0.95, 0.98, 0]} fov={30} />
        <StudioLights />
        <group position={[1.25, 0, 0]}>
          <PlayerFigure yaw={0.12} />
        </group>
        {MATES.slice(0, Math.max(0, arrived - 1)).map((mate) => (
          <group key={mate.name} position={mate.at}>
            <PlayerFigure yaw={mate.yaw} look={mate.look} />
          </group>
        ))}
      </StudioCanvas>
      <div className="war-lobby">
        <nav className="war-top">
          {TOP.map((item) => (
            <button
              key={item.phase}
              type="button"
              onClick={() => {
                sfx.ui()
                setPhase(item.phase)
              }}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <aside className="war-challenges">
          <header>
            <b>Daily challenges</b>
          </header>
          <ul>
            {DAILY.map((row) => (
              <li key={row.name}>
                <span>{row.name}</span>
                <i>
                  {row.have}/{row.need}
                </i>
                <em>{row.xp} XP</em>
              </li>
            ))}
          </ul>
        </aside>
        <aside className="war-squad">
          <header>
            <b>Your squad</b>
            <span>{arrived}/4</span>
          </header>
          <ul>
            <li>
              {name.trim() || 'You'} · {level}
            </li>
            {MATES.slice(0, Math.max(0, arrived - 1)).map((mate) => (
              <li key={mate.name}>
                {mate.name} · {mate.level}
              </li>
            ))}
          </ul>
        </aside>
        <aside className="war-search">
          <p className="kicker">{modeName}</p>
          <p>Bracket {bracket.name} · tier {bracket.gearTier} gear</p>
          {full && count != null ? <strong className="counting">{count}</strong> : <strong>{status}</strong>}
          {full && <p className="war-wait">Starting</p>}
          <button type="button" onClick={cancel}>
            Cancel
          </button>
        </aside>
      </div>
    </Stage>
  )
}

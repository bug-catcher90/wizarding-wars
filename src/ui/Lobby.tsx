import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { Suspense, useEffect, useState, type ReactNode } from 'react'
import { bracketForLevels } from '../data/balance'
import type { Appearance } from '../data/appearance'
import { PRACTICE_SQUAD } from '../data/squad'
import { GAME_MODES } from '../data/servers'
import { sidePlan, type MatchKind } from '../rules/queue'
import { VillageBackdrop } from '../game/scene/Bellhollow'
import { sfx, unlockAudio } from '../game/audio'
import { readGamepad } from '../game/pads'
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
        <Canvas camera={{ position: [36, 18, 42], fov: 38 }} dpr={q.dpr} shadows={q.shadows}>
          <Suspense fallback={null}>
            <VillageBackdrop />
            <OrbitControls enablePan={false} enableZoom={false} autoRotate autoRotateSpeed={0.18} target={[0, 2, 0]} />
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
    let prev = false
    let raf = 0
    const tick = () => {
      raf = window.requestAnimationFrame(tick)
      const down = Boolean(readGamepad()?.buttons[0]?.pressed)
      if (down && !prev) begin()
      prev = down
    }
    raf = window.requestAnimationFrame(tick)
    window.addEventListener('keydown', onKey)
    return () => {
      window.cancelAnimationFrame(raf)
      window.removeEventListener('keydown', onKey)
    }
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
          <button
            className="menu-link sandbox"
            onClick={() => {
              unlockAudio()
              sfx.confirm()
              useGame.getState().startSandbox()
            }}
          >
            Sandbox
          </button>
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
    useGame.getState().beginQueue()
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

const ROSTER: { name: string; level: number }[] = [
  { name: 'Bram', level: PRACTICE_SQUAD[0].level },
  { name: 'Ivy', level: PRACTICE_SQUAD[1].level },
  { name: 'Nell', level: PRACTICE_SQUAD[2].level },
  { name: 'Alaric', level: 4 },
  { name: 'Briony', level: 5 },
  { name: 'Cressida', level: 7 },
  { name: 'Dorian', level: 2 },
  { name: 'Elowen', level: 8 },
  { name: 'Fenwick', level: 3 },
  { name: 'Gisele', level: 6 },
  { name: 'Hadrian', level: 1 },
  { name: 'Isolde', level: 5 },
  { name: 'Jorah', level: 4 },
  { name: 'Kael', level: 7 },
  { name: 'Liora', level: 2 },
]

function groups(mode: string, n: number) {
  if (mode === 'solos') return 'each student alone'
  if (mode === 'duos') {
    const teams = Math.min(8, Math.ceil(n / 2))
    return `${teams} ${teams === 1 ? 'pair' : 'pairs'}`
  }
  const teams = Math.min(4, Math.ceil(n / 4))
  return `${teams} ${teams === 1 ? 'team of four' : 'teams of four'}`
}

function useQueueClock() {
  const queueStartedAt = useGame((s) => s.queueStartedAt)
  const countdownEndsAt = useGame((s) => s.countdownEndsAt)
  const arrived = useGame((s) => s.queueArrived)
  const mode = useGame((s) => s.selectedGame)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 200)
    return () => window.clearInterval(id)
  }, [])
  const left = countdownEndsAt != null ? Math.max(0, Math.ceil((countdownEndsAt - now) / 1000)) : null
  return { queueStartedAt, arrived, mode, left }
}

export function MatchQueueChip() {
  const phase = useGame((s) => s.phase)
  const { queueStartedAt, arrived, mode, left } = useQueueClock()
  if (!queueStartedAt || phase === 'lobby' || phase === 'match' || phase === 'gameSelect') return null
  const name = GAME_MODES.find((m) => m.id === mode)?.name ?? 'Match'
  return (
    <div className="queue-chip">
      <b>{name}</b>
      <span>{arrived}/16 in the courtyard</span>
      {left != null ? <strong>Starting in {left}s</strong> : <em>Waiting</em>}
    </div>
  )
}

export function WarLobby() {
  const name = useGame((s) => s.playerName)
  const level = useGame((s) => s.level)
  const setPhase = useGame((s) => s.setPhase)
  const { arrived, mode, left } = useQueueClock()
  const present = [{ name: name.trim() || 'You', level }, ...ROSTER.slice(0, Math.max(0, arrived - 1))]
  const kind: MatchKind = mode === 'solos' || mode === 'duos' || mode === 'squads' ? mode : 'squads'
  const plan = sidePlan(kind, present.length)
  const bracket = bracketForLevels(present.map((m) => m.level))
  const modeName = GAME_MODES.find((m) => m.id === mode)?.name ?? '4v4'
  const counting = left != null

  useEffect(() => {
    if (useGame.getState().queueStartedAt == null) useGame.getState().beginQueue()
  }, [])

  const cancel = () => {
    sfx.ui()
    useGame.getState().cancelQueue()
  }

  const status = 'Local bots are taking the empty desks'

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
            <b>Students</b>
            <span>{arrived}/16</span>
          </header>
          <ul>
            {present.map((mate, i) => (
              <li key={`${mate.name}-${i}`}>
                {mate.name} · {mate.level}
                {kind !== 'solos' ? ` · side ${plan.sides[i] + 1}` : ''}
              </li>
            ))}
          </ul>
        </aside>
        <aside className="war-search">
          <p className="kicker">{modeName}</p>
          <p>Bracket {bracket.name} · tier {bracket.gearTier} gear</p>
          <p>{groups(mode, arrived)}</p>
          {counting ? <strong className="counting">{left}</strong> : <strong>{status}</strong>}
          <p className="war-wait">{counting ? 'The local match is starting.' : 'This courtyard is on your machine. No one else is connected.'}</p>
          <button
            type="button"
            onClick={() => {
              sfx.confirm()
              useGame.setState({ queueArrived: 16 })
              useGame.getState().startMatch()
            }}
          >
            Start local match
          </button>
          <button type="button" onClick={cancel}>
            Cancel
          </button>
        </aside>
      </div>
    </Stage>
  )
}

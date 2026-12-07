import { Canvas } from '@react-three/fiber'
import { Suspense, useEffect, useMemo, useState } from 'react'
import { bracketForLevels } from '../data/balance'
import { PRACTICE_SQUAD } from '../data/squad'
import { GameEngine } from './engine'
import { MatchWorld } from './scene/World'
import { HUD } from '../ui/HUD'
import { accountOf, useGame } from '../state/store'
import { sfx } from './audio'
import { useCanvasQuality } from './graphics'

export function GameCanvas() {
  const playerName = useGame((s) => s.playerName)
  const selectedArchetype = useGame((s) => s.selectedArchetype)
  const assignedTeam = useGame((s) => s.assignedTeam)
  const selectedServer = useGame((s) => s.selectedServer)
  const selectedGame = useGame((s) => s.selectedGame)
  const matchPlayers = useGame((s) => s.matchPlayers)
  const level = useGame((s) => s.level)
  const settings = useGame((s) => s.settings)
  const quality = useCanvasQuality()
  const engine = useMemo(
    () => {
      const cfg = useGame.getState()
      const mode =
        selectedGame === 'sandbox' || selectedGame === 'solos' || selectedGame === 'duos' || selectedGame === 'squads'
          ? selectedGame
          : 'squads'
      return new GameEngine({
        playerName,
        archetypeId: selectedArchetype,
        teamId: assignedTeam,
        serverId: selectedServer,
        mode,
        players: matchPlayers || 16,
        account: accountOf(cfg),
        bracketTier: bracketForLevels([level, ...PRACTICE_SQUAD.map((m) => m.level)]).gearTier,
      })
    },
    [playerName, selectedArchetype, assignedTeam, selectedServer, selectedGame, matchPlayers, level],
  )
  if (import.meta.env.DEV) (globalThis as { __WW_ENGINE__?: GameEngine }).__WW_ENGINE__ = engine
  const [hud, setHud] = useState(() => engine.hud())
  const [locked, setLocked] = useState(false)
  const toggleHelp = useGame((s) => s.toggleHelp)

  useEffect(() => {
    const id = window.setInterval(() => setHud(engine.hud()), 80)
    return () => window.clearInterval(id)
  }, [engine])

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'KeyH') toggleHelp()
      if (e.code === 'Escape' && engine.sandbox) {
        document.exitPointerLock()
        useGame.getState().setPhase('menu')
        return
      }
      engine.inputKey(e.code, true)
      if (['Space', 'Tab', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ControlLeft', 'ControlRight'].includes(e.code)) e.preventDefault()
    }
    const up = (e: KeyboardEvent) => engine.inputKey(e.code, false)
    const move = (e: MouseEvent) => {
      if (!document.pointerLockElement) return
      const sense = settings.mouseSensitivity
      engine.mouseDx += e.movementX * sense
      engine.mouseDy += e.movementY * sense * (settings.invertY ? -1 : 1)
    }
    const md = (e: MouseEvent) => {
      if (e.button === 0) {
        engine.lmb = true
        sfx.cast()
      }
      if (e.button === 2) {
        engine.rmb = true
        sfx.shield()
      }
    }
    const mu = (e: MouseEvent) => {
      if (e.button === 0) engine.lmb = false
      if (e.button === 2) engine.rmb = false
    }
    const lock = () => setLocked(Boolean(document.pointerLockElement))
    const ctx = (e: MouseEvent) => e.preventDefault()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('mousemove', move)
    window.addEventListener('mousedown', md)
    window.addEventListener('mouseup', mu)
    document.addEventListener('pointerlockchange', lock)
    window.addEventListener('contextmenu', ctx)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mousedown', md)
      window.removeEventListener('mouseup', mu)
      document.removeEventListener('pointerlockchange', lock)
      window.removeEventListener('contextmenu', ctx)
    }
  }, [engine, toggleHelp, settings.mouseSensitivity, settings.invertY])

  const onLock = () => {
    document.body.requestPointerLock()
  }

  return (
    <div className="app">
      <div className="bg-3d">
        <Canvas
          camera={{ fov: 45, near: 0.08, far: 160, position: [-18, 1.7, 4] }}
          dpr={quality.dpr}
          shadows={quality.shadows}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
          onPointerDown={onLock}
        >
          <Suspense fallback={null}>
            <MatchWorld engine={engine} />
          </Suspense>
        </Canvas>
      </div>
      <HUD engine={engine} hud={hud} locked={locked} onLock={onLock} />
    </div>
  )
}

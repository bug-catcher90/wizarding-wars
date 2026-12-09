import { Canvas } from '@react-three/fiber'
import { Suspense, useEffect, useMemo, useState } from 'react'
import { bracketForLevels } from '../data/balance'
import { PRACTICE_SQUAD } from '../data/squad'
import { GameEngine } from './engine'
import { DOOR_SPECS } from '../data/bellhollow'
import { doorById, doorStates, openAllDoors, resetDoors } from './doors'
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
  if (import.meta.env.DEV) {
    const dev = globalThis as {
      __WW_ENGINE__?: GameEngine
      __WW_DOORS__?: {
        pose: (id: string, t: number) => { id: string; angle: number } | null
        ids: () => string[]
        openAll: () => void
        reset: () => void
      }
    }
    dev.__WW_ENGINE__ = engine
    dev.__WW_DOORS__ = {
      pose(id, t) {
        const door = doorById(id) ?? doorStates().find((item) => item.spec.id.includes(id)) ?? null
        if (!door) return null
        const angle = door.spec.closed + (door.spec.open - door.spec.closed) * t
        door.angle = angle
        door.target = angle
        door.moving = false
        door.blocked = false
        return { id: door.spec.id, angle }
      },
      ids: () => doorStates().map((door) => door.spec.id),
      openAll: openAllDoors,
      reset: () => resetDoors(DOOR_SPECS),
    }
  }
  const [hud, setHud] = useState(() => engine.hud())
  const [locked, setLocked] = useState(false)
  const [booted, setBooted] = useState(false)
  engine.bindings = settings.keyboard
  engine.padBinds = settings.controller
  engine.usePad = settings.input === 'controller'
  engine.invertY = settings.invertY
  engine.reducedMotion = settings.reducedMotion
  engine.overview = window.location.hash.includes('overview')
  engine.collisionDebug = window.location.hash.includes('collision')
  engine.view = window.location.hash.includes('inspect-') ? window.location.hash.split('inspect-')[1].split('&')[0] : ''

  useEffect(() => {
    const id = window.setInterval(() => setHud(engine.hud()), 80)
    return () => window.clearInterval(id)
  }, [engine])

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (engine.mapOpen && e.code !== 'Escape' && e.code !== 'KeyM') return
      engine.inputKey(e.code, true, e.repeat)
      if (['Space', 'Tab', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ControlLeft', 'ControlRight', 'KeyC', 'KeyQ', 'KeyR', 'KeyH', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault()
    }
    const up = (e: KeyboardEvent) => engine.inputKey(e.code, false)
    const move = (e: MouseEvent) => {
      if (!document.pointerLockElement) return
      const sense = settings.mouseSensitivity
      engine.mouseDx += e.movementX * sense * 1.35
      engine.mouseDy += e.movementY * sense * 1.35 * (settings.invertY ? -1 : 1)
    }
    const md = (e: MouseEvent) => {
      if (engine.mapOpen || engine.simPaused) return
      const code = e.button === 0 ? 'Mouse0' : e.button === 2 ? 'Mouse2' : `Mouse${e.button}`
      if (code === engine.bindings.protego) sfx.shield()
      engine.inputKey(code, true)
    }
    const mu = (e: MouseEvent) => {
      const code = e.button === 0 ? 'Mouse0' : e.button === 2 ? 'Mouse2' : `Mouse${e.button}`
      engine.inputKey(code, false)
    }
    const wheel = (e: WheelEvent) => {
      if (engine.mapOpen) return
      e.preventDefault()
      engine.inputKey(e.deltaY < 0 ? 'WheelUp' : 'WheelDown', true)
      engine.inputKey(e.deltaY < 0 ? 'WheelUp' : 'WheelDown', false)
    }
    const lock = () => {
      const held = Boolean(document.pointerLockElement)
      setLocked(held)
      if (!held) engine.keys.clear()
    }
    const hidden = () => {
      if (document.hidden) engine.keys.clear()
    }
    const ctx = (e: MouseEvent) => e.preventDefault()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('mousemove', move)
    window.addEventListener('mousedown', md)
    window.addEventListener('mouseup', mu)
    window.addEventListener('wheel', wheel, { passive: false })
    document.addEventListener('pointerlockchange', lock)
    document.addEventListener('visibilitychange', hidden)
    window.addEventListener('contextmenu', ctx)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mousedown', md)
      window.removeEventListener('mouseup', mu)
      window.removeEventListener('wheel', wheel)
      document.removeEventListener('pointerlockchange', lock)
      document.removeEventListener('visibilitychange', hidden)
      window.removeEventListener('contextmenu', ctx)
    }
  }, [engine, settings.mouseSensitivity, settings.invertY, settings.keyboard, settings.controller])

  const onLock = () => {
    document.body.requestPointerLock()
  }

  return (
    <div className="app">
      <div className="bg-3d">
        <Canvas
          camera={{ fov: settings.fov, near: 0.08, far: 980, position: [-18, 1.7, 4] }}
          dpr={quality.dpr}
          shadows={quality.shadows}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
          onPointerDown={onLock}
          onCreated={() => setBooted(true)}
        >
          <Suspense fallback={null}>
            <MatchWorld engine={engine} />
          </Suspense>
        </Canvas>
      </div>
      {!booted && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 20, display: 'grid', placeItems: 'center', color: '#f4ead8', background: '#14110e' }}>
          <p>Opening Bellhollow…</p>
        </div>
      )}
      <HUD engine={engine} hud={hud} locked={locked || settings.input === 'controller'} onLock={onLock} />
    </div>
  )
}

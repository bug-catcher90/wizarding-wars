import { Canvas } from '@react-three/fiber'
import { Suspense, useEffect, useMemo, useState } from 'react'
import { GameEngine } from './engine'
import { MatchWorld } from './scene/World'
import { HUD } from '../ui/HUD'
import { useGame } from '../state/store'
import { sfx } from './audio'

export function GameCanvas() {
  const cfg = useGame.getState()
  const engine = useMemo(
    () =>
      new GameEngine({
        playerName: cfg.playerName,
        archetypeId: cfg.selectedArchetype,
        teamId: cfg.assignedTeam,
        serverId: cfg.selectedServer,
        mode: cfg.selectedGame === 'duel-circle' ? 'duel' : 'wardfall',
      }),
    [cfg.playerName, cfg.selectedArchetype, cfg.assignedTeam, cfg.selectedServer, cfg.selectedGame],
  )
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
      engine.inputKey(e.code, true)
      if (['Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ControlLeft', 'ControlRight'].includes(e.code)) e.preventDefault()
    }
    const up = (e: KeyboardEvent) => engine.inputKey(e.code, false)
    const move = (e: MouseEvent) => {
      if (!document.pointerLockElement) return
      engine.mouseDx += e.movementX
      engine.mouseDy += e.movementY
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
  }, [engine, toggleHelp])

  const onLock = () => {
    document.body.requestPointerLock()
  }

  return (
    <div className="app">
      <div className="bg-3d">
        <Canvas
          camera={{ fov: 45, near: 0.08, far: 160, position: [-18, 1.7, 4] }}
          dpr={[1, 1.5]}
          shadows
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

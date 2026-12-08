import { useEffect, useState, type ReactNode } from 'react'
import { KEYBOARD_GROUPS, PAD_ROWS, keyLabel, padLabel, type ActionId, type KeyboardBindings, type PadAction, type PadBindings } from '../data/controls'
import { QUALITY, type Quality } from '../data/settings'
import { MAX_LEVEL } from '../data/talents'
import { sfx } from '../game/audio'
import { padDisplayName, padInfo, readGamepad, subscribePad } from '../game/pads'
import { useGame } from '../state/store'
import { MatchQueueChip, Stage } from './Lobby'
import { HudBack, HudBtn } from './HudChrome'

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="set-row">
      <div>
        <strong>{label}</strong>
        {hint && <p>{hint}</p>}
      </div>
      <div className="set-control">{children}</div>
    </label>
  )
}

function usePadConnected() {
  const [info, setInfo] = useState(padInfo)
  useEffect(() => {
    const look = () => setInfo(padInfo())
    look()
    const off = subscribePad(look)
    return () => {
      off()
    }
  }, [])
  return info
}

export function SettingsPage() {
  const settings = useGame((s) => s.settings)
  const setSettings = useGame((s) => s.setSettings)
  const level = useGame((s) => s.level)
  const setLevel = useGame((s) => s.setLevel)
  const setPhase = useGame((s) => s.setPhase)
  const pad = usePadConnected()
  const padOn = Boolean(pad)
  const scheme = settings.input
  const [listen, setListen] = useState<string | null>(null)

  useEffect(() => {
    if (listen) document.body.dataset.padSuspend = '1'
    else delete document.body.dataset.padSuspend
    return () => {
      delete document.body.dataset.padSuspend
    }
  }, [listen])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (listen && scheme !== 'controller') {
        e.preventDefault()
        if (e.code !== 'Escape') {
          sfx.ui()
          setSettings({ keyboard: { ...useGame.getState().settings.keyboard, [listen]: e.code } as KeyboardBindings })
        }
        setListen(null)
        return
      }
      if (e.code === 'Escape') setPhase(useGame.getState().hub === 'lobby' ? 'lobby' : 'menu')
    }
    const onMouse = (e: MouseEvent) => {
      if (!listen || scheme === 'controller') return
      if (e.target instanceof Element && e.target.closest('.bind-key')) return
      e.preventDefault()
      const code = e.button === 0 ? 'Mouse0' : e.button === 2 ? 'Mouse2' : `Mouse${e.button}`
      sfx.ui()
      setSettings({ keyboard: { ...useGame.getState().settings.keyboard, [listen]: code } as KeyboardBindings })
      setListen(null)
    }
    const onWheel = (e: WheelEvent) => {
      if (!listen || scheme === 'controller') return
      e.preventDefault()
      sfx.ui()
      setSettings({ keyboard: { ...useGame.getState().settings.keyboard, [listen]: e.deltaY < 0 ? 'WheelUp' : 'WheelDown' } as KeyboardBindings })
      setListen(null)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onMouse)
    window.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousedown', onMouse)
      window.removeEventListener('wheel', onWheel)
    }
  }, [setPhase, listen, scheme, setSettings])

  useEffect(() => {
    if (!listen || scheme !== 'controller') return
    const held = new Set<number>()
    let primed = false
    const id = window.setInterval(() => {
      const pad = readGamepad()
      if (!pad) return
      if (!primed) {
        pad.buttons.forEach((button, i) => {
          if (button?.pressed) held.add(i)
        })
        primed = true
        return
      }
      for (let i = 0; i < pad.buttons.length; i++) {
        const pressed = pad.buttons[i]?.pressed
        if (pressed && !held.has(i)) {
          sfx.ui()
          setSettings({ controller: { ...useGame.getState().settings.controller, [listen]: i } as PadBindings })
          setListen(null)
          return
        }
        if (pressed) held.add(i)
        else held.delete(i)
      }
    }, 40)
    return () => window.clearInterval(id)
  }, [listen, scheme, setSettings])

  return (
    <Stage>
      <MatchQueueChip />
      <div className="overlay" style={{ justifyContent: 'flex-start', paddingTop: 48, overflow: 'auto' }}>
        <div className="nav">
          <span />
          <h2>Settings</h2>
          <span />
        </div>
        <div className="set-card">
          <Row label="Volume" hint="Master level for beeps and casts.">
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={settings.volume}
              onChange={(e) => setSettings({ volume: Number(e.target.value) })}
            />
            <b>{Math.round(settings.volume * 100)}</b>
          </Row>
          <Row label="Graphics" hint={QUALITY[settings.quality].blurb}>
            <div className="set-pills">
              {(Object.keys(QUALITY) as Quality[]).map((id) => (
                <button
                  key={id}
                  className={`btn ghost ${settings.quality === id ? 'on' : ''}`}
                  onClick={() => {
                    sfx.ui()
                    setSettings({ quality: id })
                  }}
                >
                  {QUALITY[id].label}
                </button>
              ))}
            </div>
          </Row>
          <Row label="Field of view" hint="The shoulder camera stays at 45 unless you change this.">
            <input
              type="range"
              min={40}
              max={75}
              step={1}
              value={settings.fov}
              onChange={(e) => setSettings({ fov: Number(e.target.value) })}
            />
            <b>{Math.round(settings.fov)}</b>
          </Row>
          <Row label="Look sensitivity" hint="How far the camera turns for a given mouse move in a match.">
            <input
              type="range"
              min={0.2}
              max={3}
              step={0.05}
              value={settings.mouseSensitivity}
              onChange={(e) => setSettings({ mouseSensitivity: Number(e.target.value) })}
            />
            <b>{settings.mouseSensitivity.toFixed(2)}</b>
          </Row>
          <Row label="Invert look Y" hint="Up on the mouse looks down.">
            <input
              type="checkbox"
              checked={settings.invertY}
              onChange={(e) => setSettings({ invertY: e.target.checked })}
            />
          </Row>
          <Row label="Reduced motion" hint="Turns off head bob and camera impulse.">
            <input
              type="checkbox"
              checked={settings.reducedMotion}
              onChange={(e) => setSettings({ reducedMotion: e.target.checked })}
            />
          </Row>
        </div>
        <div className="set-card">
          <p className="set-group">Controls</p>
          {padOn ? (
            <>
              <div className="scheme-cards">
                <button
                  type="button"
                  className={`scheme-card ${scheme === 'keyboard' ? 'on' : ''}`}
                  onClick={() => {
                    sfx.ui()
                    setSettings({ input: 'keyboard' })
                  }}
                >
                  <b>Keyboard</b>
                  <span>Mouse and keys</span>
                </button>
                <button
                  type="button"
                  className={`scheme-card ${scheme === 'controller' ? 'on' : ''}`}
                  onClick={() => {
                    sfx.ui()
                    setSettings({ input: 'controller' })
                  }}
                >
                  <b>Controller</b>
                  <span>{padDisplayName(pad?.id ?? '')}</span>
                </button>
              </div>
              <p className="set-warn">
                {scheme === 'controller'
                  ? 'This pad drives menus and battle. Stick moves, Cross confirms, Circle goes back. Click a binding, then press the new button.'
                  : 'Keyboard and mouse stay in charge. Choose Controller to play the menus and the match with the pad.'}
              </p>
            </>
          ) : (
            <p className="set-warn">
              No controller yet. Connect the pad, click this window, then press Cross or any face button. macOS only tells the browser about a PlayStation pad after that press.
            </p>
          )}
          {scheme === 'controller'
            ? PAD_ROWS.map((row) => (
                <Row key={row.id} label={row.label} hint={row.hint}>
                  <button
                    type="button"
                    className={`bind-key ${listen === row.id ? 'listening' : ''}`}
                    onClick={() => setListen(row.id)}
                  >
                    {listen === row.id ? 'Press a button' : padLabel(settings.controller[row.id as PadAction])}
                  </button>
                </Row>
              ))
            : KEYBOARD_GROUPS.map((group) => (
                <div key={group.title}>
                  <p className="set-group">{group.title}</p>
                  {group.rows.map((row) => (
                    <Row key={`${group.title}-${row.id}`} label={row.label} hint={row.hint}>
                      <button
                        type="button"
                        className={`bind-key ${listen === row.id ? 'listening' : ''}`}
                        onClick={() => setListen(row.id)}
                      >
                        {listen === row.id ? 'Press a key' : keyLabel(settings.keyboard[row.id as ActionId])}
                      </button>
                    </Row>
                  ))}
                </div>
              ))}
        </div>
        <div className="set-card">
          <p className="set-warn">Testing aid — not a live reward. Sets your level so talent trees can be tried.</p>
          <Row label="Level" hint={`1 to ${MAX_LEVEL}. Dropping below spent talents refunds them.`}>
            <input
              type="range"
              min={1}
              max={MAX_LEVEL}
              step={1}
              value={level}
              onChange={(e) => setLevel(Number(e.target.value))}
            />
            <b>{level}</b>
          </Row>
        </div>
        <HudBack>
          <HudBtn
            onClick={() => {
              sfx.ui()
              setPhase(useGame.getState().hub === 'lobby' ? 'lobby' : 'menu')
            }}
          >
            Back
          </HudBtn>
        </HudBack>
      </div>
    </Stage>
  )
}

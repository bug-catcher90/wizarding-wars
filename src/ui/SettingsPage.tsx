import { useEffect, type ReactNode } from 'react'
import { QUALITY, type Quality } from '../data/settings'
import { MAX_LEVEL } from '../data/talents'
import { sfx } from '../game/audio'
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

export function SettingsPage() {
  const settings = useGame((s) => s.settings)
  const setSettings = useGame((s) => s.setSettings)
  const level = useGame((s) => s.level)
  const setLevel = useGame((s) => s.setLevel)
  const setPhase = useGame((s) => s.setPhase)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') setPhase(useGame.getState().hub === 'lobby' ? 'lobby' : 'menu')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setPhase])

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

import { useEffect, useState } from 'react'
import {
  EYE_COLORS,
  GENDERS,
  HAIR_COLORS,
  HAIR_STYLES,
  SKIN_TONES,
  eyeColor,
  hairIcon,
  hairStyle,
  skinTone,
  type Appearance as Look,
} from '../data/appearance'
import { sfx } from '../game/audio'
import { useGame } from '../state/store'
import { PlayerFigure, StudioCamera, StudioCanvas, StudioFloor, StudioLights } from './StudioStage'

type Panel = 'gender' | 'skin' | 'hair' | 'eyes'

const PANELS: { id: Panel; label: string }[] = [
  { id: 'gender', label: 'Gender' },
  { id: 'skin', label: 'Skin' },
  { id: 'hair', label: 'Hair' },
  { id: 'eyes', label: 'Eyes' },
]

function Swatch({ color, selected, label, onPick }: { color: string; selected: boolean; label: string; onPick: () => void }) {
  return (
    <button
      type="button"
      className={`ap-swatch ${selected ? 'selected' : ''}`}
      style={{ background: color }}
      aria-label={label}
      title={label}
      onClick={onPick}
    />
  )
}

export function AppearancePage() {
  const look = useGame((s) => s.appearance)
  const setAppearance = useGame((s) => s.setAppearance)
  const name = useGame((s) => s.playerName)
  const setName = useGame((s) => s.setName)
  const level = useGame((s) => s.level)
  const setPhase = useGame((s) => s.setPhase)
  const [yaw, setYaw] = useState(0)
  const [panel, setPanel] = useState<Panel>('gender')

  const pick = (patch: Partial<Look>) => {
    sfx.ui()
    setAppearance(patch)
  }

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
      if (e.code === 'Escape') setPhase('menu')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setPhase])

  const skin = skinTone(look.skin)
  const hair = hairStyle(look.hair)
  const iris = eyeColor(look.eyes)

  return (
    <div className="app looking-glass">
      <StudioCanvas>
        <color attach="background" args={['#141c28']} />
        <fog attach="fog" args={['#141c28', 10, 22]} />
        <StudioCamera />
        <StudioLights />
        <StudioFloor />
        <PlayerFigure yaw={yaw} />
      </StudioCanvas>

      <header className="lg-top">
        <div className="lg-identity">
          <div className="lg-level">
            <span>Year</span>
            <b>{String(level).padStart(2, '0')}</b>
          </div>
          <div>
            <input
              className="ap-name"
              value={name}
              maxLength={18}
              aria-label="Student name"
              onChange={(e) => setName(e.target.value)}
            />
            <p className="lg-gold">Appearance</p>
          </div>
        </div>
      </header>

      <p className="lg-hint">A/D turn. Esc returns to the menu. Gender is witch or wizard only.</p>

      <div className="lg-slots left">
        {PANELS.map((p) => (
          <button
            key={p.id}
            className={`lg-slot ${panel === p.id ? 'filled' : 'empty'}`}
            onClick={() => {
              sfx.ui()
              setPanel(p.id)
            }}
          >
            <div className="lg-slot-face">
              {p.id === 'skin' && <i className="ap-preview" style={{ background: skin.swatch }} />}
              {p.id === 'hair' && <img src={hairIcon(look.hair)} alt="" draggable={false} />}
              {p.id === 'eyes' && <i className="ap-preview" style={{ background: iris.color }} />}
              {p.id === 'gender' && <span className="ap-glyph">{look.gender === 'female' ? '♀' : '♂'}</span>}
            </div>
            <div className="lg-slot-label">{p.label}</div>
            <div className="lg-slot-name">
              {p.id === 'gender' ? (look.gender === 'female' ? 'Witch' : 'Wizard') : null}
              {p.id === 'skin' ? skin.name : null}
              {p.id === 'hair' ? hair.name : null}
              {p.id === 'eyes' ? iris.name : null}
            </div>
          </button>
        ))}
      </div>

      <aside className="lg-rail">
        <h3>{PANELS.find((p) => p.id === panel)?.label}</h3>
        {panel === 'gender' &&
          GENDERS.map((g) => (
            <button
              key={g.id}
              className={`lg-asset ${look.gender === g.id ? 'selected' : ''}`}
              onClick={() => pick({ gender: g.id })}
            >
              <div className="lg-asset-mark">{g.id === 'female' ? '♀' : '♂'}</div>
              <div>
                <strong>{g.name}</strong>
                <p>{g.id === 'female' ? 'Shorter, narrower through the shoulders.' : 'Taller, broader through the shoulders.'}</p>
              </div>
            </button>
          ))}
        {panel === 'skin' && (
          <div className="ap-swatches">
            {SKIN_TONES.map((s) => (
              <Swatch key={s.id} color={s.swatch} selected={look.skin === s.id} label={s.name} onPick={() => pick({ skin: s.id })} />
            ))}
          </div>
        )}
        {panel === 'hair' && (
          <>
            <h3>Style</h3>
            <div className="ap-hairs">
              {HAIR_STYLES.map((s) => (
                <button
                  key={s.id}
                  className={`ap-hair ${look.hair === s.id ? 'selected' : ''}`}
                  onClick={() => pick({ hair: s.id })}
                  aria-label={s.name}
                >
                  <img src={hairIcon(s.id)} alt="" draggable={false} />
                  <span>{s.name}</span>
                </button>
              ))}
            </div>
            <h3>Colour</h3>
            <div className="ap-swatches">
              {HAIR_COLORS.map((c) => (
                <Swatch key={c.id} color={c.color} selected={look.hairColor === c.id} label={c.name} onPick={() => pick({ hairColor: c.id })} />
              ))}
            </div>
          </>
        )}
        {panel === 'eyes' && (
          <div className="ap-swatches">
            {EYE_COLORS.map((c) => (
              <Swatch key={c.id} color={c.color} selected={look.eyes === c.id} label={c.name} onPick={() => pick({ eyes: c.id })} />
            ))}
          </div>
        )}
      </aside>

      <footer className="lg-foot">
        <button className="btn" onClick={() => setPhase('menu')}>
          Back
        </button>
      </footer>
    </div>
  )
}

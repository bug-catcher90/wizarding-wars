import { useEffect, useState } from 'react'
import {
  EYE_COLORS,
  GENDERS,
  HAIR_COLORS,
  HAIR_STYLES,
  SKIN_TONES,
  eyeColor,
  hairIcon,
  skinTone,
  type Appearance as Look,
  type Gender,
} from '../data/appearance'
import { sfx } from '../game/audio'
import { useGame } from '../state/store'
import { ProfileMark } from './ProfileMark'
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

function GenderGlyph({ gender }: { gender: Gender }) {
  return (
    <svg className="ap-silhouette" viewBox="0 0 48 48" aria-hidden="true">
      {gender === 'female' ? (
        <>
          <ellipse cx="24" cy="16" rx="8" ry="9" />
          <path d="M14 44c1.5-12 4-18 10-18s8.5 6 10 18" />
        </>
      ) : (
        <>
          <ellipse cx="24" cy="15" rx="8.5" ry="9" />
          <path d="M12 44c1-10 5-16 12-16s11 6 12 16" />
        </>
      )}
    </svg>
  )
}

export function AppearancePage() {
  const look = useGame((s) => s.appearance)
  const setAppearance = useGame((s) => s.setAppearance)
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
        <ProfileMark editable />
        <button className="btn" onClick={() => setPhase('menu')}>
          Back
        </button>
      </header>

      <div className="lg-slots left">
        {PANELS.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`lg-slot ${panel === p.id ? 'filled' : 'empty'}`}
            onClick={() => {
              sfx.ui()
              setPanel(p.id)
            }}
          >
            <div className="lg-slot-face">
              {p.id === 'skin' && <i className="ap-preview" style={{ background: skin.swatch }} />}
              {p.id === 'hair' && (
                <img
                  src={hairIcon(look.hair, look.gender)}
                  alt=""
                  draggable={false}
                  onError={(e) => {
                    e.currentTarget.src = `/ui/appearance/hair-${look.hair}.png`
                  }}
                />
              )}
              {p.id === 'eyes' && <i className="ap-preview" style={{ background: iris.color }} />}
              {p.id === 'gender' && <GenderGlyph gender={look.gender} />}
            </div>
            <div className="lg-slot-label">{p.label}</div>
          </button>
        ))}
      </div>

      <aside className="lg-rail">
        {panel === 'gender' && (
          <div className="lg-tiles">
            {GENDERS.map((g) => (
              <button
                key={g.id}
                type="button"
                className={`lg-tile ${look.gender === g.id ? 'selected' : ''}`}
                aria-label={g.name}
                onClick={() => pick({ gender: g.id })}
              >
                <GenderGlyph gender={g.id} />
              </button>
            ))}
          </div>
        )}
        {panel === 'skin' && (
          <div className="ap-swatches">
            {SKIN_TONES.map((s) => (
              <Swatch key={s.id} color={s.swatch} selected={look.skin === s.id} label={s.name} onPick={() => pick({ skin: s.id })} />
            ))}
          </div>
        )}
        {panel === 'hair' && (
          <>
            <div className="ap-hairs">
              {HAIR_STYLES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`ap-hair ${look.hair === s.id ? 'selected' : ''}`}
                  onClick={() => pick({ hair: s.id })}
                  aria-label={s.name}
                >
                  <img
                    src={hairIcon(s.id, look.gender)}
                    alt=""
                    draggable={false}
                    onError={(e) => {
                      e.currentTarget.src = `/ui/appearance/hair-${s.id}.png`
                    }}
                  />
                </button>
              ))}
            </div>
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
    </div>
  )
}

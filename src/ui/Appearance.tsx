import { useEffect, useState } from 'react'
import {
  EYE_COLORS,
  GENDERS,
  HAIR_COLORS,
  HAIR_STYLES,
  SKIN_TONES,
  WAND_HANDS,
  eyeColor,
  hairIcon,
  skinTone,
  type Appearance as Look,
  type Gender,
  type WandHand,
} from '../data/appearance'
import { BALANCE } from '../data/balance'
import { sfx } from '../game/audio'
import { useGame } from '../state/store'
import { EyeGlyph, GenderGlyph, HandGlyph, HudBack, HudBtn } from './HudChrome'
import { ProfileMark } from './ProfileMark'
import { PlayerFigure, StudioCamera, StudioCanvas, StudioFloor, StudioLights } from './StudioStage'

type Panel = 'gender' | 'skin' | 'hair' | 'eyes' | 'hand'

const PANELS: { id: Panel; label: string }[] = [
  { id: 'gender', label: 'Gender' },
  { id: 'skin', label: 'Skin' },
  { id: 'hair', label: 'Hair' },
  { id: 'eyes', label: 'Eyes' },
  { id: 'hand', label: 'Wand hand' },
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
  const cosmetics = useGame((s) => s.cosmetics)
  const setAppearance = useGame((s) => s.setAppearance)
  const setPhase = useGame((s) => s.setPhase)
  const hairColors = HAIR_COLORS.filter((c) => c.id !== BALANCE.cosmeticId || cosmetics.includes(BALANCE.cosmeticId))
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
        <StudioCamera />
        <StudioLights />
        <StudioFloor />
        <PlayerFigure yaw={yaw} />
      </StudioCanvas>

      <header className="lg-top">
        <ProfileMark editable />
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
            <div className="lg-slot-label">{p.label}</div>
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
              {p.id === 'eyes' && <EyeGlyph color={iris.color} />}
              {p.id === 'gender' && <GenderGlyph gender={look.gender} />}
              {p.id === 'hand' && <HandGlyph side={look.hand} />}
            </div>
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
                onClick={() => pick({ gender: g.id as Gender })}
              >
                <GenderGlyph gender={g.id} />
                <span className="lg-tile-stats">{g.name}</span>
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
              {hairColors.map((c) => (
                <Swatch key={c.id} color={c.color} selected={look.hairColor === c.id} label={c.name} onPick={() => pick({ hairColor: c.id })} />
              ))}
            </div>
          </>
        )}
        {panel === 'eyes' && (
          <div className="lg-tiles">
            {EYE_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`lg-tile ${look.eyes === c.id ? 'selected' : ''}`}
                aria-label={c.name}
                onClick={() => pick({ eyes: c.id })}
              >
                <EyeGlyph color={c.color} />
                <span className="lg-tile-stats">{c.name}</span>
              </button>
            ))}
          </div>
        )}
        {panel === 'hand' && (
          <div className="lg-tiles">
            {WAND_HANDS.map((h) => (
              <button
                key={h.id}
                type="button"
                className={`lg-tile ${look.hand === h.id ? 'selected' : ''}`}
                aria-label={h.name}
                onClick={() => pick({ hand: h.id as WandHand })}
              >
                <HandGlyph side={h.id} />
                <span className="lg-tile-stats">{h.name}</span>
              </button>
            ))}
          </div>
        )}
      </aside>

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
  )
}

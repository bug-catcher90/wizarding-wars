import { useEffect, useState } from 'react'
import {
  DEFAULT_APPEARANCE,
  EYE_COLORS,
  GENDERS,
  HAIR_COLORS,
  HAIR_STYLES,
  SKIN_TONES,
  WAND_HANDS,
  eyeColor,
  hairIcon,
  hairStyle,
  skinTone,
  type Appearance as Look,
  type Gender,
  type WandHand,
} from '../data/appearance'
import { BALANCE } from '../data/balance'
import { sfx } from '../game/audio'
import { useGame } from '../state/store'
import { MatchQueueChip } from './Lobby'
import { EyeGlyph, GenderGlyph, HandGlyph, PromptBtn } from './HudChrome'
import { ProfileMark } from './ProfileMark'
import { PlayerFigure, StudioCamera, StudioCanvas, StudioFloor, StudioLights } from './StudioStage'

type Panel = 'gender' | 'skin' | 'hair' | 'eyes' | 'hand'

const LEFT: Panel[] = ['gender', 'skin', 'hair']
const RIGHT: Panel[] = ['eyes', 'hand']

const LABEL: Record<Panel, string> = {
  gender: 'Gender',
  skin: 'Skin',
  hair: 'Hair',
  eyes: 'Eyes',
  hand: 'Wand hand',
}

function Swatch({ color, selected, label, onPick, onHover }: { color: string; selected: boolean; label: string; onPick: () => void; onHover: (name: string | null) => void }) {
  return (
    <button
      type="button"
      className={`ap-swatch ${selected ? 'selected' : ''}`}
      style={{ background: color }}
      aria-label={label}
      onMouseEnter={() => onHover(label)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(label)}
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
  const [panel, setPanel] = useState<Panel | null>(null)
  const [hover, setHover] = useState<string | null>(null)

  const pick = (patch: Partial<Look>) => {
    sfx.ui()
    setAppearance(patch)
  }
  const leave = () => setPhase(useGame.getState().hub === 'lobby' ? 'lobby' : 'menu')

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
      if (e.code === 'Escape') {
        if (panel) setPanel(null)
        else leave()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setPhase, panel])

  const skin = skinTone(look.skin)
  const iris = eyeColor(look.eyes)
  const style = hairStyle(look.hair)
  const choice: Record<Panel, string> = {
    gender: GENDERS.find((g) => g.id === look.gender)?.name ?? '',
    skin: skin.name,
    hair: style.name,
    eyes: iris.name,
    hand: WAND_HANDS.find((h) => h.id === look.hand)?.name ?? '',
  }

  const card = (id: Panel) => (
    <button
      key={id}
      type="button"
      className="lg-slot filled"
      onClick={() => {
        sfx.ui()
        setHover(null)
        setPanel(id)
      }}
      aria-label={LABEL[id]}
    >
      <div className="lg-slot-label">{LABEL[id]}</div>
      <div className="lg-slot-face">
        {id === 'skin' && <i className="ap-preview" style={{ background: skin.swatch }} />}
        {id === 'hair' && (
          <img
            src={hairIcon(look.hair, look.gender)}
            alt=""
            draggable={false}
            onError={(e) => {
              e.currentTarget.src = `/ui/appearance/hair-${look.hair}.png`
            }}
          />
        )}
        {id === 'eyes' && <EyeGlyph color={iris.color} />}
        {id === 'gender' && <GenderGlyph gender={look.gender} />}
        {id === 'hand' && <HandGlyph side={look.hand} />}
      </div>
      <span className="lg-slot-name">{choice[id]}</span>
    </button>
  )

  return (
    <div className={`app looking-glass ${panel ? 'inspecting' : ''}`}>
      <MatchQueueChip />
      <StudioCanvas slid={panel != null}>
        <StudioCamera />
        <StudioLights />
        <StudioFloor />
        <PlayerFigure yaw={yaw} />
      </StudioCanvas>

      <header className="lg-top">
        <ProfileMark editable />
      </header>

      <div className={`lg-slots left ${panel ? 'gone' : ''}`}>{LEFT.map(card)}</div>
      <div className={`lg-slots right ${panel ? 'gone' : ''}`}>{RIGHT.map(card)}</div>

      {panel && (
        <aside className="lg-rail">
          <h3>{LABEL[panel]}</h3>
          {panel === 'gender' && (
            <div className="lg-tiles">
              {GENDERS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className={`lg-tile ${look.gender === g.id ? 'selected' : ''}`}
                  aria-label={g.name}
                  onMouseEnter={() => setHover(g.name)}
                  onMouseLeave={() => setHover(null)}
                  onClick={() => pick({ gender: g.id as Gender })}
                >
                  <GenderGlyph gender={g.id} />
                </button>
              ))}
            </div>
          )}
          {panel === 'skin' && (
            <div className="ap-swatches">
              {SKIN_TONES.map((s) => (
                <Swatch key={s.id} color={s.swatch} selected={look.skin === s.id} label={s.name} onPick={() => pick({ skin: s.id })} onHover={setHover} />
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
                    onMouseEnter={() => setHover(s.name)}
                    onMouseLeave={() => setHover(null)}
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
                  <Swatch key={c.id} color={c.color} selected={look.hairColor === c.id} label={c.name} onPick={() => pick({ hairColor: c.id })} onHover={setHover} />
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
                  onMouseEnter={() => setHover(c.name)}
                  onMouseLeave={() => setHover(null)}
                  onClick={() => pick({ eyes: c.id })}
                >
                  <EyeGlyph color={c.color} />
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
                  onMouseEnter={() => setHover(h.name)}
                  onMouseLeave={() => setHover(null)}
                  onClick={() => pick({ hand: h.id as WandHand })}
                >
                  <HandGlyph side={h.id} />
                </button>
              ))}
            </div>
          )}
        </aside>
      )}

      {panel && hover && (
        <aside className="lg-readout gear-hover">
          <div className="tag">{LABEL[panel]}</div>
          <h2>{hover}</h2>
        </aside>
      )}

      <div className="hud-back-row">
        <PromptBtn
          glyph="reset"
          onClick={() => {
            sfx.ui()
            setAppearance(DEFAULT_APPEARANCE)
            setPanel(null)
          }}
        >
          Reset appearance
        </PromptBtn>
        <PromptBtn
          onClick={() => {
            sfx.ui()
            if (panel) setPanel(null)
            else leave()
          }}
        >
          Back
        </PromptBtn>
      </div>
    </div>
  )
}

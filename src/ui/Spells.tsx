import { useEffect, useState } from 'react'
import { GEAR_BY_ID } from '../data/gearCatalog'
import { CATALOG_BY_ID, CATALOG_SPELLS, type CatalogSpell, type SpellLoadout, type SpellRole, type SpellSet } from '../data/spellKit'
import { sfx } from '../game/audio'
import { useGame } from '../state/store'
import { PromptBtn, WandGlyph } from './HudChrome'
import { MatchQueueChip } from './Lobby'
import { SpellMark } from './SpellMark'
import { PlayerFigure, StudioCamera, StudioCanvas, StudioFloor, StudioLights } from './StudioStage'

const ROLE_LABEL: Record<SpellRole, string> = { attack: 'Attack', control: 'Control', movement: 'Movement' }

function copySlots(spells: SpellLoadout): SpellSet {
  return [...spells.slots]
}

export function SpellsPage() {
  const spells = useGame((s) => s.spells)
  const loadoutNotice = useGame((s) => s.loadoutNotice)
  const equippedWand = useGame((s) => s.equipped.wand)
  const owned = useGame((s) => s.owned)
  const setSpellLoadout = useGame((s) => s.setSpellLoadout)
  const setPhase = useGame((s) => s.setPhase)
  const [picked, setPicked] = useState(0)
  const [hover, setHover] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const leave = () => setPhase(useGame.getState().hub === 'lobby' ? 'lobby' : 'menu')

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') leave()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setPhase])

  const assign = (spell: CatalogSpell) => {
    const next = copySlots(spells)
    next[picked] = next[picked] === spell.id ? null : spell.id
    const reason = setSpellLoadout({ slots: next })
    setNotice(reason ?? '')
    if (reason) sfx.ui()
    else sfx.confirm()
  }

  const hovered = hover ? CATALOG_BY_ID[hover] : undefined
  const ownedWands = owned.map((id) => GEAR_BY_ID[id]).filter((item) => item?.slot === 'wand')
  const primary = (equippedWand && GEAR_BY_ID[equippedWand]) || ownedWands[0]
  const secondary = ownedWands.find((item) => item.id !== primary?.id)
  const armed = spells.slots.some((id) => id && CATALOG_BY_ID[id]?.role === 'attack')

  return (
    <div className="app looking-glass spells-page">
      <MatchQueueChip />
      <StudioCanvas>
        <StudioCamera pos={[0.2, 1.15, 6.4]} />
        <StudioLights />
        <StudioFloor />
        <PlayerFigure yaw={0.2} />
      </StudioCanvas>
      <div className="spell-layout">
        <section className="spell-loadout">
          <h2>Loadout</h2>
          <p className="muted">Four slots. Any spell can sit in any of them. Both wands use this set, and each wand keeps its own firing pattern.</p>
          {(loadoutNotice || !armed) && (
            <p className="set-warn">{loadoutNotice || 'This loadout has no damage spell. You can still take it.'}</p>
          )}
          <div className="spell-sets">
            <div className="spell-set-row">
              <span className="spell-wand-name">
                <WandGlyph />
                {primary?.name ?? 'First wand'}
                {secondary ? ` · ${secondary.name}` : ''}
              </span>
              <div className="spell-diamonds">
                {spells.slots.map((id, slotIndex) => {
                  const spell = id ? CATALOG_BY_ID[id] : undefined
                  return (
                    <button
                      key={slotIndex}
                      type="button"
                      className={`spell-slot ${picked === slotIndex ? 'on' : ''}`}
                      onClick={() => {
                        sfx.ui()
                        setPicked(slotIndex)
                        setNotice('')
                      }}
                      aria-label={`Spell ${slotIndex + 1}${spell ? `, ${spell.name}` : ''}`}
                    >
                      <span className="spell-gem">
                        <span className={`spell-diamond ${spell ? `role-${spell.role}` : ''}`}>
                          {spell && <SpellMark spell={spell} />}
                        </span>
                      </span>
                      <b>{spell?.name ?? ''}</b>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        </section>
        <section className="spell-book">
          {(['attack', 'control', 'movement'] as const).map((role) => (
            <div key={role}>
              <h3>{ROLE_LABEL[role]}</h3>
              <div className="spell-grid">
                {CATALOG_SPELLS.filter((s) => s.role === role).map((spell) => {
                  const used = spells.slots.includes(spell.id)
                  return (
                    <button
                      key={spell.id}
                      type="button"
                      className={`spell-icon role-${role} ${used ? 'used' : ''}`}
                      aria-label={spell.name}
                      onMouseEnter={() => setHover(spell.id)}
                      onMouseLeave={() => setHover((id) => (id === spell.id ? null : id))}
                      onFocus={() => setHover(spell.id)}
                      onClick={() => assign(spell)}
                    >
                      <SpellMark spell={spell} />
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </section>
      </div>
      {hovered && (
        <aside className="lg-readout gear-hover">
          <div className="tag">{ROLE_LABEL[hovered.role]}</div>
          <h2>{hovered.name}</h2>
          <p>{hovered.description}</p>
          {notice && <p>{notice}</p>}
        </aside>
      )}
      {!hovered && notice && (
        <aside className="lg-readout gear-hover">
          <h2>Spell</h2>
          <p>{notice}</p>
        </aside>
      )}
      <div className="hud-back-row">
        <PromptBtn
          onClick={() => {
            sfx.ui()
            leave()
          }}
        >
          Back
        </PromptBtn>
      </div>
    </div>
  )
}

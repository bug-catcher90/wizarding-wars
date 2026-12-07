import { useEffect, useState } from 'react'
import { CATALOG_BY_ID, CATALOG_SPELLS, type CatalogSpell, type SpellRole } from '../data/spellKit'
import { sfx } from '../game/audio'
import { useGame } from '../state/store'
import type { SpellLoadout } from '../rules/progression'
import { PromptBtn } from './HudChrome'
import { PlayerFigure, StudioCamera, StudioCanvas, StudioFloor, StudioLights } from './StudioStage'

type SlotKey = 'a0' | 'a1' | 'c' | 'm'

const SLOTS: { key: SlotKey; n: string; role: SpellRole; name: string }[] = [
  { key: 'a0', n: '1', role: 'attack', name: 'Attack' },
  { key: 'a1', n: '2', role: 'attack', name: 'Attack' },
  { key: 'c', n: '3', role: 'control', name: 'Control' },
  { key: 'm', n: '4', role: 'movement', name: 'Movement' },
]

const ROLE_LABEL: Record<SpellRole, string> = { attack: 'Attack', control: 'Control', movement: 'Movement' }

function SpellMark({ spell }: { spell: CatalogSpell }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  return (
    <svg className="spell-mark" viewBox="0 0 48 48" aria-hidden="true">
      {spell.id === 'ember-lance' && <path {...common} d="M24 6l4 12h12L30 26l4 14-10-8-10 8 4-14L8 18h12z" />}
      {spell.id === 'frost-shard' && <path {...common} d="M24 4v40M10 14l28 20M38 14L10 34M14 8l10 8 10-8M14 40l10-8 10 8" />}
      {spell.id === 'thunder-orb' && (
        <>
          <circle {...common} cx="24" cy="24" r="10" />
          <path {...common} d="M26 8l-6 14h8l-6 16" />
        </>
      )}
      {spell.id === 'skybind' && <path {...common} d="M24 40V16M16 22l8-10 8 10M14 40h20" />}
      {spell.id === 'downfall' && <path {...common} d="M24 6v18M16 16l8 8 8-8M10 34h28M16 40h16" />}
      {spell.id === 'repulse' && <path {...common} d="M8 24h14M28 12l10 12-10 12M22 16c6 2 6 14 0 16" />}
      {spell.id === 'rift-step' && <path {...common} d="M8 32l12-16h8M28 16l12 16M18 28h8" />}
      {spell.id === 'gale-leap' && <path {...common} d="M10 34c8-2 10-10 14-16 4 4 8 6 14 6M18 18c2 6 2 12 0 18" />}
    </svg>
  )
}

export function SpellsPage() {
  const spells = useGame((s) => s.spells)
  const setSpellLoadout = useGame((s) => s.setSpellLoadout)
  const setPhase = useGame((s) => s.setPhase)
  const [slot, setSlot] = useState<SlotKey>('a0')
  const [hover, setHover] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const chosen = SLOTS.find((s) => s.key === slot)!
  const filled = (key: SlotKey) =>
    key === 'a0' ? spells.attacks[0] : key === 'a1' ? spells.attacks[1] : key === 'c' ? spells.control : spells.movement

  const leave = () => setPhase(useGame.getState().hub === 'lobby' ? 'lobby' : 'menu')

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') leave()
      if (e.code === 'Digit1') setSlot('a0')
      if (e.code === 'Digit2') setSlot('a1')
      if (e.code === 'Digit3') setSlot('c')
      if (e.code === 'Digit4') setSlot('m')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setPhase])

  const assign = (spell: CatalogSpell) => {
    if (spell.role !== chosen.role) {
      sfx.ui()
      setNotice(`${spell.name} fits a ${ROLE_LABEL[spell.role].toLowerCase()} slot.`)
      return
    }
    const next: SpellLoadout = {
      attacks: [spells.attacks[0], spells.attacks[1]],
      control: spells.control,
      movement: spells.movement,
    }
    const otherAttack = slot === 'a0' ? 1 : 0
    if (spell.role === 'attack' && next.attacks[otherAttack] === spell.id) {
      next.attacks[otherAttack] = next.attacks[slot === 'a0' ? 0 : 1]
    }
    if (slot === 'a0') next.attacks[0] = spell.id
    if (slot === 'a1') next.attacks[1] = spell.id
    if (slot === 'c') next.control = spell.id
    if (slot === 'm') next.movement = spell.id
    const reason = setSpellLoadout(next)
    setNotice(reason ?? '')
    if (reason) sfx.ui()
    else sfx.confirm()
  }

  const hovered = hover ? CATALOG_BY_ID[hover] : undefined

  return (
    <div className="app looking-glass spells-page">
      <StudioCanvas>
        <StudioCamera pos={[0.2, 1.15, 6.4]} />
        <StudioLights />
        <StudioFloor />
        <PlayerFigure yaw={0.2} />
      </StudioCanvas>
      <div className="spell-layout">
        <section className="spell-loadout">
          <h2>Loadout</h2>
          <div className="spell-diamonds">
            {SLOTS.map((entry) => {
              const spell = CATALOG_BY_ID[filled(entry.key)]
              return (
                <button
                  key={entry.key}
                  type="button"
                  className={`spell-slot ${slot === entry.key ? 'on' : ''}`}
                  onClick={() => {
                    sfx.ui()
                    setSlot(entry.key)
                    setNotice('')
                  }}
                  aria-label={`${entry.name} slot ${entry.n}${spell ? `, ${spell.name}` : ''}`}
                >
                  <i>{entry.n}</i>
                  <span className={`spell-diamond role-${entry.role}`}>
                    {spell && <SpellMark spell={spell} />}
                  </span>
                  <b>{spell?.name ?? entry.name}</b>
                </button>
              )
            })}
          </div>
          <p>Slot {chosen.n} takes {chosen.name.toLowerCase()} spells.</p>
        </section>
        <section className="spell-book">
          {(['attack', 'control', 'movement'] as const).map((role) => (
            <div key={role}>
              <h3>{ROLE_LABEL[role]}</h3>
              <div className="spell-grid">
                {CATALOG_SPELLS.filter((s) => s.role === role).map((spell) => {
                  const used = spells.attacks.includes(spell.id) || spells.control === spell.id || spells.movement === spell.id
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

import { useEffect, useMemo, useState } from 'react'
import { effectSentence, GEAR_BY_ID, SLOT_LABEL as GEAR_LABEL, gearForSlot, type GearItem, type GearSlotId } from '../data/gearCatalog'
import { BRANCHES, TALENT_BY_ID } from '../data/branches'
import {
  ASSET_BY_ID,
  GEAR_SLOTS,
  SLOT_LABEL,
  fullLoadout,
  wornSlots,
  type GearSlot,
  type WardrobeLoadout,
} from '../data/wardrobe'
import { CharacterStudioFigure, type StudioPose } from '../game/scene/CharacterStudio'
import type { BodyClip, SpellClip, Stance } from '../game/scene/characterPlayer'
import { sfx } from '../game/audio'
import { accountOf, playerStats, useGame } from '../state/store'
import { compareEquip, equippedItems, formatStat } from '../rules/progression'
import { PromptBtn, StatPills, WandGlyph } from './HudChrome'
import { ProfileMark } from './ProfileMark'
import { MatchQueueChip } from './Lobby'
import { StudioCamera, StudioCanvas, StudioFloor, StudioLights } from './StudioStage'

const LEFT_SLOTS: GearSlot[] = ['handwear', 'facewear', 'headwear']
const RIGHT_SLOTS: GearSlot[] = ['robes', 'outfit', 'shoes']

const BODY_BUTTONS: { id: BodyClip | 'jump'; label: string }[] = [
  { id: 'idle', label: 'Stand' },
  { id: 'walk', label: 'Walk' },
  { id: 'run', label: 'Run' },
  { id: 'jump_takeoff', label: 'Takeoff' },
  { id: 'jump_air', label: 'Air' },
  { id: 'jump_land', label: 'Land' },
  { id: 'jump', label: 'Jump' },
  { id: 'crouch_enter', label: 'Crouch In' },
  { id: 'crouch_idle', label: 'Crouch' },
  { id: 'crouch_walk', label: 'Crouch Walk' },
  { id: 'crouch_exit', label: 'Crouch Out' },
  { id: 'roll', label: 'Roll' },
  { id: 'roll_recover', label: 'Recover' },
]

const SPELL_BUTTONS: { id: SpellClip; label: string }[] = [
  { id: 'spell1', label: 'Spell 1' },
  { id: 'spell2', label: 'Spell 2' },
  { id: 'spell3', label: 'Spell 3' },
  { id: 'levioso', label: 'Levioso' },
  { id: 'descendo', label: 'Descendo' },
]

const STANCE_BUTTONS: { id: Stance; label: string }[] = [
  { id: 'stand', label: 'Standing' },
  { id: 'walk', label: 'Walking' },
  { id: 'crouch', label: 'Crouching' },
]

const LAYER_ONE: GearSlot[] = ['headwear', 'facewear', 'handwear', 'outfit', 'shoes']

function SlotCard({ slot, onOpen }: { slot: GearSlot; onOpen: () => void }) {
  const gearId = useGame((s) => s.equipped[slot])
  const item = gearId ? GEAR_BY_ID[gearId] : null
  const asset = item?.visual ? ASSET_BY_ID[item.visual] : null
  return (
    <button className={`lg-slot ${item ? 'filled' : 'empty'}`} onClick={onOpen} aria-label={SLOT_LABEL[slot]}>
      <div className="lg-slot-label">{SLOT_LABEL[slot]}</div>
      <div className="lg-slot-face">{asset?.icon && <img src={asset.icon} alt="" draggable={false} />}</div>
      <span className="lg-slot-name">{item?.name ?? 'Empty'}</span>
    </button>
  )
}

function GearReadout({ item, equipped, locked, notice }: { item: GearItem; equipped: boolean; locked: boolean; notice: string }) {
  const rows = (['health', 'defense', 'offense', 'speed'] as const).filter((key) => item.stats[key] !== 0)
  const cmp = compareEquip(equippedItems(accountOf(useGame.getState())), item.slot, item)
  const label = { health: 'Health', defense: 'Defence', offense: 'Offence', speed: 'Speed' }
  return (
    <aside className="lg-readout gear-hover">
      <div className="tag">{equipped ? 'Equipped' : locked ? 'Level locked' : 'Owned'}</div>
      <h2>{item.name}</h2>
      <ul>
        {rows.map((key) => (
          <li key={key}>
            <span>{label[key]}</span>
            <b className={item.stats[key] < 0 ? 'stat-neg' : 'stat-pos'}>
              {item.stats[key] > 0 ? '+' : ''}
              {formatStat(key, item.stats[key])}
            </b>
          </li>
        ))}
        <li>
          <span>Effect</span>
          <b>{effectSentence(item.effect, item.magnitude)}</b>
        </li>
        {locked && (
          <li>
            <span>Requires</span>
            <b>Level {item.level}</b>
          </li>
        )}
        {cmp.notes.map((n) => (
          <li key={n.key}>
            <span>Cap</span>
            <b>
              {label[n.key]} stays at {formatStat(n.key, cmp.after[n.key])}. {formatStat(n.key, n.discarded)} is not applied.
            </b>
          </li>
        ))}
      </ul>
      {notice && <p>{notice}</p>}
    </aside>
  )
}

export function LookingGlass() {
  const setPhase = useGame((s) => s.setPhase)
  const look = useGame((s) => s.appearance)
  const loadout = useGame((s) => s.wardrobe)
  const equipped = useGame((s) => s.equipped)
  const carried = useGame((s) => s.spells.wands)
  const setCarriedWand = useGame((s) => s.setCarriedWand)
  const owned = useGame((s) => s.owned)
  const level = useGame((s) => s.level)
  const picks = useGame((s) => s.talentPicks)
  const setWardrobe = useGame((s) => s.setWardrobe)
  const resetWardrobe = useGame((s) => s.resetWardrobe)
  const equipGear = useGame((s) => s.equipGear)
  const [yaw, setYaw] = useState(0)
  const [openSlot, setOpenSlot] = useState<GearSlotId | null>(null)
  const [wandHand, setWandHand] = useState<0 | 1>(0)
  const [hoverId, setHoverId] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [stance, setStance] = useState<Stance>('stand')
  const [body, setBody] = useState<StudioPose['body']>('idle')
  const [spell, setSpell] = useState<SpellClip | null>(null)

  const toggleSlots = (slots: GearSlot[]) => {
    const now = useGame.getState().wardrobe
    const all = fullLoadout()
    const on = slots.every((slot) => now[slot] != null)
    const next: WardrobeLoadout = { ...now }
    for (const slot of slots) next[slot] = on ? null : all[slot]
    setWardrobe(next)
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
      if (e.code === 'KeyW' || e.code === 'ArrowUp') {
        e.preventDefault()
        setSpell(null)
        setStance(e.shiftKey ? 'stand' : 'walk')
        setBody(e.shiftKey ? 'run' : 'walk')
      }
      if (e.code === 'KeyS' || e.code === 'ArrowDown') {
        e.preventDefault()
        setSpell(null)
        setStance('stand')
        setBody('idle')
      }
      if (e.code === 'KeyR') {
        e.preventDefault()
        setSpell(null)
        setBody('run')
        setStance('stand')
      }
      if (e.code === 'KeyC') {
        e.preventDefault()
        setSpell(null)
        setStance('crouch')
        setBody(e.shiftKey ? 'crouch_walk' : 'crouch_idle')
      }
      if (e.code === 'KeyX') {
        e.preventDefault()
        setSpell(null)
        setStance('crouch')
        setBody('crouch_walk')
      }
      if (e.code === 'Space') {
        e.preventDefault()
        setSpell(null)
        setBody('jump')
      }
      if (e.code === 'KeyQ') {
        e.preventDefault()
        setSpell(null)
        setBody('roll')
      }
      if (e.code === 'KeyO') {
        e.preventDefault()
        toggleSlots(LAYER_ONE)
      }
      if (e.code === 'KeyL') {
        e.preventDefault()
        toggleSlots(['robes'])
      }
      if (e.code === 'Digit1') {
        e.preventDefault()
        if (e.shiftKey) setStance('crouch')
        setSpell('spell1')
      }
      if (e.code === 'Digit2') {
        e.preventDefault()
        if (e.shiftKey) setStance('crouch')
        setSpell('spell2')
      }
      if (e.code === 'Digit3') {
        e.preventDefault()
        if (e.shiftKey) setStance('crouch')
        setSpell('spell3')
      }
      if (e.code === 'Digit4') {
        e.preventDefault()
        if (e.shiftKey) setStance('crouch')
        setSpell('levioso')
      }
      if (e.code === 'Digit5') {
        e.preventDefault()
        if (e.shiftKey) setStance('crouch')
        setSpell('descendo')
      }
      if (e.code === 'Escape') {
        if (openSlot) {
          setOpenSlot(null)
          setHoverId(null)
        } else setPhase(useGame.getState().hub === 'lobby' ? 'lobby' : 'menu')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setPhase, openSlot])

  useEffect(() => {
    // Test hook: wear exactly these slots.
    const w = window as Window & { __WW_WEAR__?: (slots: GearSlot[]) => void }
    w.__WW_WEAR__ = (slots) => {
      const all = fullLoadout()
      const next: WardrobeLoadout = { ...useGame.getState().wardrobe }
      for (const slot of GEAR_SLOTS) next[slot] = slots.includes(slot) ? all[slot] : null
      setWardrobe(next)
    }
    return () => {
      delete w.__WW_WEAR__
    }
  }, [setWardrobe])

  const stats = useMemo(() => playerStats(), [equipped, level])
  const worn = useMemo(() => wornSlots(loadout), [loadout])
  const pose: StudioPose = { body, spell, stance, worn }
  const slotCards = (slots: readonly GearSlot[]) =>
    slots.map((slot) => (
      <SlotCard
        key={slot}
        slot={slot}
        onOpen={() => {
          sfx.ui()
          setNotice('')
          setHoverId(null)
          setOpenSlot(slot)
        }}
      />
    ))
  const robe = equipped.robes ? GEAR_BY_ID[equipped.robes] : undefined
  const hoveredItem = openSlot && hoverId ? GEAR_BY_ID[hoverId] : undefined
  const hover = hoveredItem && hoveredItem.slot === openSlot ? hoveredItem : undefined

  return (
    <div className={`app looking-glass ${openSlot ? 'inspecting' : ''}`}>
      <MatchQueueChip />
      <StudioCanvas slid={openSlot != null}>
        <StudioCamera />
        <StudioLights />
        <StudioFloor />
        <CharacterStudioFigure pose={pose} yaw={yaw} look={look} onSpellEnd={() => setSpell(null)} />
      </StudioCanvas>

      <header className="lg-top">
        <ProfileMark />
        <StatPills
          health={Math.round(stats.health)}
          defence={Math.round(stats.defense * 10) / 10}
          offence={Math.round(stats.offense * 10) / 10}
          speed={Math.round(stats.speed * 10) / 10}
        />
      </header>

      <div className={`lg-wand ${openSlot ? 'gone' : ''}`}>
        {([0, 1] as const).map((hand) => {
          const id = carried[hand]?.gearId
          return (
            <button
              key={hand}
              className={`lg-slot ${id ? 'filled' : 'empty'}`}
              onClick={() => {
                sfx.ui()
                setNotice('')
                setHoverId(null)
                setWandHand(hand)
                setOpenSlot('wand')
              }}
            >
              <div className="lg-slot-label">{hand === 0 ? 'First wand' : 'Second wand'}</div>
              <div className="lg-slot-face">
                <WandGlyph />
              </div>
              <span className="lg-slot-name">{id ? GEAR_BY_ID[id]?.name : 'Empty'}</span>
            </button>
          )
        })}
      </div>
      <div className={`lg-slots left ${openSlot ? 'gone' : ''}`}>{slotCards(LEFT_SLOTS)}</div>
      <div className={`lg-slots right ${openSlot ? 'gone' : ''}`}>{slotCards(RIGHT_SLOTS)}</div>

      {openSlot && (
        <aside className="lg-rail catalog">
          <h3>{openSlot === 'wand' ? (wandHand === 0 ? 'First wand' : 'Second wand') : GEAR_LABEL[openSlot]}</h3>
          {notice && <p className="lg-note">{notice}</p>}
          <div className="lg-tiles gear-picks">
            <button
              type="button"
              className={`lg-tile gear-pick gear-none ${equipped[openSlot] == null ? 'selected' : ''}`}
              aria-label="None"
              onMouseEnter={() => setHoverId('none')}
              onMouseLeave={() => setHoverId((id) => (id === 'none' ? null : id))}
              onFocus={() => setHoverId('none')}
              onClick={() => {
                const reason = openSlot === 'wand' ? setCarriedWand(wandHand, null) : equipGear(openSlot, null)
                setNotice(reason ?? '')
                setHoverId('none')
                if (reason) sfx.ui()
                else sfx.confirm()
              }}
            >
              <span>None</span>
            </button>
            {gearForSlot(openSlot)
              .filter((item) => owned.includes(item.id))
              .map((item) => {
                const on = openSlot === 'wand' ? carried[wandHand]?.gearId === item.id : equipped[openSlot] === item.id
                const locked = level < item.level
                const icon = item.visual ? ASSET_BY_ID[item.visual]?.icon : null
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`lg-tile gear-pick ${on ? 'selected' : ''} ${locked ? 'locked' : ''}`}
                    aria-label={item.name}
                    onMouseEnter={() => setHoverId(item.id)}
                    onMouseLeave={() => setHoverId((id) => (id === item.id ? null : id))}
                    onFocus={() => setHoverId(item.id)}
                    onClick={() => {
                      const reason = openSlot === 'wand' ? setCarriedWand(wandHand, item.id) : equipGear(openSlot, item.id)
                      setNotice(reason ?? '')
                      setHoverId(item.id)
                      if (reason) sfx.ui()
                      else sfx.confirm()
                    }}
                  >
                    {icon ? <img src={icon} alt="" draggable={false} /> : <WandGlyph />}
                  </button>
                )
              })}
          </div>
        </aside>
      )}

      {openSlot && hoverId === 'none' && (
        <aside className="lg-readout gear-hover">
          <div className="tag">Empty</div>
          <h2>None</h2>
          <p>Leave this slot empty.</p>
        </aside>
      )}

      {hover && openSlot && (
        <GearReadout item={hover} equipped={openSlot === 'wand' ? carried[wandHand]?.gearId === hover.id : equipped[openSlot] === hover.id} locked={level < hover.level} notice={notice} />
      )}

      <p className={`lg-summary ${openSlot ? 'gone' : ''}`}>
        {BRANCHES.map((b) => {
          const picked = TALENT_BY_ID[picks[b.id] ?? '']?.name
          return picked ? `${b.name}: ${picked}` : `${b.name}: open`
        }).join('  ·  ')}
        {'  ·  '}
        {robe?.active === 'veilweave' ? `Veilweave ${robe.magnitude}s on V` : 'No active ability'}
      </p>

      <div className="lg-dock">
        <div className="lg-dock-row">
          <span className="lg-dock-tag">Stance</span>
          {STANCE_BUTTONS.map((b) => (
            <button
              key={b.id}
              className={`btn ghost ${stance === b.id ? 'on' : ''}`}
              onClick={() => {
                sfx.ui()
                setStance(b.id)
                if (b.id === 'stand' && (body === 'walk' || body.startsWith('crouch'))) setBody('idle')
                if (b.id === 'walk') setBody('walk')
                if (b.id === 'crouch' && !String(body).startsWith('crouch')) setBody('crouch_idle')
              }}
            >
              {b.label}
            </button>
          ))}
          <i className="lg-dock-sep" />
          <span className="lg-dock-tag">Cast</span>
          {SPELL_BUTTONS.map((b) => (
            <button
              key={b.id}
              className={`btn ghost ${spell === b.id ? 'on' : ''}`}
              onClick={() => {
                sfx.confirm()
                setSpell(b.id)
              }}
            >
              {b.label}
            </button>
          ))}
        </div>
        <div className="lg-dock-row">
          <span className="lg-dock-tag">Body</span>
          {BODY_BUTTONS.map((b) => (
            <button
              key={b.id}
              className={`btn ghost ${body === b.id && !spell ? 'on' : ''}`}
              onClick={() => {
                sfx.ui()
                setSpell(null)
                setBody(b.id)
                if (b.id.startsWith('crouch')) setStance('crouch')
                else if (b.id === 'walk' || b.id === 'run') setStance(b.id === 'walk' ? 'walk' : 'stand')
                else setStance('stand')
              }}
            >
              {b.label}
            </button>
          ))}
        </div>
      </div>

      <div className="hud-back-row">
        <PromptBtn
          glyph="reset"
          onClick={() => {
            sfx.ui()
            resetWardrobe(false)
            setOpenSlot(null)
            setHoverId(null)
            setStance('stand')
            setBody('idle')
            setSpell(null)
          }}
        >
          Reset appearance
        </PromptBtn>
        <PromptBtn
          onClick={() => {
            sfx.ui()
            if (openSlot) {
              setOpenSlot(null)
              setHoverId(null)
            } else setPhase(useGame.getState().hub === 'lobby' ? 'lobby' : 'menu')
          }}
        >
          Back
        </PromptBtn>
      </div>
    </div>
  )
}

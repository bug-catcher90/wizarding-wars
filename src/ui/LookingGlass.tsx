import { useEffect, useMemo, useState } from 'react'
import { ARCHETYPE_BY_ID } from '../data/archetypes'
import {
  ASSETS_BY_SLOT,
  ASSET_BY_ID,
  GEAR_SLOTS,
  SLOT_LABEL,
  SLOT_SIDE,
  fullLoadout,
  wornSlots,
  type GearSlot,
  type WardrobeAsset,
  type WardrobeLoadout,
} from '../data/wardrobe'
import { CharacterStudioFigure, type StudioPose } from '../game/scene/CharacterStudio'
import type { BodyClip, SpellClip, Stance } from '../game/scene/characterPlayer'
import { sfx } from '../game/audio'
import { useGame } from '../state/store'
import { ProfileMark } from './ProfileMark'
import { StudioCamera, StudioCanvas, StudioFloor, StudioLights } from './StudioStage'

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

function SlotCard({ slot, equippedId, onOpen, onToggle }: {
  slot: GearSlot
  equippedId: string | null
  onOpen: () => void
  onToggle: () => void
}) {
  const asset = equippedId ? ASSET_BY_ID[equippedId] : null
  const offer = ASSETS_BY_SLOT[slot][0]
  return (
    <button
      className={`lg-slot ${asset ? 'filled' : 'empty'}`}
      onClick={onOpen}
      onContextMenu={(e) => {
        e.preventDefault()
        onToggle()
      }}
      aria-label={SLOT_LABEL[slot]}
    >
      <div className="lg-slot-face">
        {offer?.icon && <img src={offer.icon} alt="" draggable={false} />}
      </div>
      <div className="lg-slot-label">{SLOT_LABEL[slot]}</div>
    </button>
  )
}

function AssetTile({ asset, selected, onPick }: {
  asset: WardrobeAsset | null
  selected: boolean
  onPick: () => void
}) {
  return (
    <button
      type="button"
      className={`lg-tile ${selected ? 'selected' : ''} ${asset ? '' : 'none'}`}
      aria-label={asset ? asset.name : 'None'}
      onClick={onPick}
    >
      {asset?.icon ? <img src={asset.icon} alt="" draggable={false} /> : <span className="lg-tile-empty">○</span>}
      {asset && (
        <span className="lg-tile-stats">
          {asset.defence} / {asset.offence} / {asset.weight}
        </span>
      )}
    </button>
  )
}

export function LookingGlass() {
  const setPhase = useGame((s) => s.setPhase)
  const look = useGame((s) => s.appearance)
  const archetypeId = useGame((s) => s.selectedArchetype)
  const arch = ARCHETYPE_BY_ID[archetypeId] ?? ARCHETYPE_BY_ID['cinder-warden']
  const loadout = useGame((s) => s.wardrobe)
  const setSlot = useGame((s) => s.setWardrobeSlot)
  const setWardrobe = useGame((s) => s.setWardrobe)
  const resetWardrobe = useGame((s) => s.resetWardrobe)
  const [yaw, setYaw] = useState(0)
  const [openSlot, setOpenSlot] = useState<GearSlot | null>(null)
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
        if (openSlot) setOpenSlot(null)
        else setPhase('menu')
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

  const stats = useMemo(() => {
    const gear = GEAR_SLOTS.map((slot) => (loadout[slot] ? ASSET_BY_ID[loadout[slot]!] : null))
    return {
      health: arch.maxHp * 14,
      defence: arch.stats.defense * 3 + gear.reduce((n, a) => n + (a?.defence ?? 0), 0),
      offence: arch.stats.damage * 3 + gear.reduce((n, a) => n + (a?.offence ?? 0), 0),
    }
  }, [arch, loadout])

  const worn = useMemo(() => wornSlots(loadout), [loadout])
  const pose: StudioPose = { body, spell, stance, worn }
  const leftSlots = GEAR_SLOTS.filter((slot) => SLOT_SIDE[slot] === 'left')
  const rightSlots = GEAR_SLOTS.filter((slot) => SLOT_SIDE[slot] === 'right')
  const slotCards = (slots: readonly GearSlot[]) =>
    slots.map((slot) => (
      <SlotCard
        key={slot}
        slot={slot}
        equippedId={loadout[slot]}
        onOpen={() => {
          sfx.ui()
          setOpenSlot(slot)
        }}
        onToggle={() => {
          sfx.confirm()
          setSlot(slot, loadout[slot] ? null : ASSETS_BY_SLOT[slot][0]?.id ?? null)
        }}
      />
    ))

  return (
    <div className={`app looking-glass ${openSlot ? 'inspecting' : ''}`}>
      <StudioCanvas>
        <StudioCamera />
        <color attach="background" args={['#141c28']} />
        <fog attach="fog" args={['#141c28', 10, 22]} />
        <StudioLights />
        <StudioFloor />
        <CharacterStudioFigure pose={pose} yaw={yaw} look={look} onSpellEnd={() => setSpell(null)} />
      </StudioCanvas>

      <header className="lg-top">
        <ProfileMark />
        <div className="lg-top-right">
          <div className="lg-stats">
            <div><span>Health</span><b>{stats.health}</b></div>
            <div><span>Defence</span><b>{stats.defence}</b></div>
            <div><span>Offence</span><b>{stats.offence}</b></div>
          </div>
          <div className="lg-actions">
            <button
              className="btn ghost"
              onClick={() => {
                sfx.ui()
                resetWardrobe(false)
                setOpenSlot(null)
                setStance('stand')
                setBody('idle')
                setSpell(null)
              }}
            >
              Nude reset
            </button>
            <button
              className="btn ghost"
              onClick={() => {
                sfx.confirm()
                setWardrobe(fullLoadout())
              }}
            >
              Wear all
            </button>
            <button
              className="btn"
              onClick={() => {
                sfx.ui()
                if (openSlot) setOpenSlot(null)
                else setPhase('menu')
              }}
            >
              Back
            </button>
          </div>
        </div>
      </header>

      <div className={`lg-slots left ${openSlot ? 'gone' : ''}`}>{slotCards(leftSlots)}</div>
      <div className={`lg-slots right ${openSlot ? 'gone' : ''}`}>{slotCards(rightSlots)}</div>

      {openSlot && (
        <aside className="lg-rail">
          <div className="lg-tiles">
            <AssetTile
              asset={null}
              selected={loadout[openSlot] === null}
              onPick={() => {
                sfx.ui()
                setSlot(openSlot, null)
              }}
            />
            {ASSETS_BY_SLOT[openSlot].map((asset) => (
              <AssetTile
                key={asset.id}
                asset={asset}
                selected={loadout[openSlot] === asset.id}
                onPick={() => {
                  sfx.confirm()
                  setSlot(openSlot, asset.id)
                }}
              />
            ))}
          </div>
        </aside>
      )}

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

    </div>
  )
}

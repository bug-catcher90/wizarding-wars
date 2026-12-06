import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { PerspectiveCamera } from 'three'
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

type DebugCam = { pos: [number, number, number]; look: [number, number, number]; fov?: number }

function WardrobeCamera() {
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  const aim = () => {
    const debug = (window as Window & { __WW_CAM__?: DebugCam }).__WW_CAM__
    const persp = camera as PerspectiveCamera
    if (debug) {
      camera.position.set(debug.pos[0], debug.pos[1], debug.pos[2])
      camera.lookAt(debug.look[0], debug.look[1], debug.look[2])
      camera.near = 0.04
      camera.far = 50
      if (persp.isPerspectiveCamera) {
        persp.fov = debug.fov ?? 28
        persp.updateProjectionMatrix()
      }
      return
    }
    camera.position.set(0, 1.12, 5.3)
    camera.near = 0.08
    camera.far = 50
    if (persp.isPerspectiveCamera) {
      persp.fov = 28
      persp.updateProjectionMatrix()
    }
    camera.lookAt(0, 0.98, 0)
  }
  useLayoutEffect(() => {
    gl.setSize(gl.domElement.clientWidth || window.innerWidth, gl.domElement.clientHeight || window.innerHeight, false)
    aim()
  }, [camera, gl])
  useFrame(aim)
  return null
}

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
        <i className="lg-slot-layer">Layer {offer?.layer ?? 1}</i>
      </div>
      <div className="lg-slot-label">{SLOT_LABEL[slot]}</div>
      <div className="lg-slot-name">{asset ? asset.name : 'Empty'}</div>
    </button>
  )
}

function AssetTile({ asset, selected, onHover, onLeave, onPick }: {
  asset: WardrobeAsset | null
  selected: boolean
  onHover: () => void
  onLeave: () => void
  onPick: () => void
}) {
  return (
    <button
      className={`lg-asset ${selected ? 'selected' : ''} ${asset ? '' : 'none'}`}
      aria-label={asset ? asset.name : 'None'}
      onMouseEnter={onHover}
      onMouseLeave={onLeave}
      onFocus={onHover}
      onBlur={onLeave}
      onClick={onPick}
    >
      <div className="lg-asset-mark">{asset?.icon ? <img src={asset.icon} alt="" draggable={false} /> : '○'}</div>
      <div>
        <strong>{asset ? asset.name : 'None'}</strong>
        <p>{asset ? asset.blurb : 'Leave this slot empty.'}</p>
      </div>
    </button>
  )
}

export function LookingGlass() {
  const setPhase = useGame((s) => s.setPhase)
  const name = useGame((s) => s.playerName)
  const archetypeId = useGame((s) => s.selectedArchetype)
  const arch = ARCHETYPE_BY_ID[archetypeId] ?? ARCHETYPE_BY_ID['cinder-warden']
  const loadout = useGame((s) => s.wardrobe)
  const setSlot = useGame((s) => s.setWardrobeSlot)
  const setWardrobe = useGame((s) => s.setWardrobe)
  const resetWardrobe = useGame((s) => s.resetWardrobe)
  const [yaw, setYaw] = useState(0)
  const [openSlot, setOpenSlot] = useState<GearSlot | null>(null)
  const [hovered, setHovered] = useState<WardrobeAsset | null | 'none'>(null)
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
        else setPhase('title')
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
  const layerOne = LAYER_ONE.filter((slot) => worn[slot]).length
  const layers = layerOne || worn.robes
    ? `Layer 1 · ${layerOne}/${LAYER_ONE.length}   Layer 2 · ${worn.robes ? 'robe' : 'none'}`
    : 'Nude'
  const leftSlots = GEAR_SLOTS.filter((slot) => SLOT_SIDE[slot] === 'left')
  const rightSlots = GEAR_SLOTS.filter((slot) => SLOT_SIDE[slot] === 'right')
  const inspect = hovered === 'none' ? null : hovered ?? (openSlot && loadout[openSlot] ? ASSET_BY_ID[loadout[openSlot]!] : null)
  const slotCards = (slots: readonly GearSlot[]) =>
    slots.map((slot) => (
      <SlotCard
        key={slot}
        slot={slot}
        equippedId={loadout[slot]}
        onOpen={() => {
          sfx.ui()
          setHovered(null)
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
      <div className={`lg-stage ${openSlot ? 'slid' : ''}`}>
        <Canvas
          camera={{ fov: 28, near: 0.08, far: 160, position: [0, 1.12, 5.3] }}
          dpr={[1, 1.5]}
          shadows
          gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
          style={{ width: '100%', height: '100%', display: 'block' }}
          resize={{ debounce: 0 }}
          onCreated={({ gl, size }) => {
            gl.setClearColor('#141c28', 1)
            gl.setSize(size.width || window.innerWidth, size.height || window.innerHeight, false)
          }}
        >
          <WardrobeCamera />
          <color attach="background" args={['#141c28']} />
          <fog attach="fog" args={['#141c28', 10, 22]} />
          <ambientLight intensity={0.7} />
          <hemisphereLight args={['#d8e4f0', '#2a2018', 0.6]} />
          <directionalLight position={[1.4, 3.2, 3.2]} intensity={2.6} />
          <directionalLight position={[-2.2, 1.6, 1.6]} intensity={0.75} color="#8eb4d4" />
          <directionalLight position={[-2.6, 2.4, -3.2]} intensity={2.4} color="#ffd9a0" />
          <directionalLight position={[2.8, 1.8, -2.6]} intensity={1.6} color="#9fc4ff" />
          <pointLight position={[0, 1.6, 2.4]} intensity={1.3} distance={9} />
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
            <circleGeometry args={[2.1, 48]} />
            <meshStandardMaterial color="#1c2430" roughness={0.88} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
            <ringGeometry args={[0.72, 0.78, 48]} />
            <meshBasicMaterial color="#d4b15a" />
          </mesh>
          <CharacterStudioFigure pose={pose} yaw={yaw} onSpellEnd={() => setSpell(null)} />
        </Canvas>
      </div>

      <header className="lg-top">
        <div className="lg-identity">
          <div className="lg-level">
            <span>Studio</span>
            <b>01</b>
          </div>
          <div>
            <h1>{name || arch.name}</h1>
            <p className="lg-gold">{layers}</p>
          </div>
        </div>
        <div className="lg-stats">
          <div><span>Health</span><b>{stats.health}</b></div>
          <div><span>Defence</span><b>{stats.defence}</b></div>
          <div><span>Offence</span><b>{stats.offence}</b></div>
        </div>
      </header>

      <p className="lg-hint">
        {openSlot
          ? 'Click an item to wear it. Esc closes the list.'
          : 'Click a box to choose gear, right-click to put it on or take it off. O all of layer 1, L robe. A/D turn.'}
      </p>

      <div className={`lg-slots left ${openSlot ? 'gone' : ''}`}>{slotCards(leftSlots)}</div>
      <div className={`lg-slots right ${openSlot ? 'gone' : ''}`}>{slotCards(rightSlots)}</div>

      {openSlot && (
        <>
          <aside className="lg-readout">
            <div className="tag">{SLOT_LABEL[openSlot]}</div>
            {inspect ? (
              <>
                <h2>{inspect.name}</h2>
                <p>{inspect.blurb}</p>
                <ul>
                  <li><span>Layer</span><b>{inspect.layer}</b></li>
                  <li><span>Defence</span><b>{inspect.defence}</b></li>
                  <li><span>Offence</span><b>{inspect.offence}</b></li>
                  <li><span>Weight</span><b>{inspect.weight}</b></li>
                </ul>
              </>
            ) : (
              <>
                <h2>Empty</h2>
                <p>Nothing worn in this slot.</p>
              </>
            )}
          </aside>
          <aside className="lg-rail">
            <h3>{SLOT_LABEL[openSlot]}</h3>
            <AssetTile
              asset={null}
              selected={loadout[openSlot] === null}
              onHover={() => setHovered('none')}
              onLeave={() => setHovered(null)}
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
                onHover={() => setHovered(asset)}
                onLeave={() => setHovered(null)}
                onPick={() => {
                  sfx.confirm()
                  setSlot(openSlot, asset.id)
                }}
              />
            ))}
          </aside>
        </>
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

      <footer className="lg-foot">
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
            else setPhase('title')
          }}
        >
          Back
        </button>
      </footer>
    </div>
  )
}

import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { PerspectiveCamera } from 'three'
import { ARCHETYPE_BY_ID } from '../data/archetypes'
import {
  ASSET_BY_ID,
  ASSETS_BY_SLOT,
  SLOT_LABEL,
  type WardrobeAsset,
  type WardrobeSlot,
} from '../data/wardrobe'
import {
  buildWardrobeFigure,
  disposeRig,
  loadWardrobePack,
  WardrobeFigure,
  type Locomotion,
  type WardrobeRig,
} from '../game/scene/WardrobePreview'
import { sfx } from '../game/audio'
import { useGame } from '../state/store'

const BASE_SLOTS: WardrobeSlot[] = ['hair']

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
    camera.position.set(0, 1.08, 4.35)
    camera.near = 0.08
    camera.far = 50
    if (persp.isPerspectiveCamera) {
      persp.fov = 28
      persp.updateProjectionMatrix()
    }
    camera.lookAt(0, 0.86, 0)
  }
  useLayoutEffect(() => {
    gl.setSize(gl.domElement.clientWidth || window.innerWidth, gl.domElement.clientHeight || window.innerHeight, false)
    aim()
  }, [camera, gl])
  useFrame(aim)
  return null
}

function SlotCard({
  slot,
  equippedId,
  onOpen,
}: {
  slot: WardrobeSlot
  equippedId: string | null
  onOpen: () => void
}) {
  const asset = equippedId ? ASSET_BY_ID[equippedId] : null
  return (
    <button className="lg-slot" onClick={onOpen}>
      <div className="lg-slot-label">{SLOT_LABEL[slot]}</div>
      <div className={`lg-slot-face ${asset ? 'filled' : 'empty'}`}>
        <span>{asset ? asset.name.split(' ')[0] : 'None'}</span>
      </div>
    </button>
  )
}

function AssetTile({
  asset,
  selected,
  onHover,
  onLeave,
  onPick,
}: {
  asset: WardrobeAsset | null
  selected: boolean
  onHover: () => void
  onLeave: () => void
  onPick: () => void
}) {
  return (
    <button
      className={`lg-asset ${selected ? 'selected' : ''} ${asset ? '' : 'none'}`}
      aria-label={asset ? asset.name : 'Unequip'}
      onMouseEnter={onHover}
      onMouseLeave={onLeave}
      onFocus={onHover}
      onBlur={onLeave}
      onClick={onPick}
    >
      <div className="lg-asset-mark">{asset ? '◆' : '○'}</div>
      <div>
        <strong>{asset ? asset.name : 'None'}</strong>
        <p>{asset ? asset.blurb : 'Unequip this slot. Empty every slot and the figure stands nude.'}</p>
      </div>
    </button>
  )
}

export function LookingGlass() {
  const setPhase = useGame((s) => s.setPhase)
  const name = useGame((s) => s.playerName)
  const archetypeId = useGame((s) => s.selectedArchetype)
  const loadout = useGame((s) => s.wardrobe)
  const setSlot = useGame((s) => s.setWardrobeSlot)
  const resetWardrobe = useGame((s) => s.resetWardrobe)
  const arch = ARCHETYPE_BY_ID[archetypeId] ?? ARCHETYPE_BY_ID['cinder-warden']
  const [openSlot, setOpenSlot] = useState<WardrobeSlot | null>(null)
  const [hovered, setHovered] = useState<WardrobeAsset | null | 'none'>(null)
  const [yaw, setYaw] = useState(0)
  const [loco, setLoco] = useState<Locomotion>('idle')
  const [rig, setRig] = useState<WardrobeRig | null>(null)
  const bodyUrl = '/models/human/body.glb'

  useEffect(() => {
    let dead = false
    let current: WardrobeRig | null = null
    loadWardrobePack(bodyUrl)
      .then((pack) => {
        if (dead) return null
        return buildWardrobeFigure(bodyUrl, arch.id, loadout, pack)
      })
      .then((rig) => {
        if (!rig) return
        if (dead) {
          disposeRig(rig)
          return
        }
        current = rig
        setRig(rig)
      })
      .catch((err) => console.error('[wardrobe-load]', err))
    return () => {
      dead = true
      setRig(null)
      if (current) disposeRig(current)
    }
  }, [bodyUrl, arch.id, loadout])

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
        setLoco(e.shiftKey ? 'run' : 'walk')
      }
      if (e.code === 'KeyS' || e.code === 'ArrowDown') {
        e.preventDefault()
        setLoco('idle')
      }
      if (e.code === 'KeyR') {
        e.preventDefault()
        setLoco('run')
      }
      if (e.code === 'KeyC') {
        e.preventDefault()
        setLoco(e.shiftKey ? 'crouchWalk' : 'crouch')
      }
      if (e.code === 'KeyX') {
        e.preventDefault()
        setLoco('crouchWalk')
      }
      if (e.code === 'Space') {
        e.preventDefault()
        setLoco('jump')
      }
      if (e.code === 'KeyQ') {
        e.preventDefault()
        setLoco('roll')
      }
      if (e.code === 'Digit1') {
        e.preventDefault()
        setLoco(e.shiftKey ? 'crouchSpell1' : 'spell1')
      }
      if (e.code === 'Digit2') {
        e.preventDefault()
        setLoco(e.shiftKey ? 'crouchSpell2' : 'spell2')
      }
      if (e.code === 'Digit3') {
        e.preventDefault()
        setLoco(e.shiftKey ? 'crouchSpell3' : 'spell3')
      }
      if (e.code === 'Digit4') {
        e.preventDefault()
        setLoco(e.shiftKey ? 'crouchSpell4' : 'spell4')
      }
      if (e.code === 'Digit5') {
        e.preventDefault()
        setLoco(e.shiftKey ? 'crouchSpell5' : 'spell5')
      }
      if (e.code === 'Escape') {
        if (openSlot) setOpenSlot(null)
        else setPhase('title')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [openSlot, setPhase])

  const leftSlots = BASE_SLOTS
  const rightSlots: WardrobeSlot[] = []
  const inspect = hovered === 'none' ? null : hovered
  const slotAssets = openSlot ? ASSETS_BY_SLOT[openSlot] : []
  const equipped = openSlot ? loadout[openSlot] : null

  const stats = useMemo(
    () => ({
      health: arch.maxHp * 14,
      defence: arch.stats.defense * 3,
      offence: arch.stats.damage * 3,
    }),
    [arch],
  )

  return (
    <div className={`app looking-glass ${openSlot ? 'inspecting' : ''}`}>
      <div className={`lg-stage ${openSlot ? 'slid' : ''}`}>
        <Canvas
          camera={{ fov: 28, near: 0.08, far: 160, position: [0, 1.08, 4.35] }}
          dpr={[1, 1.5]}
          shadows
          gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
          style={{ width: '100%', height: '100%', display: 'block' }}
          resize={{ debounce: 0 }}
          onCreated={({ gl, size }) => {
            gl.setClearColor('#141c28', 1)
            gl.setSize(size.width || window.innerWidth, size.height || window.innerHeight, false)
            console.log('[lg-canvas]', size.width, size.height, gl.domElement.width)
          }}
        >
          <WardrobeCamera />
          <color attach="background" args={['#141c28']} />
          <fog attach="fog" args={['#141c28', 10, 22]} />
          <ambientLight intensity={0.9} />
          <hemisphereLight args={['#d8e4f0', '#2a2018', 0.6]} />
          <directionalLight position={[1.4, 3.2, 3.2]} intensity={2.6} />
          <directionalLight position={[-2.2, 1.6, 1.6]} intensity={0.75} color="#8eb4d4" />
          <pointLight position={[0, 1.6, 2.4]} intensity={1.3} distance={9} />
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
            <circleGeometry args={[2.1, 48]} />
            <meshStandardMaterial color="#1c2430" roughness={0.88} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
            <ringGeometry args={[0.72, 0.78, 48]} />
            <meshBasicMaterial color="#d4b15a" />
          </mesh>
          {rig && <WardrobeFigure rig={rig} yaw={yaw} locomotion={loco} />}
        </Canvas>
      </div>

      <header className="lg-top">
        <div className="lg-identity">
          <div className="lg-level">
            <span>Level</span>
            <b>30</b>
          </div>
          <div>
            <h1>{name || arch.name}</h1>
            <p className="lg-gold">10,667 ☉</p>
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
          ? 'Hover a cut to read it. Click to wear it.'
          : 'A / D turn · W walk · Shift+W run · S stand · C crouch · X crouch-walk · 1–5 spells · Shift+1–5 crouch casts · Space jump · Q roll'}
      </p>

      <div className={`lg-slots left ${openSlot ? 'gone' : ''}`}>
        {leftSlots.map((slot) => (
          <SlotCard
            key={slot}
            slot={slot}
            equippedId={loadout[slot]}
            onOpen={() => {
              sfx.ui()
              setHovered(null)
              setOpenSlot(slot)
            }}
          />
        ))}
      </div>
      <div className={`lg-slots right ${openSlot ? 'gone' : ''}`}>
        {rightSlots.map((slot) => (
          <SlotCard
            key={slot}
            slot={slot}
            equippedId={loadout[slot]}
            onOpen={() => {
              sfx.ui()
              setHovered(null)
              setOpenSlot(slot)
            }}
          />
        ))}
      </div>

      {openSlot && (
        <>
          <aside className="lg-readout">
            {inspect ? (
              <>
                <div className="tag">{SLOT_LABEL[openSlot]}</div>
                <h2>{inspect.name}</h2>
                <p>{inspect.blurb}</p>
                <ul>
                  <li><span>Defence</span><b>{inspect.defence}</b></li>
                  <li><span>Offence</span><b>{inspect.offence}</b></li>
                  <li><span>Weight</span><b>{inspect.weight}</b></li>
                </ul>
              </>
            ) : hovered === 'none' ? (
              <>
                <div className="tag">{SLOT_LABEL[openSlot]}</div>
                <h2>None</h2>
                <p>Clear this slot. Empty every slot and the figure stands nude, hair and brows only.</p>
              </>
            ) : (
              <>
                <div className="tag">{SLOT_LABEL[openSlot]}</div>
                <h2>Choose a vestment</h2>
                <p>Hover an entry to read its cut. Click to put it on at once.</p>
              </>
            )}
          </aside>
          <aside className="lg-rail">
            <h3>{SLOT_LABEL[openSlot]}</h3>
            <AssetTile
              asset={null}
              selected={equipped === null}
              onHover={() => setHovered('none')}
              onLeave={() => setHovered(null)}
              onPick={() => {
                sfx.ui()
                setSlot(openSlot, null)
              }}
            />
            {slotAssets.map((asset) => (
              <AssetTile
                key={asset.id}
                asset={asset}
                selected={equipped === asset.id}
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

      <div className="lg-loco">
        {(
          [
            ['idle', 'Stand'],
            ['walk', 'Walk'],
            ['run', 'Run'],
            ['crouch', 'Crouch'],
            ['crouchWalk', 'Crouch Walk'],
            ['jump', 'Jump'],
            ['roll', 'Roll'],
            ['spell1', 'Spell 1'],
            ['spell2', 'Spell 2'],
            ['spell3', 'Point'],
            ['spell4', 'Levioso'],
            ['spell5', 'Descendo'],
            ['crouchSpell1', 'Crouch Spell 1'],
            ['crouchSpell2', 'Crouch Spell 2'],
            ['crouchSpell3', 'Crouch Point'],
            ['crouchSpell4', 'Crouch Levioso'],
            ['crouchSpell5', 'Crouch Descendo'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            className={`btn ghost ${loco === id ? 'on' : ''}`}
            onClick={() => {
              sfx.ui()
              setLoco(id)
            }}
          >
            {label}
          </button>
        ))}
      </div>

      <footer className="lg-foot">
        <button
          className="btn ghost"
          onClick={() => {
            sfx.ui()
            resetWardrobe(arch.hat)
            setHovered(null)
          }}
        >
          Reset appearance
        </button>
        <button
          className="btn"
          onClick={() => {
            sfx.ui()
            if (openSlot) {
              setOpenSlot(null)
              setHovered(null)
            } else {
              setPhase('title')
            }
          }}
        >
          Back
        </button>
      </footer>
    </div>
  )
}

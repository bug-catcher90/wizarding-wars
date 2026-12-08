import { useEffect, useRef, useState } from 'react'
import { keyLabel, padHint } from '../data/controls'
import { LOOT_BY_ID, RECIPES } from '../data/loot'
import { CATALOG_BY_ID } from '../data/spellKit'
import { BELLHOLLOW_LOADOUTS, BELLHOLLOW_STATIONS, DISTRICTS } from '../data/bellhollow'
import { teamLook } from '../data/teams'
import type { GameEngine, HudSnap } from '../game/engine'
import { sfx } from '../game/audio'
import { useGame } from '../state/store'
import { WandGlyph } from './HudChrome'
import { SpellMark } from './SpellMark'

function CoinIcon() {
  return (
    <svg className="hud-ico" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M12 7v10M9.5 9.2c.6-.8 1.4-1.1 2.5-1.1 1.4 0 2.3.7 2.3 1.7 0 2.4-4.8 1.2-4.8 3.5 0 1 .9 1.7 2.5 1.7 1.1 0 2-.4 2.6-1.1" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  )
}

function PersonIcon() {
  return (
    <svg className="hud-ico" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="8" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M6.5 19c1-3 2.8-4.5 5.5-4.5S16.5 16 17.5 19" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

function SkullIcon() {
  return (
    <svg className="hud-ico" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3.2c-3.8 0-6.6 2.8-6.6 6.6 0 2.3 1.1 4 2.2 5 .4.4.6.8.6 1.3V19h7.6v-2.9c0-.5.2-.9.6-1.3 1.1-1 2.2-2.7 2.2-5 0-3.8-2.8-6.6-6.6-6.6z" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="9.3" cy="10" r="1.25" fill="currentColor" />
      <circle cx="14.7" cy="10" r="1.25" fill="currentColor" />
      <path d="M10 16.2h4M11 19v1.8M13 19v1.8" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  )
}

function GadgetIcon({ kind }: { kind: 'trap' | 'spore' | 'veil' }) {
  return (
    <svg className="gadget-ico" viewBox="0 0 32 32" aria-hidden="true">
      {kind === 'trap' && (
        <>
          <circle cx="16" cy="18" r="7" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path d="M16 6v6M10 10l4 5M22 10l-4 5M16 25v3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}
      {kind === 'spore' && (
        <>
          <circle cx="16" cy="18" r="6" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="10" cy="12" r="2.2" fill="none" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="22" cy="11" r="1.6" fill="none" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="20" cy="8" r="1.1" fill="currentColor" />
        </>
      )}
      {kind === 'veil' && <path d="M8 8c6 2 10 2 16 0-1 14-4 18-8 18S9 22 8 8z" fill="none" stroke="currentColor" strokeWidth="1.6" />}
    </svg>
  )
}

function wandTint(name: string | undefined) {
  const n = name?.toLowerCase() ?? ''
  if (n.includes('ember') || n.includes('cinder') || n.includes('pyre')) return '#ffb15a'
  if (n.includes('thorn') || n.includes('hex') || n.includes('veil')) return '#c7b6ff'
  return '#f0d48a'
}

function Minimap({ engine }: { engine: GameEngine }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const ctx = c.getContext('2d')
    if (!ctx) return
    const img = new Image()
    img.src = '/minimap.png'
    let raf = 0
    const half = 70
    const draw = () => {
      const w = c.width
      const h = c.height
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, w, h)
      ctx.fillStyle = 'rgba(18, 22, 16, 0.92)'
      ctx.fillRect(0, 0, w, h)
      const focus = engine.player
      if (img.complete && img.naturalWidth) {
        const sw = (half * 2 / 240) * img.width
        const u = (focus.x + 120) / 240
        const v = (focus.z + 120) / 240
        ctx.drawImage(img, u * img.width - sw / 2, v * img.height - sw / 2, sw, sw, 0, 0, w, h)
      }
      const sx = (x: number) => ((x - focus.x + half) / (half * 2)) * w
      const sz = (z: number) => ((z - focus.z + half) / (half * 2)) * h
      ctx.strokeStyle = 'rgba(212,177,90,0.85)'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.arc(sx(engine.zone.x), sz(engine.zone.z), (engine.zone.radius / (half * 2)) * w, 0, Math.PI * 2)
      ctx.stroke()
      if (engine.ping && engine.time < engine.ping.until) {
        ctx.fillStyle = '#f0d78c'
        ctx.fillRect(sx(engine.ping.x) - 3, sz(engine.ping.z) - 3, 6, 6)
      }
      for (const a of engine.actors) {
        if (!a.alive || (a.teamId !== focus.teamId && !a.isPlayer)) continue
        const px = sx(a.x)
        const py = sz(a.z)
        ctx.fillStyle = a.isPlayer ? '#f8e7b0' : teamLook(a.teamId).colors.primary
        ctx.beginPath()
        ctx.arc(px, py, a.isPlayer ? 3.4 : 2.4, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = ctx.fillStyle
        ctx.beginPath()
        ctx.moveTo(px, py)
        ctx.lineTo(px + Math.sin(a.yaw) * 11, py + Math.cos(a.yaw) * 11)
        ctx.stroke()
      }
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [engine])
  return <canvas ref={ref} width={176} height={176} className="minimap-cv" />
}

function TacticalMap({ engine }: { engine: GameEngine }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const view = useRef({ scale: 1, x: 0, y: 0, drag: false, lx: 0, ly: 0, moved: false })
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const ctx = c.getContext('2d')
    if (!ctx) return
    const img = new Image()
    img.src = '/minimap.png'
    let raf = 0
    const paint = () => {
      const w = c.width
      const h = c.height
      const v = view.current
      const fit = Math.min(w, h) - 48
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.fillStyle = '#14110e'
      ctx.fillRect(0, 0, w, h)
      const ox = (w - fit) / 2 + v.x
      const oy = (h - fit) / 2 + v.y
      ctx.setTransform(v.scale, 0, 0, v.scale, ox, oy)
      if (img.complete && img.naturalWidth) ctx.drawImage(img, 0, 0, fit, fit)
      else {
        ctx.fillStyle = '#2a3328'
        ctx.fillRect(0, 0, fit, fit)
      }
      const px = (x: number) => ((x + 120) / 240) * fit
      const py = (z: number) => ((z + 120) / 240) * fit
      ctx.lineWidth = 2 / v.scale
      ctx.strokeStyle = 'rgba(212,177,90,0.9)'
      ctx.beginPath()
      ctx.arc(px(engine.zone.x), py(engine.zone.z), (engine.zone.radius / 240) * fit, 0, Math.PI * 2)
      ctx.stroke()
      ctx.fillStyle = 'rgba(232, 214, 170, 0.92)'
      ctx.font = `${13 / v.scale}px Palatino, serif`
      for (const place of DISTRICTS) ctx.fillText(place.name, px(place.x), py(place.z))
      for (const site of BELLHOLLOW_LOADOUTS) {
        ctx.fillStyle = '#e2b84a'
        ctx.beginPath()
        ctx.moveTo(px(site.x), py(site.z) - 7 / v.scale)
        ctx.lineTo(px(site.x) + 5 / v.scale, py(site.z))
        ctx.lineTo(px(site.x), py(site.z) + 7 / v.scale)
        ctx.lineTo(px(site.x) - 5 / v.scale, py(site.z))
        ctx.fill()
      }
      for (const station of BELLHOLLOW_STATIONS) {
        ctx.fillStyle = '#9ecbff'
        ctx.fillRect(px(station.x) - 3 / v.scale, py(station.z) - 3 / v.scale, 6 / v.scale, 6 / v.scale)
      }
      if (engine.ping && engine.time < engine.ping.until) {
        ctx.strokeStyle = '#f4e2a8'
        ctx.lineWidth = 2 / v.scale
        ctx.beginPath()
        ctx.arc(px(engine.ping.x), py(engine.ping.z), 8 / v.scale, 0, Math.PI * 2)
        ctx.stroke()
      }
      const me = engine.player
      for (const a of engine.actors) {
        if (!a.alive || a.teamId !== me.teamId) continue
        ctx.fillStyle = a.isPlayer ? '#f8e7b0' : teamLook(a.teamId).colors.primary
        ctx.beginPath()
        ctx.arc(px(a.x), py(a.z), (a.isPlayer ? 5 : 3.5) / v.scale, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = ctx.fillStyle
        ctx.beginPath()
        ctx.moveTo(px(a.x), py(a.z))
        ctx.lineTo(px(a.x) + Math.sin(a.yaw) * 14 / v.scale, py(a.z) + Math.cos(a.yaw) * 14 / v.scale)
        ctx.stroke()
      }
      raf = requestAnimationFrame(paint)
    }
    raf = requestAnimationFrame(paint)
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      e.stopPropagation()
      const v = view.current
      v.scale = Math.max(1, Math.min(4, v.scale * (e.deltaY < 0 ? 1.12 : 0.9)))
    }
    const down = (e: PointerEvent) => {
      view.current.drag = true
      view.current.moved = false
      view.current.lx = e.clientX
      view.current.ly = e.clientY
    }
    const move = (e: PointerEvent) => {
      const v = view.current
      if (!v.drag) return
      const dx = e.clientX - v.lx
      const dy = e.clientY - v.ly
      if (Math.hypot(dx, dy) > 3) v.moved = true
      v.x += dx
      v.y += dy
      v.lx = e.clientX
      v.ly = e.clientY
    }
    const up = (e: PointerEvent) => {
      const v = view.current
      const wasDrag = v.moved
      v.drag = false
      if (wasDrag) return
      const rect = c.getBoundingClientRect()
      const fit = Math.min(c.width, c.height) - 48
      const ox = (c.width - fit) / 2 + v.x
      const oy = (c.height - fit) / 2 + v.y
      const mx = ((e.clientX - rect.left) * (c.width / rect.width) - ox) / v.scale
      const my = ((e.clientY - rect.top) * (c.height / rect.height) - oy) / v.scale
      const x = (mx / fit) * 240 - 120
      const z = (my / fit) * 240 - 120
      if (Math.abs(x) <= 120 && Math.abs(z) <= 120) engine.placePing(x, z)
    }
    c.addEventListener('wheel', wheel, { passive: false })
    c.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      cancelAnimationFrame(raf)
      c.removeEventListener('wheel', wheel)
      c.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
  }, [engine])
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 40, background: 'rgba(10,8,6,0.72)', display: 'grid', placeItems: 'center' }}>
      <canvas ref={ref} width={1100} height={760} style={{ width: 'min(1100px, 92vw)', height: 'auto', border: '1px solid #e2d2b0', background: '#14110e' }} />
      <p style={{ position: 'absolute', bottom: 28, color: '#f3ead6', font: '15px Palatino, serif', letterSpacing: '0.04em' }}>M closes the map. Scroll to zoom, drag to pan, click to ping.</p>
    </div>
  )
}

export function HUD({ engine, hud, locked, onLock }: { engine: GameEngine; hud: HudSnap; locked: boolean; onLock: () => void }) {
  const [mapOpen, setMapOpen] = useState(false)
  const endMatch = useGame((s) => s.endMatch)
  const endedRef = useRef(false)
  const gold = useGame((s) => s.gold)
  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100))
  const shieldPct = Math.max(0, Math.min(1, hud.stamina / Math.max(1, hud.maxStamina)))
  const heals = hud.supplies.heal + (hud.inventory.find((i) => i.defId === 'vital-draught')?.qty ?? 0)
  const shields = hud.inventory.find((i) => i.defId === 'ward-tonic')?.qty ?? 0
  const input = useGame((s) => s.settings.input)
  const keys = useGame((s) => s.settings.keyboard)
  const pad = useGame((s) => s.settings.controller)
  const controller = input === 'controller'
  const healKey = controller ? padHint(pad.heal) : keyLabel(keys.healItem)
  const itemKey = controller ? padHint(pad.item) : keyLabel(keys.item)
  const shieldKey = controller ? padHint(pad.shield) : keyLabel(keys.shieldItem)
  const slotKeys = controller
    ? [pad.jump, pad.protego, pad.interact, pad.dodge].map(padHint)
    : [keys.spell1, keys.spell2, keys.spell3, keys.spell4].map(keyLabel)
  const castKey = controller ? padHint(pad.basicCast) : keyLabel(keys.basicCast)
  const gadget = { kind: engine.gadget }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'KeyM') return
      setMapOpen((open) => {
        const next = !open
        engine.mapOpen = next
        if (next) document.exitPointerLock()
        return next
      })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [engine])
  useEffect(() => {
    if (!hud.ended || endedRef.current) return
    endedRef.current = true
    if (hud.won) sfx.win()
    else sfx.lose()
    endMatch({
      won: hud.won,
      title: hud.endTitle,
      detail: hud.endDetail,
      kills: hud.kills,
      placed: hud.placement,
      teamId: hud.teamId,
      aliveCount: hud.alive,
      assists: hud.assists,
      revives: hud.revives,
      grantId: hud.grantId,
      participated: hud.participated || hud.won,
    })
  }, [hud.ended, hud.won, hud.endTitle, hud.endDetail, hud.kills, hud.alive, hud.teamId, hud.placement, hud.assists, hud.revives, hud.grantId, hud.participated, endMatch])

  return (
    <div className={`hud${hud.obscured ? ' obscured' : ''}${hud.veilOn ? ' veiled' : ''}`}>
      {mapOpen && <TacticalMap engine={engine} />}
      {hud.paused && (
        <div className="pause-veil" style={{ position: 'fixed', inset: 0, zIndex: 50, display: 'grid', placeItems: 'center', background: 'rgba(12,9,7,0.62)' }}>
          <div style={{ background: '#1c1612', color: '#f4ead8', padding: '28px 36px', border: '1px solid #e2d2b0', minWidth: 280 }}>
            <h2 style={{ fontFamily: 'Cinzel, serif', marginTop: 0 }}>Paused</h2>
            <p>Local match. The valley is frozen.</p>
            <button className="btn" type="button" onClick={() => engine.togglePause()}>Resume</button>
            <button className="btn ghost" type="button" onClick={() => endMatch({ won: false, title: 'Left the valley', detail: 'The match was left from the pause menu.', kills: hud.kills, placed: 4, teamId: hud.teamId, aliveCount: hud.alive, assists: hud.assists, revives: hud.revives, grantId: hud.grantId, participated: false })}>Main menu</button>
          </div>
        </div>
      )}
      {engine.collisionDebug && (
        <div style={{ position: 'fixed', left: 16, bottom: 16, zIndex: 30, maxWidth: 460, color: '#fff8ee', background: 'rgba(20,12,8,0.72)', padding: '8px 12px', font: '13px ui-monospace, monospace' }}>
          {engine.blockNote}
        </div>
      )}
      {!locked && !new URLSearchParams(window.location.search).has('present') && (
        <button className="lock-hint" onClick={onLock}>
          Click to bind wand and gaze
        </button>
      )}
      <div className="battle-map">
        <Minimap engine={engine} />
      </div>
      <div className="battle-score">
        <div>
          <PersonIcon />
          <b>{hud.alive}</b>
        </div>
        <div>
          <SkullIcon />
          <b>{hud.kills}</b>
        </div>
      </div>
      {hud.prompt && <div className="prompt">{hud.prompt}</div>}
      {hud.interact && <div className="interact">{hud.interact}</div>}
      <div className="crosshair" />
      <div className="battle-plate">
        <div className="battle-gold"><CoinIcon />{gold.toLocaleString()}</div>
        <div className="battle-name">{hud.playerName}</div>
        <div className="battle-bar-row">
          <div className="battle-shield" aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <i key={i} className={shieldPct > i / 4 ? 'on' : ''} />
            ))}
          </div>
          <div className="battle-pot">
            <i className="vial ward" />
            <b>{shields}</b>
            {shieldKey && <kbd>{shieldKey}</kbd>}
          </div>
        </div>
        <div className="battle-bar-row">
          <div className="battle-health"><i style={{ width: `${hpPct}%` }} /></div>
          <div className="battle-pot">
            <i className="vial heal" />
            <b>{heals}</b>
            <kbd>{healKey}</kbd>
          </div>
        </div>
      </div>
      <div className="battle-arms">
        <div className="battle-gadget">
          <kbd>{itemKey}</kbd>
          <GadgetIcon kind={gadget.kind} />
        </div>
        <div className="battle-weapon">
          <div className="battle-wand" style={{ color: wandTint(hud.wandName) }}>
            <WandGlyph />
            <span>{hud.wandName || 'Training wand'}</span>
          </div>
          {hud.spareName && (
            <div className="battle-wand spare">
              <WandGlyph />
              <span>{hud.spareName}</span>
            </div>
          )}
        </div>
        <div className="spellbar">
          {hud.spells.map((s, i) => {
            const shown = s.id && s.id !== 'basic-bolt' ? s : { ...s, id: '' }
            const spell = shown.id ? CATALOG_BY_ID[shown.id] : undefined
            const ammo = spell?.role === 'attack' && hud.magazine >= 0 ? hud.magazine : null
            return (
              <div key={`${i}-${shown.id || 'empty'}`} className={`battle-slot${shown.id && i === hud.spellIndex ? ' active' : ''}${shown.id ? '' : ' empty'}`}>
                <span className="spell-gem">
                  <span className={`spell-diamond ${spell ? `role-${spell.role}` : ''}`}>
                    {spell && <SpellMark spell={spell} />}
                  </span>
                </span>
                <kbd>{slotKeys[i]}</kbd>
                {ammo !== null && <em>{ammo}</em>}
                {shown.cd > 0 && <div className="cd">{shown.cd.toFixed(1)}</div>}
              </div>
            )
          })}
          <span className="spell-cast">{controller ? `Hold ${castKey}` : castKey}</span>
        </div>
      </div>
      {engine.debugOpen && (
        <div className="debug-readout">
          <div>speed {engine.measures.speed.toFixed(2)} m/s</div>
          <div>apex {engine.measures.apex.toFixed(2)} m</div>
          <div>air {engine.measures.airTime.toFixed(3)} s</div>
          <div>roll {engine.measures.roll.toFixed(2)} m</div>
          <div>release {engine.measures.interval.toFixed(3)} s</div>
        </div>
      )}
      <div className="toasts">
        {hud.toasts.map((t) => (
          <div key={t.id} className="toast">{t.text}</div>
        ))}
      </div>
      {hud.station && (
        <div className="craft panel">
          <h3>{hud.station === 'alchemy' ? 'Alchemy Annex' : 'Rune Circle'}</h3>
          {RECIPES.filter((r) => r.station === hud.station).map((r) => {
            const haveA = hud.inventory.find((i) => i.defId === r.inputs[0])?.qty ?? 0
            const haveB = hud.inventory.find((i) => i.defId === r.inputs[1])?.qty ?? 0
            const ok = haveA > 0 && haveB > 0
            return (
              <button key={r.id} className="recipe" disabled={!ok} onClick={() => engine.craft(r.id)}>
                <span>{r.name}</span>
                <span className="muted">{r.description}</span>
              </button>
            )
          })}
          <p className="muted">Inventory: {hud.inventory.map((i) => `${LOOT_BY_ID[i.defId].name}×${i.qty}`).join(', ') || 'empty'}</p>
          <button className="btn ghost" onClick={() => engine.inputKey('Escape', true)}>Close</button>
        </div>
      )}
    </div>
  )
}

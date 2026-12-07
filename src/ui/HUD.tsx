import { useEffect, useRef } from 'react'
import { GEAR_BY_ID } from '../data/gearCatalog'
import { LOOT_BY_ID, RECIPES } from '../data/loot'
import { CATALOG_BY_ID } from '../data/spellKit'
import { teamLook } from '../data/teams'
import type { GameEngine, HudSnap } from '../game/engine'
import { sfx } from '../game/audio'
import { useGame } from '../state/store'

function Minimap({ engine }: { engine: GameEngine }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const ctx = c.getContext('2d')
    if (!ctx) return
    let raf = 0
    const half = 46
    const draw = () => {
      const w = c.width
      const h = c.height
      ctx.clearRect(0, 0, w, h)
      ctx.fillStyle = 'rgba(12,8,16,0.9)'
      ctx.fillRect(0, 0, w, h)
      const sx = (x: number) => ((x + half) / (half * 2)) * w
      const sz = (z: number) => ((z + half) / (half * 2)) * h
      ctx.strokeStyle = 'rgba(212,177,90,0.7)'
      ctx.beginPath()
      ctx.arc(sx(0), sz(0), (engine.zone.radius / (half * 2)) * w, 0, Math.PI * 2)
      ctx.stroke()
      for (const a of engine.actors) {
        if (!a.alive) continue
        const px = sx(a.x)
        const py = sz(a.z)
        ctx.fillStyle = a.isPlayer ? '#f8e7b0' : teamLook(a.teamId).colors.primary
        ctx.beginPath()
        ctx.arc(px, py, a.isPlayer ? 3.4 : 2.2, 0, Math.PI * 2)
        ctx.fill()
        if (a.isPlayer) {
          ctx.strokeStyle = '#f8e7b0'
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.moveTo(px, py)
          ctx.lineTo(px + Math.sin(a.yaw) * 11, py + Math.cos(a.yaw) * 11)
          ctx.stroke()
        }
      }
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [engine])
  return <canvas ref={ref} width={176} height={176} className="minimap-cv" />
}

export function HUD({ engine, hud, locked, onLock }: { engine: GameEngine; hud: HudSnap; locked: boolean; onLock: () => void }) {
  const endMatch = useGame((s) => s.endMatch)
  const endedRef = useRef(false)
  const gold = useGame((s) => s.gold)
  const equippedWand = useGame((s) => s.equipped.wand)
  const owned = useGame((s) => s.owned)
  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100))
  const shieldPct = Math.max(0, Math.min(1, hud.stamina / Math.max(1, hud.maxStamina)))
  const heals = hud.supplies.heal + (hud.inventory.find((i) => i.defId === 'vital-draught')?.qty ?? 0)
  const shields = hud.inventory.find((i) => i.defId === 'ward-tonic')?.qty ?? 0
  const traps = hud.supplies.snare + hud.supplies.blast
  const gadget = traps > 0
    ? { name: 'Trap', count: String(traps), key: 'G' }
    : hud.supplies.spore > 0
      ? { name: 'Spore', count: String(hud.supplies.spore), key: 'U' }
      : { name: 'Veil', count: hud.veilOn ? 'On' : hud.veilCd > 0 ? `${hud.veilCd.toFixed(0)}s` : '—', key: 'V' }
  const activeWand = equippedWand ? GEAR_BY_ID[equippedWand]?.name : null
  const spareWand = owned.map((id) => GEAR_BY_ID[id]).find((item) => item?.slot === 'wand' && item.id !== equippedWand)
  const selected = hud.spells[hud.spellIndex]
  const selectedRole = selected?.id ? CATALOG_BY_ID[selected.id]?.role : undefined
  const selectedAmmo = selectedRole ? hud.ammo[selectedRole] : null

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
      {!locked && (
        <button className="lock-hint" onClick={onLock}>
          Click to bind wand and gaze
        </button>
      )}
      <div className="battle-map">
        <Minimap engine={engine} />
      </div>
      <div className="battle-score">
        <div>
          <b>{hud.alive}</b>
          <span>Alive</span>
        </div>
        <div>
          <b>{hud.kills}</b>
          <span>Kills</span>
        </div>
      </div>
      {hud.prompt && <div className="prompt">{hud.prompt}</div>}
      {hud.interact && <div className="interact">{hud.interact}</div>}
      <div className="crosshair" />
      <div className="battle-plate">
        <div className="battle-gold">{gold.toLocaleString()}</div>
        <div className="battle-name">{hud.playerName}</div>
        <div className="battle-shield" aria-hidden>
          {[0, 1, 2, 3].map((i) => (
            <i key={i} className={shieldPct > i / 4 ? 'on' : ''} />
          ))}
        </div>
        <div className="battle-health"><i style={{ width: `${hpPct}%` }} /></div>
        <div className="battle-pots">
          <div>
            <i className="vial heal" />
            <b>{heals}</b>
            <kbd>R</kbd>
          </div>
          <div>
            <i className="vial ward" />
            <b>{shields}</b>
            <kbd>X</kbd>
          </div>
        </div>
      </div>
      <div className="battle-arms">
        <div className="battle-gadget">
          <span>{gadget.name}</span>
          <b>{gadget.count}</b>
          <kbd>{gadget.key}</kbd>
        </div>
        <div className="battle-weapon">
          <div className="battle-ammo">{selectedAmmo ?? '—'}</div>
          <div className="battle-wand">{activeWand ?? 'No wand'}</div>
          {spareWand && <div className="battle-wand spare">{spareWand.name}</div>}
          {hud.spellSetCount > 1 && <div className="spell-set">Set {hud.spellSet + 1}</div>}
        </div>
        <div className="spellbar">
          {hud.spells.map((s, i) => {
            const role = s.id ? CATALOG_BY_ID[s.id]?.role : undefined
            const ammo = role ? hud.ammo[role] : null
            return (
              <div
                key={`${hud.spellSet}-${i}-${s.id || 'empty'}`}
                className={`slot${i === hud.spellIndex ? ' active' : ''}${s.id ? '' : ' empty'}`}
                style={{ boxShadow: s.id ? `inset 0 0 12px ${s.color}` : undefined }}
              >
                <b>{i + 1}</b>
                {ammo !== null && <em>{ammo}</em>}
                {s.name ? s.name.split(' ')[0] : '—'}
                {s.cd > 0 && <div className="cd">{s.cd.toFixed(1)}</div>}
              </div>
            )
          })}
        </div>
      </div>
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

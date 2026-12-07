import { useEffect, useRef } from 'react'
import { LOOT_BY_ID, RECIPES } from '../data/loot'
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
        ctx.fillStyle = a.isPlayer ? '#f8e7b0' : teamLook(a.teamId).colors.primary
        ctx.beginPath()
        ctx.arc(sx(a.x), sz(a.z), a.isPlayer ? 3.2 : 2.1, 0, Math.PI * 2)
        ctx.fill()
      }
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [engine])
  return <canvas ref={ref} width={148} height={148} className="minimap-cv" />
}

export function HUD({ engine, hud, locked, onLock }: { engine: GameEngine; hud: HudSnap; locked: boolean; onLock: () => void }) {
  const help = useGame((s) => s.helpOpen)
  const toggle = useGame((s) => s.toggleHelp)
  const endMatch = useGame((s) => s.endMatch)
  const endedRef = useRef(false)
  const team = teamLook(hud.teamId)
  const hpPct = Math.max(0, (hud.hp / hud.maxHp) * 100)
  const stPct = Math.max(0, (hud.stamina / hud.maxStamina) * 100)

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
      <div className="topleft">
        <div className="house" style={{ color: team.colors.secondary }}>{team.name}</div>
        <div>{hud.playerName}</div>
        <div className="muted">
          {engine.sandbox
            ? 'Sandbox · the rival will not strike'
            : engine.mode === 'duel'
              ? `${hud.kills ? 'Rival down' : '1v1'} · combo ${engine.player.combo}`
              : `${hud.kills} felled · ${hud.alive} remain`}
        </div>
      </div>
      <div className="topright">
        <div>{engine.sandbox ? 'Sandbox' : engine.mode === 'duel' ? 'Duel Circle' : `Veil ${hud.zoneRadius.toFixed(0)}`}</div>
        <div className="muted">
          {Object.keys(hud.teamAlive).length <= 8 &&
            Object.entries(hud.teamAlive).map(([id, n]) => (
              <span key={id} style={{ color: teamLook(id).colors.primary, marginLeft: 8 }}>{n}</span>
            ))}
        </div>
      </div>
      {help && (
        <div className="help panel">
          <h4>How to play</h4>
          {engine.sandbox ? (
            <>
              <div><kbd>WASD</kbd> move · <kbd>Shift</kbd> run</div>
              <div><kbd>Space</kbd> jump · <kbd>Ctrl</kbd> duck · <kbd>Q</kbd> dodge</div>
              <div><kbd>1-4</kbd> spells · <kbd>Tab</kbd> next set · <kbd>LMB</kbd> cast · <kbd>F</kbd> bolt</div>
              <div><kbd>RMB</kbd> ward · <kbd>Esc</kbd> main menu</div>
              <div>Pad: Square jump · Cross dodge · Circle ward · R1 cast · hold R2 for slots</div>
            </>
          ) : engine.mode === 'duel' ? (
            <>
              <div><kbd>WASD</kbd> move · <kbd>Shift</kbd> run</div>
              <div><kbd>Space</kbd> jump · <kbd>Ctrl</kbd> duck</div>
              <div><kbd>1-3</kbd> switch spell · <kbd>LMB</kbd> cast</div>
              <div><kbd>RMB</kbd> Protego</div>
            </>
          ) : (
            <>
              <div><kbd>WASD</kbd> move · <kbd>Shift</kbd> run</div>
              <div><kbd>Space</kbd> jump · <kbd>Ctrl</kbd> duck · <kbd>Q</kbd> dodge</div>
              <div><kbd>1-4</kbd> spells · <kbd>Tab</kbd> next set · <kbd>LMB</kbd> cast · <kbd>F</kbd> bolt</div>
              <div><kbd>RMB</kbd> ward</div>
              <div><kbd>E</kbd> loot · <kbd>R</kbd> heal · <kbd>T</kbd> haste · <kbd>Y</kbd> cleanse · <kbd>U</kbd> spore</div>
              <div><kbd>G</kbd> trap · <kbd>V</kbd> Veilweave</div>
            </>
          )}
          <div><kbd>H</kbd> hide this</div>
          <button className="btn ghost" style={{ marginTop: 8, padding: '6px 10px' }} onClick={() => toggle(false)}>Close</button>
        </div>
      )}
      {hud.prompt && <div className="prompt">{hud.prompt}</div>}
      {hud.interact && <div className="interact">{hud.interact}</div>}
      <div className="crosshair" />
      <div className="hpbar"><i style={{ width: `${hpPct}%` }} /></div>
      <div className="stambar"><i style={{ width: `${stPct}%` }} /></div>
      <div className="spellbar">
        {hud.spells.map((s, i) => (
          <div
            key={`${hud.spellSet}-${i}-${s.id || 'empty'}`}
            className={`slot${i === hud.spellIndex ? ' active' : ''}${s.id ? '' : ' empty'}`}
            style={{ boxShadow: s.id ? `inset 0 0 12px ${s.color}` : undefined }}
          >
            <b>{i + 1}</b>
            {s.name ? s.name.split(' ')[0] : '—'}
            {s.cd > 0 && <div className="cd">{s.cd.toFixed(1)}</div>}
          </div>
        ))}
        {hud.spellSetCount > 1 && <div className="spell-set">Set {hud.spellSet + 1}</div>}
      </div>
      <div className="kitbar">
        <span>Atk {hud.ammo.attack}</span>
        <span>Ctl {hud.ammo.control}</span>
        <span>Mov {hud.ammo.movement}</span>
        <span>Heal {hud.supplies.heal}</span>
        <span>Trap {hud.supplies.snare + hud.supplies.blast}</span>
        {(hud.veilCd > 0 || hud.veilOn) && <span>Veil {hud.veilOn ? 'on' : `${hud.veilCd.toFixed(0)}s`} · V</span>}
      </div>
      <div className="toasts">
        {hud.toasts.map((t) => (
          <div key={t.id} className="toast">{t.text}</div>
        ))}
      </div>
      <div className="minimap">
        <Minimap engine={engine} />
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

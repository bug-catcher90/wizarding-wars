import { useEffect, useState } from 'react'
import { BRANCH_TALENTS, TALENT_BY_ID, type BranchTalent, type TalentBranch } from '../data/branches'
import { talentPointsOf } from '../data/talents'
import { sfx } from '../game/audio'
import { useGame } from '../state/store'
import { PromptBtn } from './HudChrome'

const NODES: { id: string; x: number; y: number }[] = [
  { id: 'elementalist', x: 50, y: 16 },
  { id: 'steady-hand', x: 50, y: 38 },
  { id: 'field-medic', x: 28, y: 58 },
  { id: 'escape-artist', x: 16, y: 82 },
  { id: 'rescuer', x: 72, y: 58 },
  { id: 'trapper', x: 84, y: 82 },
]

const NODE_AT = Object.fromEntries(NODES.map((n) => [n.id, n])) as Record<string, { x: number; y: number }>

/** Line from the earlier talent toward the later one. Roots get a short stem. */
const LINKS: { from: string | null; to: string }[] = [
  { from: null, to: 'steady-hand' },
  { from: 'steady-hand', to: 'elementalist' },
  { from: null, to: 'field-medic' },
  { from: 'field-medic', to: 'escape-artist' },
  { from: null, to: 'rescuer' },
  { from: 'rescuer', to: 'trapper' },
]

function linkEnds(from: string | null, to: string): [number, number, number, number] {
  const end = NODE_AT[to]
  if (!from) {
    const dx = end.x < 40 ? 8 : end.x > 60 ? -8 : 0
    const dy = end.y < 50 ? 10 : 12
    return [end.x + dx, end.y + dy, end.x + dx * 0.25, end.y + 6]
  }
  const start = NODE_AT[from]
  const dx = end.x - start.x
  const dy = end.y - start.y
  const len = Math.hypot(dx, dy) || 1
  const pad = 8
  return [start.x + (dx / len) * pad, start.y + (dy / len) * pad, end.x - (dx / len) * pad, end.y - (dy / len) * pad]
}

function TalentGlyph({ id }: { id: string }) {
  const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const }
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      {id === 'steady-hand' && <path {...p} d="M8 22c6-1 8-7 16-9M10 26c4 0 7-3 12-5" />}
      {id === 'elementalist' && <path {...p} d="M16 6l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" />}
      {id === 'field-medic' && <path {...p} d="M16 8v16M8 16h16" />}
      {id === 'escape-artist' && <path {...p} d="M8 22c8-2 8-10 16-12M12 26h12" />}
      {id === 'rescuer' && <path {...p} d="M8 20c4-8 12-8 16 0M12 22v4M20 22v4" />}
      {id === 'trapper' && <path {...p} d="M10 22l6-12 6 12M12 22h8" />}
    </svg>
  )
}

export function SkillsPage() {
  const level = useGame((s) => s.level)
  const picks = useGame((s) => s.talentPicks)
  const unlocked = useGame((s) => s.talents)
  const unlock = useGame((s) => s.unlockTalent)
  const refund = useGame((s) => s.refundTalent)
  const respec = useGame((s) => s.respecTalents)
  const setPhase = useGame((s) => s.setPhase)
  const [focus, setFocus] = useState<string>('steady-hand')
  const [notice, setNotice] = useState('')
  const points = talentPointsOf(level, unlocked)
  const talent = TALENT_BY_ID[focus]
  const leave = () => setPhase(useGame.getState().hub === 'lobby' ? 'lobby' : 'menu')

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') leave()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setPhase])

  const choose = (node: BranchTalent) => {
    setFocus(node.id)
    const selected = picks[node.branch] === node.id
    if (selected) {
      refund(node.branch)
      sfx.ui()
      setNotice('')
      return
    }
    if (level < node.level) {
      sfx.ui()
      setNotice('')
      return
    }
    if (unlock(node.id)) {
      sfx.confirm()
      setNotice('')
    } else {
      sfx.ui()
      setNotice('No talent points left.')
    }
  }

  return (
    <div className="app talent-page">
      <div className="talent-screen">
        {talent && (
          <aside className="talent-detail">
            <h2>{talent.name}</h2>
            <p className="effect">{talent.effect}</p>
            {level < talent.level && <p className="req">Level {talent.level}</p>}
            {notice && <p className="lg-note">{notice}</p>}
          </aside>
        )}
        <div className="talent-tree" aria-label="Talent tree">
          <svg className="talent-lines" viewBox="0 0 100 100">
            <defs>
              <marker id="talent-arrow-open" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
                <path d="M0 0 L7 3.5 L0 7 Z" fill="#e6c56a" />
              </marker>
              <marker id="talent-arrow-shut" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
                <path d="M0 0 L7 3.5 L0 7 Z" fill="#6a6258" />
              </marker>
            </defs>
            {LINKS.map((link) => {
              const dest = BRANCH_TALENTS.find((t) => t.id === link.to)!
              const open = level >= dest.level
              const [x1, y1, x2, y2] = linkEnds(link.from, link.to)
              return (
                <line
                  key={`${link.from ?? 'root'}-${link.to}`}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  className={open ? 'open' : 'shut'}
                  markerEnd={open ? 'url(#talent-arrow-open)' : 'url(#talent-arrow-shut)'}
                  vectorEffect="non-scaling-stroke"
                />
              )
            })}
          </svg>
          <span className="talent-branch" style={{ left: '50%', top: '4%' }}>Combat</span>
          <span className="talent-branch" style={{ left: '10%', top: '46%' }}>Survival</span>
          <span className="talent-branch" style={{ left: '90%', top: '46%' }}>Teamwork</span>
          {NODES.map((node) => {
            const def = BRANCH_TALENTS.find((t) => t.id === node.id)!
            const selected = picks[def.branch as TalentBranch] === def.id
            const locked = level < def.level
            return (
              <button
                key={node.id}
                type="button"
                className={`talent-node ${selected ? 'on' : 'idle'} ${locked ? 'locked' : 'ready'} ${focus === node.id ? 'focus' : ''}`}
                style={{ left: `${node.x}%`, top: `${node.y}%` }}
                aria-label={def.name}
                onMouseEnter={() => setFocus(def.id)}
                onFocus={() => setFocus(def.id)}
                onClick={() => choose(def)}
              >
                <TalentGlyph id={def.id} />
              </button>
            )
          })}
        </div>
        <div className="talent-points">
          <b>{points}</b>
          <span>Skill points available</span>
        </div>
        <div className="hud-back-row">
          <PromptBtn
            glyph="reset"
            onClick={() => {
              respec()
              sfx.ui()
              setNotice('All talents refunded.')
            }}
          >
            Refund
          </PromptBtn>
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
    </div>
  )
}

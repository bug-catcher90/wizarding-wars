import { useEffect, useState } from 'react'
import { BRANCH_TALENTS, TALENT_BY_ID, type BranchTalent, type TalentBranch } from '../data/branches'
import { talentPointsOf } from '../data/talents'
import { sfx } from '../game/audio'
import { useGame } from '../state/store'
import { PromptBtn } from './HudChrome'

const NODES: { id: string; x: number; y: number }[] = [
  { id: 'elementalist', x: 50, y: 12 },
  { id: 'steady-hand', x: 50, y: 30 },
  { id: 'field-medic', x: 26, y: 58 },
  { id: 'escape-artist', x: 14, y: 82 },
  { id: 'rescuer', x: 74, y: 58 },
  { id: 'trapper', x: 86, y: 82 },
]

const LINES: [number, number, number, number][] = [
  [50, 44, 50, 30],
  [50, 30, 50, 12],
  [50, 44, 26, 58],
  [26, 58, 14, 82],
  [50, 44, 74, 58],
  [74, 58, 86, 82],
]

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
      setNotice(`${node.name} refunded.`)
      return
    }
    if (level < node.level) {
      sfx.ui()
      setNotice(`Unlocks at level ${node.level}.`)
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
            <div className="tag">{talent.branch}</div>
            <h2>{talent.name}</h2>
            <p>{talent.effect}</p>
            <p>{picks[talent.branch] === talent.id ? 'Selected. Choose it again to refund.' : level < talent.level ? `Unlocks at level ${talent.level}.` : talent.starter ? 'Available.' : `Unlocks at level ${talent.level}.`}</p>
            {notice && <p className="lg-note">{notice}</p>}
          </aside>
        )}
        <div className="talent-tree" aria-label="Talent tree">
          <svg className="talent-lines" viewBox="0 0 100 100">
            {LINES.map(([x1, y1, x2, y2], i) => (
              <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} vectorEffect="non-scaling-stroke" />
            ))}
          </svg>
          <div className="talent-hub" style={{ left: '50%', top: '44%' }} aria-hidden="true" />
          <span className="talent-branch" style={{ left: '50%', top: '2%' }}>Combat</span>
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
                className={`talent-node ${selected ? 'on' : ''} ${locked ? 'locked' : ''} ${focus === node.id ? 'focus' : ''}`}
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

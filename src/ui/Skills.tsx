import { useEffect, useState } from 'react'
import { BRANCHES, BRANCH_TALENTS, TALENT_BY_ID, type TalentBranch } from '../data/branches'
import { talentPointsOf } from '../data/talents'
import { sfx } from '../game/audio'
import { useGame } from '../state/store'
import { HudBack, HudBtn } from './HudChrome'
import { Stage } from './Lobby'
import { ProfileMark } from './ProfileMark'

export function SkillsPage() {
  const level = useGame((s) => s.level)
  const picks = useGame((s) => s.talentPicks)
  const unlocked = useGame((s) => s.talents)
  const unlock = useGame((s) => s.unlockTalent)
  const refund = useGame((s) => s.refundTalent)
  const respec = useGame((s) => s.respecTalents)
  const setPhase = useGame((s) => s.setPhase)
  const [notice, setNotice] = useState('')
  const points = talentPointsOf(level, unlocked)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') setPhase(useGame.getState().hub === 'lobby' ? 'lobby' : 'menu')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setPhase])

  const choose = (id: string) => {
    if (unlock(id)) {
      sfx.confirm()
      setNotice('')
    } else {
      sfx.ui()
      const talent = TALENT_BY_ID[id]
      setNotice(level < (talent?.level ?? 99) ? `Unlocks at level ${talent?.level}.` : 'That talent is not available.')
    }
  }

  return (
    <Stage>
      <div className="skills">
        <header className="skills-top">
          <ProfileMark />
          <p className="skills-note">
            {points} point{points === 1 ? '' : 's'} left. One talent per branch. Refunds are free outside a match.
          </p>
        </header>
        {notice && <p className="lg-note">{notice}</p>}
        <div className="skills-board">
          {BRANCHES.map((branch) => (
            <div key={branch.id} className="skills-tree">
              <h3>{branch.name}</h3>
              <p>{branch.blurb}</p>
              {BRANCH_TALENTS.filter((t) => t.branch === branch.id).map((talent) => {
                const selected = picks[branch.id] === talent.id
                const locked = level < talent.level
                return (
                  <button
                    key={talent.id}
                    className={`talent-card ${selected ? 'equipped' : ''} ${locked ? 'locked' : ''}`}
                    onClick={() => choose(talent.id)}
                  >
                    <b>
                      {talent.name}
                      <i>{selected ? 'Selected' : locked ? `Level ${talent.level}` : talent.starter ? 'Available' : `Unlocks at ${talent.level}`}</i>
                    </b>
                    <span>{talent.effect}</span>
                  </button>
                )
              })}
              <button
                className="btn ghost"
                onClick={() => {
                  refund(branch.id as TalentBranch)
                  sfx.ui()
                }}
              >
                Refund {branch.name}
              </button>
            </div>
          ))}
        </div>
        <HudBack>
          <HudBtn
            kind="ghost"
            onClick={() => {
              respec()
              sfx.ui()
            }}
          >
            Refund all
          </HudBtn>
          <HudBtn onClick={() => setPhase(useGame.getState().hub === 'lobby' ? 'lobby' : 'menu')}>Back</HudBtn>
        </HudBack>
      </div>
    </Stage>
  )
}

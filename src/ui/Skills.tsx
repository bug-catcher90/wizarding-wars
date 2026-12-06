import { useEffect, useMemo, useState } from 'react'
import {
  TALENT_CATEGORIES,
  TALENT_BY_ID,
  TALENTS_BY_CATEGORY,
  canUnlock,
  talentPointsOf,
  xpToNext,
  type Talent,
  type TalentCategoryId,
} from '../data/talents'
import { sfx } from '../game/audio'
import { useGame } from '../state/store'
import { Stage } from './Lobby'

export function SkillsPage() {
  const level = useGame((s) => s.level)
  const xp = useGame((s) => s.xp)
  const name = useGame((s) => s.playerName)
  const unlocked = useGame((s) => s.talents)
  const unlock = useGame((s) => s.unlockTalent)
  const respec = useGame((s) => s.respecTalents)
  const setPhase = useGame((s) => s.setPhase)
  const [cat, setCat] = useState<TalentCategoryId>('duelcraft')
  const [hover, setHover] = useState<string | null>(null)
  const points = talentPointsOf(level, unlocked)
  const category = TALENT_CATEGORIES.find((c) => c.id === cat)!
  const talent = hover ? TALENT_BY_ID[hover] : null
  const trees = category.trees
  const byTree = useMemo(() => {
    const list = TALENTS_BY_CATEGORY[cat]
    const out: Record<string, Talent[]> = {}
    for (const t of list) (out[t.tree] ??= []).push(t)
    for (const id of Object.keys(out)) out[id].sort((a, b) => a.row - b.row)
    return out
  }, [cat])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') setPhase('menu')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setPhase])

  const tryUnlock = (id: string) => {
    if (unlock(id)) sfx.confirm()
    else sfx.ui()
  }

  return (
    <Stage>
      <div className="skills">
        <header className="skills-top">
          <div className="lg-identity">
            <div className="lg-level">
              <span>Year</span>
              <b>{String(level).padStart(2, '0')}</b>
            </div>
            <div>
              <h1>{name}</h1>
              <p className="lg-gold">
                {points} talent {points === 1 ? 'point' : 'points'} · {xp} / {xpToNext(level)} to the next year
              </p>
            </div>
          </div>
          <p className="skills-note">Talents are recorded on this profile. They do not yet change a match.</p>
        </header>

        <nav className="skills-cats">
          {TALENT_CATEGORIES.map((c) => (
            <button
              key={c.id}
              className={`skills-cat ${cat === c.id ? 'on' : ''}`}
              onClick={() => {
                sfx.ui()
                setCat(c.id)
                setHover(null)
              }}
            >
              {c.name}
            </button>
          ))}
        </nav>

        <div className="skills-board">
          {trees.map((tree) => (
            <div key={tree.id} className="skills-tree">
              <h3>{tree.name}</h3>
              <p>{tree.blurb}</p>
              <ol>
                {(byTree[tree.id] ?? []).map((node, i, all) => {
                  const owned = !!unlocked[node.id]
                  const open = canUnlock(node, level, unlocked, points)
                  return (
                    <li key={node.id}>
                      {i > 0 && <i className={`skills-line ${unlocked[all[i - 1].id] ? 'on' : ''}`} />}
                      <button
                        className={`skills-node ${owned ? 'owned' : ''} ${open ? 'open' : ''} ${hover === node.id ? 'hot' : ''}`}
                        onMouseEnter={() => setHover(node.id)}
                        onFocus={() => setHover(node.id)}
                        onClick={() => {
                          setHover(node.id)
                          if (open) tryUnlock(node.id)
                        }}
                      >
                        <b>{node.name}</b>
                        <span>Year {node.level}</span>
                      </button>
                    </li>
                  )
                })}
              </ol>
            </div>
          ))}
        </div>

        <aside className="skills-detail">
          {talent ? (
            <>
              <div className="tag">{trees.find((t) => t.id === talent.tree)?.name}</div>
              <h2>{talent.name}</h2>
              <p>{talent.blurb}</p>
              <ul>
                <li>
                  <span>Year</span>
                  <b>{talent.level}</b>
                </li>
                <li>
                  <span>Requires</span>
                  <b>{talent.requires.map((id) => TALENT_BY_ID[id]?.name).join(', ') || '—'}</b>
                </li>
              </ul>
              {unlocked[talent.id] ? (
                <p className="lg-gold">Unlocked.</p>
              ) : (
                <button
                  className="btn primary"
                  disabled={!canUnlock(talent, level, unlocked, points)}
                  onClick={() => tryUnlock(talent.id)}
                >
                  Unlock · 1 point
                </button>
              )}
            </>
          ) : (
            <>
              <div className="tag">{category.name}</div>
              <h2>{category.name}</h2>
              <p>{category.blurb}</p>
              <p className="muted">Hover a talent. Unlock it if you have a point and the year it asks for.</p>
            </>
          )}
        </aside>

        <footer className="skills-foot">
          <button
            className="btn ghost"
            onClick={() => {
              sfx.ui()
              respec()
            }}
          >
            Respec
          </button>
          <button className="btn" onClick={() => setPhase('menu')}>
            Back
          </button>
        </footer>
      </div>
    </Stage>
  )
}

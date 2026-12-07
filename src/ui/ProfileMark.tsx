import { useId } from 'react'
import { talentPointsOf, xpToNext } from '../data/talents'
import { useGame } from '../state/store'
import { StatIcon } from './HudChrome'

const HEX = 'M32 3.5 L55 16.5 L55 47.5 L32 60.5 L9 47.5 L9 16.5 Z'

/** Hogwarts Legacy-style level badge: hex fill is XP inside this level. */
export function LevelMark({ level, xp }: { level: number; xp: number }) {
  const need = xpToNext(level)
  const t = Math.min(1, xp / Math.max(1, need))
  const clip = `level-hex-${useId().replace(/:/g, '')}`
  return (
    <div className="level-wrap" title={`${xp} / ${need}`}>
      <span className="level-kicker">Level</span>
      <div className="level-mark">
        <svg viewBox="0 0 64 64" aria-hidden="true">
          <defs>
            <clipPath id={clip}>
              <path d={HEX} />
            </clipPath>
          </defs>
          <path className="level-track" d={HEX} />
          <g clipPath={`url(#${clip})`}>
            <rect className="level-fill-rect" x="0" y={64 - 64 * t} width="64" height={64 * t} />
          </g>
          <path className="level-edge" d={HEX} />
        </svg>
        <b>{level}</b>
      </div>
    </div>
  )
}

export function ProfileMark({ editable }: { editable?: boolean }) {
  const name = useGame((s) => s.playerName)
  const setName = useGame((s) => s.setName)
  const level = useGame((s) => s.level)
  const xp = useGame((s) => s.xp)
  const gold = useGame((s) => s.gold)
  const boxes = useGame((s) => s.boxes)
  const talents = useGame((s) => s.talents)
  const points = talentPointsOf(level, talents)
  return (
    <div className="profile-mark">
      <LevelMark level={level} xp={xp} />
      <div>
        {editable ? (
          <input
            className="ap-name"
            value={name}
            maxLength={18}
            placeholder="Name"
            aria-label="Name"
            onChange={(e) => setName(e.target.value)}
          />
        ) : (
          <h1>{name.trim() || 'Name'}</h1>
        )}
        <p className="lg-gold-row">
          <StatIcon kind="gold" />
          {gold.toLocaleString()}
        </p>
        <p className="lg-gold">
          {points} talent {points === 1 ? 'point' : 'points'} · {boxes} {boxes === 1 ? 'box' : 'boxes'}
        </p>
      </div>
    </div>
  )
}

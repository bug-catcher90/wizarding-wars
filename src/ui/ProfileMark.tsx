import { talentPointsOf, xpToNext } from '../data/talents'
import { useGame } from '../state/store'

/** Hogwarts Legacy-style level ring: the gold fill is XP inside this level. */
export function LevelMark({ level, xp }: { level: number; xp: number }) {
  const need = xpToNext(level)
  const t = Math.min(1, xp / Math.max(1, need))
  const r = 26
  const c = 2 * Math.PI * r
  return (
    <div className="level-mark" title={`${xp} / ${need}`}>
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <circle className="level-track" cx="32" cy="32" r={r} />
        <circle
          className="level-fill"
          cx="32"
          cy="32"
          r={r}
          strokeDasharray={c}
          strokeDashoffset={c * (1 - t)}
          transform="rotate(-90 32 32)"
        />
      </svg>
      <b>{level}</b>
    </div>
  )
}

export function ProfileMark({ editable }: { editable?: boolean }) {
  const name = useGame((s) => s.playerName)
  const setName = useGame((s) => s.setName)
  const level = useGame((s) => s.level)
  const xp = useGame((s) => s.xp)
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
        <p className="lg-gold">
          {points} talent {points === 1 ? 'point' : 'points'}
        </p>
      </div>
    </div>
  )
}

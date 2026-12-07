import { xpToNext } from '../data/balance'
import { TALENT_BY_ID } from '../data/branches'
import { TEAM_BY_ID } from '../data/teams'
import { useGame } from '../state/store'
import { HudBack, HudBtn } from './HudChrome'
import { Stage } from './Lobby'
import { RewardsPage } from './Rewards'

const PLACE = ['', 'First', 'Second', 'Third', 'Fourth']

export function Results() {
  const result = useGame((s) => s.matchResult)
  const again = useGame((s) => s.playAgain)
  const setPhase = useGame((s) => s.setPhase)
  const level = useGame((s) => s.level)
  const xp = useGame((s) => s.xp)
  const team = result ? TEAM_BY_ID[result.teamId] : null
  const talent = result?.unlockedTalent ? TALENT_BY_ID[result.unlockedTalent] : null
  return (
    <Stage>
      <div className="overlay results-layout">
        <div className="filigree sort-stage">
          <p className="kicker">Wizarding Wars</p>
          <h1 className="title" style={{ fontSize: 48 }}>{result?.title ?? 'The veil stills'}</h1>
          <p className="subtitle">{result?.detail}</p>
          {team && <p style={{ color: team.colors.secondary }}>{team.name}</p>}
          <ul className="result-list">
            <li>Placement {PLACE[result?.placed ?? 0] ?? result?.placed}</li>
            <li>Eliminations {result?.kills ?? 0}</li>
            <li>Assists {result?.assists ?? 0}</li>
            <li>Revives {result?.revives ?? 0}</li>
            <li>Experience +{result?.xpGained ?? 0}</li>
            <li>
              Level {level} · {xp} / {xpToNext(level)}
            </li>
            <li>Currency +{result?.goldGained ?? 0}</li>
            <li>Boxes +{result?.boxesGained ?? 0}</li>
            {result?.unlockedGearTier ? <li>Gear tier {result.unlockedGearTier} can now be worn</li> : null}
            {talent ? <li>Talent unlocked: {talent.name}</li> : null}
            {result?.cosmetic ? <li>Cosmetic unlocked: Gilded hair</li> : null}
          </ul>
        </div>
        <RewardsPage embedded result={result} />
        <HudBack>
          <HudBtn onClick={again}>Play again</HudBtn>
          <HudBtn
            kind="ghost"
            onClick={() => {
              setPhase('menu')
            }}
          >
            Main menu
          </HudBtn>
        </HudBack>
      </div>
    </Stage>
  )
}

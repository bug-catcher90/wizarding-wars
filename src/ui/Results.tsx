import { TEAM_BY_ID } from '../data/teams'
import { useGame } from '../state/store'
import { Stage } from './Lobby'

export function Results() {
  const result = useGame((s) => s.matchResult)
  const again = useGame((s) => s.playAgain)
  const team = result ? TEAM_BY_ID[result.teamId] : null
  return (
    <Stage>
      <div className="overlay">
        <div className="filigree sort-stage">
          <p className="kicker">Wizarding Wars</p>
          <h1 className="title" style={{ fontSize: 48 }}>{result?.title ?? 'The veil stills'}</h1>
          <p className="subtitle">{result?.detail}</p>
          {team && <p style={{ color: team.colors.secondary }}>{team.name} · {result?.kills} rivals felled</p>}
          {result?.xpGained != null && <p className="lg-gold">+{result.xpGained} experience</p>}
          <div className="row">
            <button className="btn primary" onClick={again}>Return to the Conservatory</button>
          </div>
        </div>
      </div>
    </Stage>
  )
}

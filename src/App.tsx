import { useGame } from './state/store'
import { CharacterSelect, GameSelect, ServerSelect, TeamSorting, TitleScreen } from './ui/Lobby'
import { Results } from './ui/Results'
import { GameCanvas } from './game/GameCanvas'

export default function App() {
  const phase = useGame((s) => s.phase)
  if (phase === 'title') return <TitleScreen />
  if (phase === 'gameSelect') return <GameSelect />
  if (phase === 'serverSelect') return <ServerSelect />
  if (phase === 'characterSelect') return <CharacterSelect />
  if (phase === 'teamSorting') return <TeamSorting />
  if (phase === 'match') return <GameCanvas />
  return <Results />
}

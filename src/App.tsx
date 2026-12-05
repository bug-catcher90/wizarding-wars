import { useEffect } from 'react'
import { useGame } from './state/store'
import { CharacterSelect, GameSelect, ServerSelect, TeamSorting, TitleScreen } from './ui/Lobby'
import { LookingGlass } from './ui/LookingGlass'
import { Results } from './ui/Results'
import { GameCanvas } from './game/GameCanvas'

export default function App() {
  useEffect(() => {
    const applyHash = () => {
      const hash = window.location.hash.replace('#', '')
      const store = useGame.getState()
      if (hash === 'frost' || hash === 'duel-frost') store.selectArchetype('frost-binder')
      if (hash === 'duel' || hash === 'duel-frost') {
        store.selectGame('duel-circle')
        store.selectServer('duel-yard')
        if (hash === 'duel-frost') store.selectArchetype('frost-binder')
        else store.selectArchetype('cinder-warden')
        store.startMatch()
        return
      }
      if (hash === 'wardrobe' || hash === 'looking-glass' || hash === 'character-studio') {
        store.openLookingGlass()
        return
      }
      if (hash === 'cinder' || hash === 'frost' || hash === 'match') {
        if (hash === 'frost') store.selectArchetype('frost-binder')
        else store.selectArchetype('cinder-warden')
        store.beginSorting()
        store.finishSorting()
        store.startMatch()
      }
    }
    applyHash()
    window.addEventListener('hashchange', applyHash)
    return () => window.removeEventListener('hashchange', applyHash)
  }, [])
  const phase = useGame((s) => s.phase)
  const selectedGame = useGame((s) => s.selectedGame)
  const selectedArchetype = useGame((s) => s.selectedArchetype)
  if (phase === 'title') return <TitleScreen />
  if (phase === 'lookingGlass') return <LookingGlass />
  if (phase === 'gameSelect') return <GameSelect />
  if (phase === 'serverSelect') return <ServerSelect />
  if (phase === 'characterSelect') return <CharacterSelect />
  if (phase === 'teamSorting') return <TeamSorting />
  if (phase === 'match') return <GameCanvas key={`${selectedGame}-${selectedArchetype}`} />
  return <Results />
}

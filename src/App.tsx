import { useEffect } from 'react'
import { startPadWatch } from './game/pads'
import { tickQueue, useGame } from './state/store'
import { PadMenu } from './ui/PadMenu'
import { AppearancePage } from './ui/Appearance'
import { GameSelect, MainMenu, TitleScreen, WarLobby } from './ui/Lobby'
import { RewardsPage } from './ui/Rewards'
import { LookingGlass } from './ui/LookingGlass'
import { Results } from './ui/Results'
import { SettingsPage } from './ui/SettingsPage'
import { SkillsPage } from './ui/Skills'
import { SpellsPage } from './ui/Spells'
import { GameCanvas } from './game/GameCanvas'

const MENU_HASH: Record<string, 'menu' | 'appearance' | 'gear' | 'spells' | 'skills' | 'settings' | 'rewards' | 'lobby'> = {
  menu: 'menu',
  appearance: 'appearance',
  gear: 'gear',
  spells: 'spells',
  skills: 'skills',
  talents: 'skills',
  rewards: 'rewards',
  lobby: 'lobby',
  settings: 'settings',
  wardrobe: 'gear',
  'looking-glass': 'gear',
  'character-studio': 'gear',
}

export default function App() {
  useEffect(() => {
    const applyHash = () => {
      const hash = window.location.hash.replace('#', '')
      const store = useGame.getState()
      if (hash === 'frost' || hash === 'duel-frost') store.selectArchetype('frost-binder')
      if (hash === 'duel' || hash === 'duel-frost') {
        store.selectGame('solos')
        store.selectServer('practice')
        if (hash === 'duel-frost') store.selectArchetype('frost-binder')
        else store.selectArchetype('cinder-warden')
        store.startMatch()
        return
      }
      if (MENU_HASH[hash]) {
        store.setPhase(MENU_HASH[hash])
        return
      }
      if (hash === 'sandbox') {
        store.startSandbox()
        return
      }
      if (hash === 'cinder' || hash === 'frost' || hash === 'match' || hash === 'overview' || hash.startsWith('inspect-')) {
        if (hash === 'frost') store.selectArchetype('frost-binder')
        else store.selectArchetype('cinder-warden')
        store.selectGame('squads')
        store.startMatch()
      }
    }
    applyHash()
    window.addEventListener('hashchange', applyHash)
    return () => window.removeEventListener('hashchange', applyHash)
  }, [])
  useEffect(() => {
    startPadWatch()
    const id = window.setInterval(() => tickQueue(), 250)
    return () => window.clearInterval(id)
  }, [])
  const phase = useGame((s) => s.phase)
  const selectedGame = useGame((s) => s.selectedGame)
  const selectedArchetype = useGame((s) => s.selectedArchetype)
  const matchPlayers = useGame((s) => s.matchPlayers)
  const screen = (() => {
  if (phase === 'title') return <TitleScreen />
  if (phase === 'menu') return <MainMenu />
  if (phase === 'appearance') return <AppearancePage />
  if (phase === 'gear' || phase === 'lookingGlass') return <LookingGlass />
  if (phase === 'spells') return <SpellsPage />
  if (phase === 'skills') return <SkillsPage />
  if (phase === 'rewards') return <RewardsPage />
  if (phase === 'lobby') return <WarLobby />
  if (phase === 'settings') return <SettingsPage />
  if (phase === 'gameSelect' || phase === 'serverSelect' || phase === 'characterSelect' || phase === 'teamSorting') {
    return <GameSelect />
  }
  if (phase === 'match') return <GameCanvas key={`${selectedGame}-${selectedArchetype}-${matchPlayers}`} />
  return <Results />
  })()
  return (
    <>
      {screen}
      <PadMenu />
    </>
  )
}

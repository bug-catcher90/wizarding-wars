import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { Suspense } from 'react'
import { TEAM_BY_ID } from '../data/teams'
import { Atmosphere } from '../game/scene/Castle'
import { useGame } from '../state/store'

export function Results() {
  const result = useGame((s) => s.matchResult)
  const again = useGame((s) => s.playAgain)
  const team = result ? TEAM_BY_ID[result.teamId] : null
  return (
    <div className="app">
      <div className="bg-3d">
        <Canvas camera={{ position: [22, 9, 28], fov: 38 }} shadows>
          <Suspense fallback={null}>
            <Atmosphere />
            <OrbitControls autoRotate autoRotateSpeed={0.35} enablePan={false} enableZoom={false} target={[0, 3.2, 0]} />
          </Suspense>
        </Canvas>
      </div>
      <div className="vignette" />
      <div className="overlay">
        <div className="filigree sort-stage">
          <p className="kicker">Wizarding Wars</p>
          <h1 className="title" style={{ fontSize: 48 }}>{result?.title ?? 'The veil stills'}</h1>
          <p className="subtitle">{result?.detail}</p>
          {team && <p style={{ color: team.colors.secondary }}>{team.name} · {result?.kills} rivals felled</p>}
          <div className="row">
            <button className="btn primary" onClick={again}>Return to the gates</button>
          </div>
        </div>
      </div>
    </div>
  )
}

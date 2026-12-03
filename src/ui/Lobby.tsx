import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { Suspense, useEffect, type ReactNode } from 'react'
import { ARCHETYPES, PLAYABLE_IDS } from '../data/archetypes'
import { GAME_MODES, SERVERS } from '../data/servers'
import { SPELL_BY_ID } from '../data/spells'
import { TEAMS, TEAM_BY_ID } from '../data/teams'
import { Atmosphere } from '../game/scene/Castle'
import { sfx, unlockAudio } from '../game/audio'
import { useGame } from '../state/store'

function Stage({ children }: { children: ReactNode }) {
  return (
    <div className="app">
      <div className="bg-3d">
        <Canvas camera={{ position: [30, 13, 38], fov: 38 }} dpr={[1, 1.5]} shadows>
          <Suspense fallback={null}>
            <Atmosphere />
            <OrbitControls enablePan={false} enableZoom={false} autoRotate autoRotateSpeed={0.18} target={[0, 7.4, 0]} />
          </Suspense>
        </Canvas>
      </div>
      <div className="vignette" />
      {children}
    </div>
  )
}

export function TitleScreen() {
  const setPhase = useGame((s) => s.setPhase)
  const openLookingGlass = useGame((s) => s.openLookingGlass)
  const name = useGame((s) => s.playerName)
  const setName = useGame((s) => s.setName)
  return (
    <Stage>
      <div className="overlay">
        <div className="filigree">
          <p className="kicker">Aetherhold Conservatory</p>
          <h1 className="title">Wizarding Wars</h1>
          <p className="subtitle">Four wings. One collapsing veil. Last house standing.</p>
          <div className="ornament">Wardfall demo</div>
          <div className="name-row">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={18}
              aria-label="Student name"
            />
          </div>
          <div className="row">
            <button
              className="btn primary"
              onClick={() => {
                unlockAudio()
                sfx.confirm()
                setPhase('gameSelect')
              }}
            >
              Enter the Conservatory
            </button>
            <button
              className="btn"
              onClick={() => {
                unlockAudio()
                sfx.ui()
                openLookingGlass()
              }}
            >
              Looking-glass
            </button>
          </div>
        </div>
      </div>
    </Stage>
  )
}

export function GameSelect() {
  const selected = useGame((s) => s.selectedGame)
  const select = useGame((s) => s.selectGame)
  const setPhase = useGame((s) => s.setPhase)
  return (
    <Stage>
      <div className="overlay" style={{ justifyContent: 'flex-start', paddingTop: 48 }}>
        <div className="nav">
          <button className="btn ghost" onClick={() => setPhase('title')}>Back</button>
          <h2>Select a contest</h2>
          <span className="muted">Wizarding Wars</span>
        </div>
        <div className="grid modes">
          {GAME_MODES.map((m) => (
            <button
              key={m.id}
              className={`card ${selected === m.id ? 'selected' : ''} ${m.locked ? 'locked' : ''}`}
              disabled={m.locked}
              onClick={() => {
                sfx.ui()
                select(m.id)
              }}
            >
              <div className="tag">{m.tag}</div>
              <h3>{m.name}</h3>
              <p>{m.description}</p>
            </button>
          ))}
        </div>
        <div className="row">
          <button
            className="btn primary"
            onClick={() => {
              sfx.confirm()
              if (selected === 'duel-circle') setPhase('characterSelect')
              else setPhase('serverSelect')
            }}
          >
            Continue
          </button>
        </div>
      </div>
    </Stage>
  )
}

export function ServerSelect() {
  const selected = useGame((s) => s.selectedServer)
  const select = useGame((s) => s.selectServer)
  const setPhase = useGame((s) => s.setPhase)
  return (
    <Stage>
      <div className="overlay" style={{ justifyContent: 'flex-start', paddingTop: 48 }}>
        <div className="nav">
          <button className="btn ghost" onClick={() => setPhase('gameSelect')}>Back</button>
          <h2>Choose a ring</h2>
          <span className="muted">Client-hosted · bots fill empty desks</span>
        </div>
        <div className="servers">
          {SERVERS.map((s) => (
            <button
              key={s.id}
              className={`server ${selected === s.id ? 'selected' : ''}`}
              onClick={() => {
                sfx.ui()
                select(s.id)
              }}
            >
              <span className="name">{s.name}</span>
              <span className="muted">{s.region}</span>
              <span className="ping">{s.ping} ms</span>
              <span>{s.listedPlayers}/{s.maxPlayers}</span>
              <span className="muted">{s.flavor}</span>
            </button>
          ))}
        </div>
        <div className="row">
          <button
            className="btn primary"
            onClick={() => {
              sfx.confirm()
              setPhase('characterSelect')
            }}
          >
            Join ring
          </button>
        </div>
      </div>
    </Stage>
  )
}

function Stat({ label, v }: { label: string; v: number }) {
  return (
    <div className="bar">
      <span>{label}</span>
      <i><span className="fill" style={{ width: `${v}%` }} /></i>
    </div>
  )
}

export function CharacterSelect() {
  const selected = useGame((s) => s.selectedArchetype)
  const select = useGame((s) => s.selectArchetype)
  const begin = useGame((s) => s.beginSorting)
  const start = useGame((s) => s.startMatch)
  const duel = useGame((s) => s.selectedGame) === 'duel-circle'
  const setPhase = useGame((s) => s.setPhase)
  return (
    <Stage>
      <div className="overlay" style={{ justifyContent: 'flex-start', paddingTop: 36, overflow: 'auto' }}>
        <div className="nav">
          <button className="btn ghost" onClick={() => setPhase(duel ? 'gameSelect' : 'serverSelect')}>Back</button>
          <h2>Choose an archetype</h2>
          <span className="muted">
            {duel ? 'You take one. The CPU takes the other.' : 'Two finished loadouts this showing'}
          </span>
        </div>
        <div className="grid chars">
          {ARCHETYPES.map((a) => (
            <button
              key={a.id}
              className={`card ${selected === a.id ? 'selected' : ''} ${a.playable ? '' : 'locked'}`}
              disabled={!a.playable}
              onClick={() => {
                if (!a.playable) return
                sfx.ui()
                select(a.id)
              }}
            >
              <span className="swatch" style={{ background: a.accent }} />
              <div className="portrait" style={{ background: `linear-gradient(120deg, ${a.cloak}, #120c14)` }}>
                <div className="orb" style={{ background: a.accent, color: a.accent }} />
              </div>
              <div className="tag">{a.playable ? a.title : 'Sealed this showing'}</div>
              <h3>{a.name}</h3>
              <p>{a.playable ? a.blurb : 'Held back so Cinder Warden and Frost Binder can be finished to cinematic fidelity.'}</p>
              <div className="bars">
                <Stat label="Damage" v={a.stats.damage} />
                <Stat label="Defense" v={a.stats.defense} />
                <Stat label="Recovery" v={a.stats.recovery} />
                <Stat label="Control" v={a.stats.control} />
              </div>
              <div className="spells">
                {a.spells.map((id) => (
                  <span key={id} className="chip">{SPELL_BY_ID[id].name}</span>
                ))}
              </div>
            </button>
          ))}
        </div>
        <div className="row">
          <button
            className="btn primary"
            disabled={!PLAYABLE_IDS.includes(selected)}
            onClick={() => {
              if (duel) {
                sfx.confirm()
                start()
              } else {
                sfx.sort()
                begin()
              }
            }}
          >
            {duel ? 'Enter the Circle' : 'Step to the Wardstone'}
          </button>
        </div>
      </div>
    </Stage>
  )
}

export function TeamSorting() {
  const teamId = useGame((s) => s.assignedTeam)
  const done = useGame((s) => s.sortingDone)
  const finish = useGame((s) => s.finishSorting)
  const start = useGame((s) => s.startMatch)
  const team = TEAM_BY_ID[teamId]
  const arch = useGame((s) => s.selectedArchetype)

  useEffect(() => {
    const id = window.setTimeout(() => finish(), 2800)
    return () => window.clearTimeout(id)
  }, [finish])

  return (
    <Stage>
      <div className="overlay">
        <div className="filigree sort-stage">
          <p className="kicker">The Wardstone considers you</p>
          <h1 className="title" style={{ fontSize: 42 }}>Sorting</h1>
          <div className="stone" style={{ ['--glow' as string]: team.colors.primary }} />
          {done ? (
            <>
              <div className="house-banner">
                <div className="crest" style={{ background: `linear-gradient(180deg, ${team.colors.primary}, ${team.colors.cloth})` }} />
                <div>
                  <div className="tag" style={{ color: team.colors.secondary }}>Your wing</div>
                  <h3 style={{ fontFamily: 'var(--cinzel)', margin: 0 }}>{team.name}</h3>
                  <p className="muted">{team.epithet} · {team.dorm}</p>
                </div>
              </div>
              <p style={{ marginTop: 16 }}>{team.lore} Bots fill the other desks so the ring of sixteen can open.</p>
              <p className="muted">You walk as {ARCHETYPES.find((a) => a.id === arch)?.name}.</p>
              <div className="roster">
                {TEAMS.map((t) => (
                  <span key={t.id} className="chip">
                    {t.name}
                    <i className="pip" style={{ background: t.colors.primary }} />
                    4
                  </span>
                ))}
              </div>
              <div className="row">
                <button
                  className="btn primary"
                  onClick={() => {
                    sfx.confirm()
                    start()
                  }}
                >
                  Proceed to {team.dorm}
                </button>
              </div>
            </>
          ) : (
            <p className="subtitle">Candlelight crawls the stone. Four banners wait.</p>
          )}
        </div>
      </div>
    </Stage>
  )
}

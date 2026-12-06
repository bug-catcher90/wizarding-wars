import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AnimationMixer, Group } from 'three'
import { appearanceFor } from '../../data/appearance'
import { ARCHETYPE_BY_ID } from '../../data/archetypes'
import { TEAM_BY_ID } from '../../data/teams'
import type { Actor, GameEngine } from '../engine'
import {
  FULL_GEAR,
  applyAppearance,
  applyStudioPose,
  cloneCharacter,
  genderScale,
  loadCharacterKit,
  locoClip,
  makeActions,
  setClothing,
  spellClipFor,
  syncCharacter,
  tintWardrobe,
  type CharacterKit,
  type PlayerState,
} from './characterPlayer'
import { measureStandingHeight } from './mixamoRig'
import { useGame } from '../../state/store'

export function WizardRig({ actor, engine }: { actor: Actor; engine: GameEngine }) {
  const arch = ARCHETYPE_BY_ID[actor.archetypeId]
  const team = TEAM_BY_ID[actor.teamId]
  const group = useRef<Group>(null)
  const body = useRef<Group>(null)
  const cloak = actor.isPlayer ? arch.cloak : team.colors.cloth
  const [kit, setKit] = useState<CharacterKit | null>(null)

  useEffect(() => {
    let live = true
    loadCharacterKit()
      .then((next) => {
        if (live) setKit(next)
      })
      .catch((err) => console.error('[wizard-kit]', err))
    return () => {
      live = false
    }
  }, [])

  // The player wears the look from the Appearance page; every rival has their own.
  const mine = useGame((s) => s.appearance)
  const look = useMemo(() => (actor.isPlayer ? mine : appearanceFor(`${actor.id}-${actor.name}`)), [actor.isPlayer, actor.id, actor.name, mine])

  const rig = useMemo(() => {
    if (!kit) return null
    const cloned = cloneCharacter(kit, { hair: look.hair })
    // Full uniform in the field for now; the hat is the archetype's, the house
    // shows in the robe cloth and its lining. Appearance (sex, skin, hair, eyes)
    // is the player's. Saved Gear is not yet what you wear in war.
    setClothing(cloned, kit.wardrobe, { ...FULL_GEAR, headwear: !!arch.hat, facewear: false })
    tintWardrobe(cloned, kit.wardrobe, { robe: cloak, accent: team.colors.secondary })
    cloned.updateMatrixWorld(true)
    const dim = measureStandingHeight(cloned)
    return { cloned, fit: genderScale(kit.wardrobe, look.gender), minY: dim.minY }
  }, [kit, arch.id, arch.hat, cloak, team.colors.secondary, look])

  const mixer = useMemo(() => (rig && kit ? new AnimationMixer(rig.cloned) : null), [rig, kit])
  const actions = useMemo(
    () => (rig && kit && mixer ? makeActions(mixer, kit, rig.cloned) : null),
    [rig, kit, mixer],
  )
  const current = useRef<PlayerState>({ body: '', spell: null })

  useLayoutEffect(() => {
    if (rig && kit && actions) void applyAppearance(rig.cloned, kit.wardrobe, look)
  }, [rig, kit, actions, look])

  useLayoutEffect(() => {
    current.current = { body: '', spell: null }
    if (mixer && actions) syncCharacter(actions, current.current, 'idle', null, 0)
  }, [mixer, actions])

  useFrame((_, dt) => {
    const g = group.current
    const b = body.current
    if (!g || !rig || !mixer || !actions) return
    g.visible = actor.alive || actor.action === 'dead'
    mixer.update(dt)
    const want = locoClip(actor, engine.time)
    const spell = spellClipFor(actor)
    syncCharacter(actions, current.current, want, spell)
    const stance = actor.ducking ? 'crouch' : actor.speed > 0.6 ? 'walk' : 'stand'
    const spellDur = Math.max(0.05, actor.actionUntil - actor.actionStart)
    const t = spell ? Math.min(1, (engine.time - actor.actionStart) / spellDur) : 0
    applyStudioPose(rig.cloned, want, spell, t, stance)

    const flopX = b?.rotation.x ?? 0
    const flopY = b?.position.y ?? 0
    g.position.set(actor.x, actor.airY, actor.z)
    g.rotation.y = actor.yaw
    if (b) {
      const dead = !actor.alive || actor.action === 'dead' || actor.action === 'hitHeavy'
      const flop = dead ? -Math.PI / 2 : 0
      b.rotation.x = flopX + (flop - flopX) * Math.min(1, dt * 5)
      b.position.y = flopY + ((dead ? 0.12 : 0) - flopY) * Math.min(1, dt * 5)
    }
  }, 0)

  if (!rig) return <group ref={group} dispose={null} />

  return (
    <group ref={group} dispose={null}>
      <group ref={body}>
        <group scale={rig.fit} position={[0, -rig.minY * rig.fit, 0]}>
          <primitive object={rig.cloned} />
        </group>
      </group>
    </group>
  )
}

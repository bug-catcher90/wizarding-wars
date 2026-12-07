import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AnimationMixer, Group } from 'three'
import { appearanceFor } from '../../data/appearance'
import { ARCHETYPE_BY_ID } from '../../data/archetypes'
import { teamLook } from '../../data/teams'
import { wornSlots } from '../../data/wardrobe'
import type { Actor, GameEngine } from '../engine'
import {
  FULL_GEAR,
  applyAppearance,
  applyStudioPose,
  cloneCharacter,
  genderScale,
  loadCharacterKit,
  driveBodyClip,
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
import { BALANCE } from '../../data/balance'
import { jumpSpeed } from '../locomotion'
import { useGame } from '../../state/store'

export function WizardRig({ actor, engine }: { actor: Actor; engine: GameEngine }) {
  const arch = ARCHETYPE_BY_ID[actor.archetypeId]
  const team = teamLook(actor.teamId)
  const group = useRef<Group>(null)
  const body = useRef<Group>(null)
  const cloak = actor.isPlayer ? null : team.colors.cloth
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
  const loadout = useGame((s) => s.wardrobe)
  const look = useMemo(() => (actor.isPlayer ? mine : appearanceFor(`${actor.id}-${actor.name}`)), [actor.isPlayer, actor.id, actor.name, mine])
  const worn = useMemo(
    () => (actor.isPlayer ? wornSlots(loadout) : { ...FULL_GEAR, headwear: !!arch.hat, facewear: false }),
    [actor.isPlayer, loadout, arch.hat],
  )

  const rig = useMemo(() => {
    if (!kit) return null
    const cloned = cloneCharacter(kit, { hair: look.hair })
    setClothing(cloned, kit.wardrobe, worn)
    if (cloak) tintWardrobe(cloned, kit.wardrobe, { robe: cloak, accent: team.colors.secondary })
    cloned.updateMatrixWorld(true)
    const dim = measureStandingHeight(cloned)
    return { cloned, fit: genderScale(kit.wardrobe, look.gender), minY: dim.minY }
  }, [kit, cloak, team.colors.secondary, look, worn])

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
    const climbing = actor.action === 'climb'
    const rolling = actor.action === 'dodge'
    const landing = actor.action === 'land'
    const span = Math.max(0.05, actor.actionUntil - actor.actionStart)
    const climbU = Math.max(0, Math.min(1, (engine.time - actor.actionStart) / span))
    const want = locoClip(actor, engine.time)
    const spell = climbing || rolling || landing ? null : spellClipFor(actor)
    syncCharacter(actions, current.current, want, spell, 0.1, climbing || landing)
    if (!climbing && !rolling && !landing) {
      const stance = actor.ducking ? 'crouch' : actor.speed > 0.6 ? 'walk' : 'stand'
      const spellDur = Math.max(0.05, actor.actionUntil - actor.actionStart)
      const t = spell ? Math.min(1, (engine.time - actor.actionStart) / spellDur) : 0
      applyStudioPose(rig.cloned, want, spell, t, stance)
    }
    if (climbing) {
      const action = actions[want]
      if (action) {
        const high = actor.climbKind === 'high'
        const takeoff = climbU < 0.78
        const dur = action.getClip().duration
        // jump_takeoff's own reach, held while the body pulls, then jump_land to stand.
        // The highest forward hands in that clip are just past halfway. No extra arm pose.
        let frac = 0
        if (takeoff && high) frac = climbU < 0.42 ? 0.18 + (0.5 - 0.18) * (climbU / 0.42) : 0.5
        else if (takeoff) frac = 0.2 + 0.32 * (climbU / 0.78)
        else frac = (high ? 0.55 : 0.35) * ((climbU - 0.78) / 0.22)
        action.paused = true
        action.time = Math.max(0, Math.min(dur - 0.001, dur * frac))
      }
    }
    driveBodyClip(actions, actor, engine.time, jumpSpeed(), BALANCE.jump.apex)
    if (climbing || landing) mixer.update(0)

    const flopX = b?.rotation.x ?? 0
    const flopY = b?.position.y ?? 0
    g.position.set(actor.x, actor.airY, actor.z)
    g.rotation.y = actor.yaw
    if (b) {
      b.rotation.z = 0
      if (rolling) {
        b.rotation.x = 0
        b.position.y = -0.34 * Math.sin(climbU * Math.PI)
      } else {
        const dead = !actor.alive || actor.action === 'dead' || actor.action === 'hitHeavy'
        const flop = dead ? -Math.PI / 2 : 0
        b.rotation.x = flopX + (flop - flopX) * Math.min(1, dt * 5)
        b.position.y = flopY + ((dead ? 0.12 : 0) - flopY) * Math.min(1, dt * 5)
      }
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

import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimationMixer, Color, Group, Mesh, MeshBasicMaterial, Object3D } from 'three'
import type { Appearance } from '../../data/appearance'
import {
  applyAppearance,
  applyStudioPose,
  cloneCharacter,
  genderScale,
  loadCharacterKit,
  makeActions,
  setClothing,
  syncCharacter,
  type BodyClip,
  type CharacterKit,
  type PlayerState,
  type SpellClip,
  type Stance,
  type Worn,
} from './characterPlayer'

export type StudioPose = {
  body: BodyClip | 'jump'
  spell: SpellClip | null
  stance: Stance
  worn: Worn
}

const SPELL_COLOR: Record<string, string> = {
  spell1: '#7ec8ff',
  spell2: '#d4b15a',
  spell3: '#ff8a5b',
  levioso: '#c9a7ff',
  descendo: '#6ee0a0',
}

function playBurst(mesh: Mesh | null, color: string) {
  if (!mesh) return
  mesh.visible = true
  mesh.scale.setScalar(0.04)
  const mat = mesh.material as MeshBasicMaterial
  mat.color.set(color)
  mat.opacity = 0.95
}

export function CharacterStudioFigure({
  pose,
  yaw,
  look,
  onReady,
  onRelease,
  onSpellEnd,
}: {
  pose: StudioPose
  yaw: number
  look: Appearance
  onReady?: (root: Object3D) => void
  onRelease?: (spell: SpellClip) => void
  onSpellEnd?: () => void
}) {
  const [kit, setKit] = useState<CharacterKit | null>(null)
  const group = useRef<Group>(null)
  const fired = useRef('')

  useEffect(() => {
    let live = true
    loadCharacterKit()
      .then((next) => {
        if (live) setKit(next)
      })
      .catch((err) => console.error('[character-kit]', err))
    return () => {
      live = false
    }
  }, [])

  const root = useMemo(() => (kit ? cloneCharacter(kit) : null), [kit])
  const mixer = useMemo(() => (root ? new AnimationMixer(root) : null), [root])
  const actions = useMemo(() => (kit && mixer && root ? makeActions(mixer, kit, root) : null), [kit, mixer, root])
  const current = useRef<PlayerState>({ body: '', spell: null })
  const burst = useRef<Mesh>(null)
  const spellClock = useRef(0)

  useEffect(() => {
    if (root) {
      ;(window as Window & { __WW_ROOT__?: Object3D }).__WW_ROOT__ = root
      onReady?.(root)
    }
  }, [root, onReady])

  const wornKey = JSON.stringify(pose.worn)
  useEffect(() => {
    if (!root || !kit) return
    setClothing(root, kit.wardrobe, pose.worn)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [root, kit, wornKey])

  // The figure appears once it wears the player's look, not as the neutral base.
  const [dressed, setDressed] = useState(false)
  const lookKey = JSON.stringify(look)
  useEffect(() => {
    if (!root || !kit || !actions) return
    void applyAppearance(root, kit.wardrobe, look)
    setDressed(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [root, kit, actions, lookKey])

  useEffect(() => {
    fired.current = ''
  }, [pose.spell, pose.body, pose.stance])

  useFrame((_, dt) => {
    const g = group.current
    if (!g || !root || !mixer || !actions || !kit) return
    g.rotation.y = yaw
    mixer.update(dt)

    const moving = pose.stance === 'walk' || pose.body === 'walk' || pose.body === 'run' || pose.body === 'crouch_walk'
    const crouched = pose.stance === 'crouch' || pose.body.startsWith('crouch')
    let body: string = pose.body
    if (pose.spell) {
      if (crouched) body = moving ? 'crouch_walk' : 'crouch_idle'
      else if (pose.stance === 'walk' || pose.body === 'walk') body = 'walk'
      else if (pose.body === 'run') body = 'run'
      else body = 'idle'
    }
    const spell = pose.spell
    syncCharacter(actions, current.current, body, spell)
    const rec = spell ? kit.meta[spell] : undefined
    const spellDur = rec?.duration ?? 1.2
    if (spell) spellClock.current += dt
    else spellClock.current = 0
    const debugT = (window as Window & { __WW_SPELL_T__?: number }).__WW_SPELL_T__
    const t = debugT != null ? debugT : spell ? Math.min(1, spellClock.current / spellDur) : 0
    applyStudioPose(root, body, spell, t, pose.stance)

    if (spell && debugT == null) {
      const release = rec?.releaseTime ?? (rec?.release ?? 0.42) * spellDur
      if (spellClock.current >= release && fired.current !== spell) {
        fired.current = spell
        playBurst(burst.current, SPELL_COLOR[spell] ?? '#9fe8ff')
        onRelease?.(spell)
      }
      if (spellClock.current >= spellDur && fired.current === spell) onSpellEnd?.()
    }

    const wand = root.getObjectByName('WandTip') ?? root.getObjectByName('Wand')
    const ball = burst.current
    if (wand && ball?.parent) {
      wand.updateWorldMatrix(true, false)
      ball.position.setFromMatrixPosition(wand.matrixWorld)
      ball.parent.worldToLocal(ball.position)
    }
    if (ball?.visible) {
      ball.scale.multiplyScalar(1 + dt * 7)
      const mat = ball.material as MeshBasicMaterial
      mat.opacity = Math.max(0, mat.opacity - dt * 1.8)
      if (mat.opacity <= 0.02 || ball.scale.x > 1.4) {
        ball.visible = false
        mat.opacity = 0
      }
    }
  })

  if (!root) return null
  return (
    <group ref={group} visible={dressed} scale={kit ? genderScale(kit.wardrobe, look.gender) : 1}>
      <primitive object={root} />
      <mesh ref={burst} visible={false} position={[0.18, 1.12, 0.28]}>
        <sphereGeometry args={[0.16, 16, 16]} />
        <meshBasicMaterial color={new Color('#7ec8ff')} transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  )
}

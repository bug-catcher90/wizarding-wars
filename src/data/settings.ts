import { cleanKeyboard, cleanPad, type KeyboardBindings, type PadBindings } from './controls'

export type Quality = 'low' | 'medium' | 'high'

export type InputScheme = 'keyboard' | 'controller'

export type Settings = {
  volume: number
  quality: Quality
  mouseSensitivity: number
  /** Vertical field of view in degrees. 45 matches the existing shoulder camera. */
  fov: number
  invertY: boolean
  reducedMotion: boolean
  /** Which device drives menus and battle. A connected pad does not switch this by itself. */
  input: InputScheme
  /** Bumped when the default Hogwarts Legacy layout changes, so an old save does not keep the previous buttons. */
  controlsRev: number
  keyboard: KeyboardBindings
  controller: PadBindings
}

export const DEFAULT_SETTINGS: Settings = {
  volume: 0.7,
  quality: 'medium',
  mouseSensitivity: 1,
  fov: 45,
  invertY: false,
  reducedMotion: false,
  input: 'keyboard',
  controlsRev: 3,
  keyboard: cleanKeyboard(undefined),
  controller: cleanPad(undefined),
}

export const QUALITY: Record<Quality, { dpr: [number, number]; shadows: boolean; shadowSize: number; foliage: number; label: string; blurb: string }> = {
  low: { dpr: [0.7, 1], shadows: false, shadowSize: 0, foliage: 0.45, label: 'Low', blurb: 'No shadows, fewer plants, one pixel per pixel.' },
  medium: { dpr: [1, 1.25], shadows: true, shadowSize: 1024, foliage: 0.75, label: 'Medium', blurb: 'Short shadows and a lighter plant load.' },
  high: { dpr: [1, 1.75], shadows: true, shadowSize: 2048, foliage: 1, label: 'High', blurb: 'Full plants and a larger shadow map.' },
}

export function cleanSettings(s: Partial<Settings> | undefined): Settings {
  const d = DEFAULT_SETTINGS
  const quality: Quality = s?.quality === 'low' || s?.quality === 'high' || s?.quality === 'medium' ? s.quality : d.quality
  const volume = clamp(s?.volume ?? d.volume, 0, 1)
  const mouseSensitivity = clamp(s?.mouseSensitivity ?? d.mouseSensitivity, 0.2, 3)
  const fov = clamp(s?.fov ?? d.fov, 40, 75)
  const rev = s?.controlsRev ?? 0
  const keyboard = rev >= 2 ? cleanKeyboard(s?.keyboard) : cleanKeyboard(undefined)
  const controller = rev >= 2 ? cleanPad(s?.controller) : cleanPad(undefined)
  if (rev < 3) {
    keyboard.shieldItem = 'ArrowUp'
    controller.wandSwitch = 5
    controller.shield = 12
  }
  return {
    volume,
    quality,
    mouseSensitivity,
    fov,
    invertY: Boolean(s?.invertY),
    reducedMotion: Boolean(s?.reducedMotion),
    input: s?.input === 'controller' ? 'controller' : 'keyboard',
    controlsRev: 3,
    keyboard,
    controller,
  }
}

function clamp(n: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : lo))
}

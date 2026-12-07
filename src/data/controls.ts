/** Keyboard and PlayStation bindings. Codes are KeyboardEvent.code, plus Mouse0 and WheelUp. */

export type ActionId =
  | 'basicCast'
  | 'spell1'
  | 'spell2'
  | 'spell3'
  | 'spell4'
  | 'spellSetNext'
  | 'spellSetPrev'
  | 'protego'
  | 'dodge'
  | 'ancientThrow'
  | 'forward'
  | 'back'
  | 'left'
  | 'right'
  | 'jump'
  | 'walk'
  | 'sprint'
  | 'interact'
  | 'flyBoost'
  | 'dismount'

export type PadAction =
  | 'basicCast'
  | 'protego'
  | 'dodge'
  | 'jump'
  | 'ancientThrow'
  | 'ancientMagic'
  | 'aim'
  | 'spellModifier'
  | 'interact'
  | 'sprint'
  | 'lockOn'
  | 'spellNext'
  | 'potion'

export type KeyboardBindings = Record<ActionId, string>
export type PadBindings = Record<PadAction, number>

export const DEFAULT_KEYBOARD: KeyboardBindings = {
  basicCast: 'Mouse0',
  spell1: 'Digit1',
  spell2: 'Digit2',
  spell3: 'Digit3',
  spell4: 'Digit4',
  spellSetNext: 'WheelUp',
  spellSetPrev: 'WheelDown',
  protego: 'KeyQ',
  dodge: 'ControlLeft',
  ancientThrow: 'KeyZ',
  forward: 'KeyW',
  back: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  jump: 'Space',
  walk: 'KeyC',
  sprint: 'ShiftLeft',
  interact: 'KeyF',
  flyBoost: 'ShiftLeft',
  dismount: 'KeyB',
}

/** Standard Gamepad API indexes for a DualShock 4. */
export const DEFAULT_PAD: PadBindings = {
  basicCast: 5,
  protego: 1,
  dodge: 0,
  jump: 2,
  ancientThrow: 3,
  ancientMagic: 6,
  aim: 4,
  spellModifier: 7,
  interact: 9,
  sprint: 10,
  lockOn: 11,
  spellNext: 12,
  potion: 14,
}

export const KEYBOARD_GROUPS: { title: string; rows: { id: ActionId; label: string; hint?: string }[] }[] = [
  {
    title: 'Battle',
    rows: [
      { id: 'basicCast', label: 'Basic cast' },
      { id: 'spell1', label: 'Spell 1' },
      { id: 'spell2', label: 'Spell 2' },
      { id: 'spell3', label: 'Spell 3' },
      { id: 'spell4', label: 'Spell 4' },
      { id: 'spellSetNext', label: 'Next wand', hint: 'Mouse wheel. Each wand carries four spells.' },
      { id: 'spellSetPrev', label: 'Previous wand' },
      { id: 'protego', label: 'Protego / Stupefy', hint: 'Tap for Protego. Hold to answer with Stupefy.' },
      { id: 'dodge', label: 'Dodge roll' },
      { id: 'ancientThrow', label: 'Ancient Magic Throw' },
    ],
  },
  {
    title: 'Movement',
    rows: [
      { id: 'forward', label: 'Move forward' },
      { id: 'back', label: 'Move back' },
      { id: 'left', label: 'Move left' },
      { id: 'right', label: 'Move right' },
      { id: 'jump', label: 'Jump' },
      { id: 'walk', label: 'Walk', hint: 'Press to toggle a slower pace.' },
      { id: 'sprint', label: 'Sprint' },
      { id: 'interact', label: 'Interact' },
    ],
  },
  {
    title: 'Flying',
    rows: [
      { id: 'flyBoost', label: 'Boost', hint: 'Accelerate with the move keys. Steer and pitch with the mouse.' },
      { id: 'dismount', label: 'Dismount' },
    ],
  },
]

export const PAD_ROWS: { id: PadAction; label: string; hint?: string }[] = [
  { id: 'basicCast', label: 'Basic cast', hint: 'Hold to switch wand.' },
  { id: 'protego', label: 'Protego / Stupefy', hint: 'Tap for Protego. Hold to answer with Stupefy.' },
  { id: 'dodge', label: 'Dodge roll' },
  { id: 'jump', label: 'Jump' },
  { id: 'ancientThrow', label: 'Ancient Magic Throw' },
  { id: 'ancientMagic', label: 'Ancient Magic' },
  { id: 'aim', label: 'Aim' },
  { id: 'spellModifier', label: 'Spell slots', hint: 'Hold, then Triangle, Circle, Cross, Square.' },
  { id: 'interact', label: 'Interact' },
  { id: 'sprint', label: 'Sprint' },
  { id: 'lockOn', label: 'Lock on' },
  { id: 'spellNext', label: 'Next spell' },
  { id: 'potion', label: 'Use potion' },
]

const PAD_NAMES = [
  'Cross',
  'Circle',
  'Square',
  'Triangle',
  'L1',
  'R1',
  'L2',
  'R2',
  'Share',
  'Options',
  'L3',
  'R3',
  'D-pad up',
  'D-pad down',
  'D-pad left',
  'D-pad right',
]

export function normCode(code: string) {
  if (code === 'ControlRight') return 'ControlLeft'
  if (code === 'ShiftRight') return 'ShiftLeft'
  if (code === 'AltRight') return 'AltLeft'
  return code
}

export function keyLabel(code: string) {
  if (code === 'Mouse0') return 'Left mouse'
  if (code === 'Mouse1') return 'Middle mouse'
  if (code === 'Mouse2') return 'Right mouse'
  if (code === 'WheelUp') return 'Wheel up'
  if (code === 'WheelDown') return 'Wheel down'
  if (code === 'Space') return 'Space'
  if (code === 'ControlLeft' || code === 'ControlRight') return 'Ctrl'
  if (code === 'ShiftLeft' || code === 'ShiftRight') return 'Shift'
  if (code === 'AltLeft' || code === 'AltRight') return 'Alt'
  if (code === 'Escape') return 'Esc'
  if (code === 'Tab') return 'Tab'
  if (code.startsWith('Key') && code.length === 4) return code.slice(3)
  if (code.startsWith('Digit')) return code.slice(5)
  return code
}

export function padLabel(index: number) {
  return PAD_NAMES[index] ?? `Button ${index}`
}

export function cleanKeyboard(raw: Partial<KeyboardBindings> | undefined): KeyboardBindings {
  const next = { ...DEFAULT_KEYBOARD }
  if (!raw) return next
  for (const id of Object.keys(DEFAULT_KEYBOARD) as ActionId[]) {
    const code = raw[id]
    if (typeof code === 'string' && code.length > 0 && code.length < 32) next[id] = normCode(code)
  }
  return next
}

export function cleanPad(raw: Partial<PadBindings> | undefined): PadBindings {
  const next = { ...DEFAULT_PAD }
  if (!raw) return next
  for (const id of Object.keys(DEFAULT_PAD) as PadAction[]) {
    const n = raw[id]
    if (typeof n === 'number' && n >= 0 && n <= 17) next[id] = Math.round(n)
  }
  return next
}

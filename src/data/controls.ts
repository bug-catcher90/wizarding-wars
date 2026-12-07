/** Keyboard and PlayStation bindings. Codes are KeyboardEvent.code, plus Mouse0 and WheelUp. */

export type ActionId =
  | 'basicCast'
  | 'aim'
  | 'spell1'
  | 'spell2'
  | 'spell3'
  | 'spell4'
  | 'protego'
  | 'dodge'
  | 'reload'
  | 'wandSwitch'
  | 'forward'
  | 'back'
  | 'left'
  | 'right'
  | 'jump'
  | 'crouch'
  | 'sprint'
  | 'interact'
  | 'healItem'
  | 'shieldItem'

export type PadAction =
  | 'basicCast'
  | 'protego'
  | 'dodge'
  | 'jump'
  | 'aim'
  | 'spellModifier'
  | 'interact'
  | 'sprint'
  | 'lockOn'
  | 'spellNext'
  | 'potion'
  | 'reload'
  | 'wandSwitch'
  | 'crouch'

export type KeyboardBindings = Record<ActionId, string>
export type PadBindings = Record<PadAction, number>

export const DEFAULT_KEYBOARD: KeyboardBindings = {
  basicCast: 'Mouse0',
  aim: 'Mouse2',
  spell1: 'Digit1',
  spell2: 'Digit2',
  spell3: 'Digit3',
  spell4: 'Digit4',
  protego: 'KeyQ',
  dodge: 'ControlLeft',
  reload: 'KeyR',
  wandSwitch: 'Tab',
  forward: 'KeyW',
  back: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  jump: 'Space',
  crouch: 'KeyC',
  sprint: 'ShiftLeft',
  interact: 'KeyF',
  healItem: 'KeyH',
  shieldItem: 'KeyX',
}

/** Standard Gamepad API indexes for a DualShock 4. */
export const DEFAULT_PAD: PadBindings = {
  basicCast: 5,
  protego: 1,
  dodge: 0,
  jump: 2,
  aim: 4,
  spellModifier: 7,
  interact: 9,
  sprint: 10,
  lockOn: 11,
  spellNext: 12,
  potion: 14,
  reload: 13,
  wandSwitch: 8,
  crouch: 3,
}

export const KEYBOARD_GROUPS: { title: string; rows: { id: ActionId; label: string; hint?: string }[] }[] = [
  {
    title: 'Battle',
    rows: [
      { id: 'basicCast', label: 'Cast selected spell', hint: 'Hold for automatic fire or a charged attack.' },
      { id: 'aim', label: 'Focus' },
      { id: 'spell1', label: 'Select spell 1' },
      { id: 'spell2', label: 'Select spell 2' },
      { id: 'spell3', label: 'Select spell 3' },
      { id: 'spell4', label: 'Select spell 4' },
      { id: 'protego', label: 'Ward', hint: 'Raises for at most 0.8 seconds.' },
      { id: 'dodge', label: 'Roll' },
      { id: 'reload', label: 'Reload' },
      { id: 'wandSwitch', label: 'Switch wand' },
      { id: 'healItem', label: 'Heal potion' },
      { id: 'shieldItem', label: 'Shield potion' },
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
      { id: 'crouch', label: 'Crouch' },
      { id: 'sprint', label: 'Sprint' },
      { id: 'interact', label: 'Interact' },
    ],
  },
]

export const PAD_ROWS: { id: PadAction; label: string; hint?: string }[] = [
  { id: 'basicCast', label: 'Cast selected spell' },
  { id: 'protego', label: 'Ward' },
  { id: 'dodge', label: 'Roll' },
  { id: 'jump', label: 'Jump' },
  { id: 'reload', label: 'Reload' },
  { id: 'wandSwitch', label: 'Switch wand' },
  { id: 'crouch', label: 'Crouch' },
  { id: 'aim', label: 'Focus' },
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

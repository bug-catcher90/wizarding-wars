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
  | 'item'
  | 'itemWheel'
  | 'revelio'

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
  | 'item'
  | 'heal'
  | 'revelio'
  | 'shield'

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
  reload: 'KeyB',
  wandSwitch: 'KeyZ',
  forward: 'KeyW',
  back: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  jump: 'Space',
  crouch: 'KeyC',
  sprint: 'ShiftLeft',
  interact: 'KeyF',
  healItem: 'KeyG',
  shieldItem: 'ArrowUp',
  item: 'KeyV',
  itemWheel: 'Tab',
  revelio: 'KeyR',
}

/**
 * DualShock indexes. Face buttons are movement until R2 is held, then they cast the four spells.
 * Cross, Triangle, Square, Circle are slots 1–4 in that order.
 */
export const DEFAULT_PAD: PadBindings = {
  basicCast: 7,
  protego: 3,
  dodge: 1,
  jump: 0,
  aim: 6,
  spellModifier: 7,
  interact: 2,
  sprint: 10,
  lockOn: 11,
  spellNext: 16,
  potion: 13,
  reload: 16,
  wandSwitch: 5,
  crouch: 16,
  item: 4,
  heal: 13,
  revelio: 15,
  shield: 12,
}

export const KEYBOARD_GROUPS: { title: string; rows: { id: ActionId; label: string; hint?: string }[] }[] = [
  {
    title: 'Battle',
    rows: [
      { id: 'basicCast', label: 'Basic cast', hint: 'The training bolt. It is not one of the four spells.' },
      { id: 'aim', label: 'Aim', hint: 'Hold.' },
      { id: 'spell1', label: 'Spell 1' },
      { id: 'spell2', label: 'Spell 2' },
      { id: 'spell3', label: 'Spell 3' },
      { id: 'spell4', label: 'Spell 4' },
      { id: 'protego', label: 'Ward', hint: 'Tap to raise it. Hold to keep it up.' },
      { id: 'dodge', label: 'Roll' },
      { id: 'revelio', label: 'Glimmer', hint: 'A pulse that outlines nearby rivals and items.' },
      { id: 'healItem', label: 'Heal' },
      { id: 'item', label: 'Use item' },
      { id: 'itemWheel', label: 'Switch item' },
      { id: 'shieldItem', label: 'Shield potion', hint: 'Up arrow.' },
      { id: 'reload', label: 'Reload' },
      { id: 'wandSwitch', label: 'Switch wand', hint: 'The same action as R1 or RB on a pad.' },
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
  { id: 'basicCast', label: 'Basic cast', hint: 'Tap. Hold, then Cross, Triangle, Square, or Circle for the four spells.' },
  { id: 'jump', label: 'Jump' },
  { id: 'dodge', label: 'Roll' },
  { id: 'protego', label: 'Ward', hint: 'Tap to raise it. Hold to keep it up.' },
  { id: 'interact', label: 'Interact' },
  { id: 'aim', label: 'Aim', hint: 'Hold.' },
  { id: 'sprint', label: 'Sprint', hint: 'Hold the stick click.' },
  { id: 'item', label: 'Use item', hint: 'Tap. Hold to switch the active item.' },
  { id: 'heal', label: 'Heal' },
  { id: 'shield', label: 'Shield potion', hint: 'D-pad up. On Xbox that is the same up arrow.' },
  { id: 'revelio', label: 'Glimmer' },
  { id: 'wandSwitch', label: 'Switch wand', hint: 'R1 on PlayStation, RB on Xbox.' },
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
  if (code === 'ArrowUp') return '↑'
  if (code === 'ArrowDown') return '↓'
  if (code === 'ArrowLeft') return '←'
  if (code === 'ArrowRight') return '→'
  if (code.startsWith('Key') && code.length === 4) return code.slice(3)
  if (code.startsWith('Digit')) return code.slice(5)
  return code
}

export function padLabel(index: number) {
  return PAD_NAMES[index] ?? `Button ${index}`
}

const PAD_HINTS = ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Share', 'Options', 'L3', 'R3', '↑', '↓', '←', '→']

/** Short mark for the battle HUD. Settings keeps the full name. */
export function padHint(index: number) {
  return PAD_HINTS[index] ?? padLabel(index)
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

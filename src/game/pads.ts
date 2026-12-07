/** Live gamepad reads. Browsers, especially on macOS, hide a pad until a button is pressed. */

export type PadInfo = { id: string; mapping: string }

type NavWithWebkit = Navigator & { webkitGetGamepads?: () => Array<Gamepad | null> | null }

let info: PadInfo | null = null
const listeners = new Set<() => void>()
let started = false

export function readGamepad(): Gamepad | null {
  const nav = globalThis.navigator as NavWithWebkit | undefined
  const list = nav?.getGamepads?.() ?? nav?.webkitGetGamepads?.()
  if (!list) return null
  for (const pad of list) {
    if (pad && pad.connected && ((pad.buttons?.length ?? 0) > 0 || (pad.axes?.length ?? 0) > 0)) return pad
  }
  return null
}

export function padInfo() {
  return info
}

export function subscribePad(fn: () => void) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

function publish() {
  const pad = readGamepad()
  const next = pad ? { id: pad.id, mapping: pad.mapping || '' } : null
  const same = (next?.id ?? '') === (info?.id ?? '')
  info = next
  if (!same) for (const fn of listeners) fn()
}

/** Poll every frame. A timer misses pads that only update inside animation frames. */
export function startPadWatch() {
  if (started || typeof window === 'undefined') return
  started = true
  const onConnect = () => publish()
  window.addEventListener('gamepadconnected', onConnect)
  window.addEventListener('gamepaddisconnected', onConnect)
  window.addEventListener('webkitgamepadconnected' as 'gamepadconnected', onConnect)
  const wake = () => publish()
  window.addEventListener('pointerdown', wake)
  window.addEventListener('keydown', wake)
  const tick = () => {
    publish()
    window.requestAnimationFrame(tick)
  }
  window.requestAnimationFrame(tick)
}

export function padDisplayName(id: string) {
  const clean = id.replace(/\s*\(.*?\)\s*/g, ' ').replace(/\s+/g, ' ').trim()
  if (/054c|dualshock|wireless controller|sony/i.test(id)) return clean || 'PlayStation controller'
  return clean || 'Controller'
}

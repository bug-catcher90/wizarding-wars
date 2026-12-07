import { useEffect } from 'react'
import { readGamepad } from '../game/pads'
import { useGame } from '../state/store'

function visibleControls() {
  const nodes = document.querySelectorAll('button, a[href], input, select, textarea')
  const list: HTMLElement[] = []
  nodes.forEach((node) => {
    if (!(node instanceof HTMLElement)) return
    if (node.hasAttribute('disabled') || node.getAttribute('aria-hidden') === 'true') return
    const box = node.getBoundingClientRect()
    if (box.width < 2 || box.height < 2) return
    list.push(node)
  })
  list.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top || a.getBoundingClientRect().left - b.getBoundingClientRect().left)
  return list
}

function mark(el: HTMLElement) {
  document.querySelectorAll('.pad-focus').forEach((node) => node.classList.remove('pad-focus'))
  el.classList.add('pad-focus')
  el.focus({ preventScroll: false })
}

function nudgeRange(el: HTMLInputElement, dir: number) {
  const min = Number(el.min)
  const max = Number(el.max)
  const step = Number(el.step) > 0 ? Number(el.step) : (max - min) / 20
  const next = Math.min(max, Math.max(min, Number(el.value) + dir * step))
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  setter?.call(el, String(next))
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
}

/** Stick and d-pad move through the open menu. Cross confirms. Circle goes back. */
export function PadMenu() {
  const input = useGame((s) => s.settings.input)
  const phase = useGame((s) => s.phase)
  useEffect(() => {
    if (phase === 'match') return
    let raf = 0
    let prev: boolean[] = []
    let primed = false
    let repeatAt = 0
    const tick = () => {
      raf = window.requestAnimationFrame(tick)
      if (document.body.dataset.padSuspend === '1') return
      const pad = readGamepad()
      const allow = input === 'controller' || phase === 'settings'
      if (!allow || !pad) {
        primed = false
        prev = []
        return
      }
      const down = Array.from({ length: pad.buttons.length }, (_, i) => Boolean(pad.buttons[i]?.pressed))
      if (!primed) {
        prev = down
        primed = true
        return
      }
      const pressed = (i: number) => Boolean(down[i] && !prev[i])
      const x = pad.axes[0] ?? 0
      const y = pad.axes[1] ?? 0
      const now = performance.now()
      const held = Math.abs(x) > 0.55 || Math.abs(y) > 0.55
      const fresh = now - repeatAt > 180
      const up = pressed(12) || (y < -0.55 && fresh)
      const downNav = pressed(13) || (y > 0.55 && fresh)
      const left = pressed(14) || (x < -0.55 && fresh)
      const right = pressed(15) || (x > 0.55 && fresh)
      if (up || downNav || left || right) repeatAt = now
      if (!held && !down[12] && !down[13] && !down[14] && !down[15]) repeatAt = 0
      const items = visibleControls()
      if (!items.length) {
        prev = down
        return
      }
      let index = items.findIndex((el) => el.classList.contains('pad-focus') || el === document.activeElement)
      if (index < 0) index = 0
      const current = items[index]
      if ((left || right) && current instanceof HTMLInputElement && current.type === 'range') {
        nudgeRange(current, right ? 1 : -1)
      } else if (up || downNav) {
        mark(items[(index + (downNav ? 1 : items.length - 1)) % items.length])
      } else if ((left || right) && current) {
        mark(items[(index + (right ? 1 : items.length - 1)) % items.length])
      }
      if (pressed(0)) {
        const el = items[Math.max(0, items.findIndex((item) => item.classList.contains('pad-focus')))]
        const target = el ?? items[0]
        mark(target)
        if (!(target instanceof HTMLInputElement && target.type === 'range')) target.click()
      }
      if (pressed(1)) {
        const back = document.querySelector('.hud-back, .prompt-btn') 
        if (back instanceof HTMLElement) back.click()
      }
      prev = down
    }
    raf = window.requestAnimationFrame(tick)
    return () => {
      window.cancelAnimationFrame(raf)
      document.querySelectorAll('.pad-focus').forEach((node) => node.classList.remove('pad-focus'))
    }
  }, [input, phase])
  return null
}

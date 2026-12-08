import assert from 'node:assert/strict'
import test from 'node:test'
import { BALANCE } from '../data/balance.ts'
import { advanceClock, beginCast, beginSwitch, cancelReload, freshClock, releaseButton, specFor, startReload, type CastSpec } from './combatClock.ts'

const bolt: CastSpec = {
  id: 'basic-bolt',
  attack: true,
  windup: BALANCE.wands.default.windup,
  recovery: BALANCE.wands.default.recovery,
  cooldown: 0,
  auto: false,
  interval: BALANCE.wands.default.interval,
  charge: 0,
  chargeHold: 0,
  magazine: 0,
}

const flicker: CastSpec = {
  id: 'ember',
  attack: true,
  windup: 0,
  recovery: 0,
  cooldown: 0,
  auto: true,
  interval: BALANCE.wands.flicker.interval,
  charge: 0,
  chargeHold: 0,
  magazine: BALANCE.wands.flicker.magazine,
}

test('a basic bolt releases 0.05s after the press and the next release is 0.40s later', () => {
  let clock = freshClock()
  let first = beginCast(clock, bolt)
  clock = first.clock
  assert.equal(first.release, null)
  let released = 0
  for (let i = 0; i < 6; i++) {
    const step = advanceClock(clock, 0.01)
    clock = step.clock
    if (step.release) released = clock.t
  }
  assert.ok(Math.abs(released - 0.05) < 0.011)
  while (clock.t < clock.ready - 0.02) clock = advanceClock(clock, 0.01).clock
  const again = beginCast(clock, bolt)
  clock = again.clock
  for (let i = 0; i < 50; i++) {
    const step = advanceClock(clock, 0.01)
    clock = step.clock
    if (step.release) {
      assert.ok(Math.abs(clock.t - released - 0.4) < 0.02)
      return
    }
  }
  assert.fail('second bolt did not release')
})

test('flicker attacks spray while held, and basic bolt keeps the training timing', () => {
  const ember = specFor('ember', 'flicker')
  assert.ok(ember)
  assert.equal(ember.auto, true)
  assert.equal(ember.charge, 0)
  assert.ok(Math.abs(ember.interval - 0.1) < 1e-6)
  const spire = specFor('arc', 'spire')
  assert.equal(spire?.auto, false)
  assert.equal(spire?.charge, 0)
  const astral = specFor('rend', 'astral')
  assert.equal(astral?.auto, false)
  assert.ok((astral?.charge ?? 0) > 0.7)
  const bolt = specFor('basic-bolt', 'flicker')
  assert.equal(bolt?.auto, false)
  assert.equal(bolt?.magazine, 0)
  assert.ok(Math.abs((bolt?.interval ?? 0) - 0.4) < 1e-6)
})

test('flicker fires immediately and then every tenth of a second from one magazine', () => {
  let clock = freshClock(35)
  clock.magMax = 35
  const times: number[] = []
  let started = beginCast(clock, flicker)
  clock = started.clock
  if (started.release) times.push(clock.t)
  for (let i = 0; i < 25; i++) {
    const step = advanceClock(clock, 0.01)
    clock = step.clock
    if (step.release) times.push(clock.t)
  }
  assert.equal(times[0], 0)
  assert.ok(Math.abs(times[1] - 0.1) < 0.011)
  assert.equal(clock.mag, 35 - times.length)
})

test('repeating a utility shares one cooldown', () => {
  const sky: CastSpec = { id: 'skybind', attack: false, windup: 0.25, recovery: 0.2, cooldown: 12, auto: false, interval: 0, charge: 0, chargeHold: 0, magazine: 0 }
  let clock = freshClock()
  clock = beginCast(clock, sky).clock
  for (let i = 0; i < 30; i++) clock = advanceClock(clock, 0.01).clock
  const again = beginCast(clock, { ...sky })
  assert.equal(again.release, null)
  assert.ok((again.clock.cds.skybind ?? 0) > 11)
})

test('an early astral release cancels and a finished charge fires once', () => {
  const astral: CastSpec = {
    id: 'arc',
    attack: true,
    windup: 0,
    recovery: 1,
    cooldown: 0,
    auto: false,
    interval: 0,
    charge: 0.8,
    chargeHold: 2,
    magazine: 3,
  }
  let clock = freshClock(3)
  clock.magMax = 3
  clock = beginCast(clock, astral).clock
  clock = advanceClock(clock, 0.4).clock
  const early = releaseButton(clock)
  assert.equal(early.release, null)
  assert.equal(early.clock.mag, 3)
  clock = beginCast(early.clock, astral).clock
  for (let i = 0; i < 80; i++) clock = advanceClock(clock, 0.01).clock
  const fired = releaseButton(clock)
  assert.equal(fired.release?.id, 'arc')
  assert.equal(fired.clock.mag, 2)
})

test('cancelling a reload leaves the magazine unchanged', () => {
  let clock = freshClock(4)
  clock.mag = 1
  clock.magMax = 4
  clock = startReload(clock, 1.6, 4)
  clock = advanceClock(clock, 0.4).clock
  clock = cancelReload(clock)
  clock = advanceClock(clock, 2).clock
  assert.equal(clock.mag, 1)
  clock = startReload(clock, 1.6, 4, 2)
  for (let i = 0; i < 160; i++) clock = advanceClock(clock, 0.01).clock
  assert.equal(clock.mag, 3)
  const dry = startReload({ ...clock, mag: 3 }, 1.6, 4, 0)
  assert.equal(dry.reloadAt, 0)
})

test('switching drops a buffered cast', () => {
  let clock = freshClock()
  clock.ready = 0.05
  clock = beginCast(clock, bolt).clock
  assert.ok(clock.buffer)
  clock = beginSwitch(clock, 0.4)
  assert.equal(clock.buffer, null)
  assert.equal(clock.reloadAt, 0)
})

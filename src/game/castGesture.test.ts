import assert from 'node:assert/strict'
import test from 'node:test'
import { BALANCE } from '../data/balance.ts'
import { castGesture, gestureDuration } from './castGesture.ts'

test('the training bolt uses spell 3, lifts use levioso, and ground strikes use descendo', () => {
  assert.equal(castGesture('basic-bolt', { basic: true, rapid: false, rapidIndex: 0 }), 'spell3')
  assert.equal(castGesture('skybind', { basic: false, rapid: false, rapidIndex: 0 }), 'levioso')
  assert.equal(castGesture('gale-leap', { basic: false, rapid: false, rapidIndex: 0 }), 'levioso')
  assert.equal(castGesture('downfall', { basic: false, rapid: false, rapidIndex: 0 }), 'descendo')
})

test('an automatic wand cycles spell 1, 2, and 3', () => {
  const seen = [0, 1, 2].map((i) => castGesture('ember', { basic: false, rapid: true, rapidIndex: i }))
  assert.deepEqual(seen, ['spell1', 'spell2', 'spell3'])
})

test('gesture length matches the shot cycle', () => {
  assert.ok(Math.abs(gestureDuration(BALANCE.wands.default) - 0.4) < 1e-6)
  assert.ok(Math.abs(gestureDuration(BALANCE.wands.flicker) - 0.1) < 1e-6)
  assert.ok(Math.abs(gestureDuration(BALANCE.wands.briar) - 0.85) < 1e-6)
  assert.ok(Math.abs(gestureDuration(BALANCE.spells.skybind) - 0.45) < 1e-6)
})

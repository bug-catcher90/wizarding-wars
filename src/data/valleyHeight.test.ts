import assert from 'node:assert/strict'
import test from 'node:test'
import { valleyHeightAt, VALLEY_FLOOR_Y } from './valleyHeight.ts'

test('the wash sits near the valley floor and the flanks rise into massifs', () => {
  const wash = valleyHeightAt(12, -36)
  const northFlank = valleyHeightAt(15, -90)
  const eastFlank = valleyHeightAt(90, -50)
  const westFlank = valleyHeightAt(-95, -40)
  const southWash = valleyHeightAt(10, 20)
  assert.ok(wash < VALLEY_FLOOR_Y + 3.5, `wash too high ${wash.toFixed(2)}`)
  assert.ok(southWash < VALLEY_FLOOR_Y + 4.5, `village wash too high ${southWash.toFixed(2)}`)
  assert.ok(northFlank - wash > 4, `north massif only ${(northFlank - wash).toFixed(2)}m above wash`)
  assert.ok(eastFlank - wash > 3, `east massif only ${(eastFlank - wash).toFixed(2)}m above wash`)
  assert.ok(westFlank - wash > 2.5, `west massif only ${(westFlank - wash).toFixed(2)}m above wash`)
})

test('village shelves step up away from the river wash', () => {
  const inn = valleyHeightAt(15, 13)
  const square = valleyHeightAt(34, -12)
  const honey = valleyHeightAt(46, -14)
  const dogweed = valleyHeightAt(15, -85)
  assert.ok(square > inn + 0.4 || honey > inn + 0.8, 'northeast shelves should rise above the inn wash')
  assert.ok(dogweed > inn + 2.5, `dogweed only ${(dogweed - inn).toFixed(2)}m above the inn`)
})

test('the map rim rises into broken high ground', () => {
  const wash = valleyHeightAt(12, -36)
  const northRim = valleyHeightAt(0, -110)
  const southRim = valleyHeightAt(50, 105)
  const eastRim = valleyHeightAt(110, 20)
  const westRim = valleyHeightAt(-108, 30)
  assert.ok(northRim - wash > 8, `north rim only ${(northRim - wash).toFixed(2)}m above wash`)
  assert.ok(southRim - wash > 5, `south rim only ${(southRim - wash).toFixed(2)}m above wash`)
  assert.ok(eastRim - wash > 5, `east rim only ${(eastRim - wash).toFixed(2)}m above wash`)
  assert.ok(westRim - wash > 5, `west rim only ${(westRim - wash).toFixed(2)}m above wash`)
})

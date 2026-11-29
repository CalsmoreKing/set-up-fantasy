import test from 'node:test'
import assert from 'node:assert/strict'
import { findDuplicatePredictions, hasDuplicatePredictions } from '../src/lib/predictionValidation.js'

test('detects a repeated pilot in prediction arrays and objects', () => {
  assert.deepEqual(findDuplicatePredictions(['Norris', 'Hamilton', 'Norris'], 3), [
    { pilot: 'Norris', position: 3 },
  ])
  assert.equal(hasDuplicatePredictions({ 1: 'Norris', 2: 'Norris' }, 10), true)
})

test('ignores empty slots and pilots outside the active session slots', () => {
  assert.deepEqual(findDuplicatePredictions(['', 'Norris', '', 'Norris'], 3), [])
  assert.equal(hasDuplicatePredictions(['Norris', 'Norris'], 1), false)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { buildSeasonHighlights } from '../src/lib/seasonHighlights.js'

const players = [
  { id: 'precision', name: 'Точність' },
  { id: 'volume', name: 'Загальна кількість' },
]
const sessions = []
const forecasts = []
const finishOrder = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J']
for (let i = 0; i < 20; i += 1) {
  const sessionId = `race-${i}`
  sessions.push({ id: sessionId, type: 'race', committed: true, results: finishOrder, ov_pilot: 'X' })
  const precisionHits = i < 14 ? 2 : 1
  const volumeHits = i < 8 ? 3 : 2
  forecasts.push({
    player_id: 'precision', session_id: sessionId,
    predictions: Array.from({ length: i < 13 ? 6 : 7 }, (_, slot) => slot < precisionHits ? finishOrder[slot] : 'X'),
    ov_pick: i < 7 ? 'X' : 'Y',
  })
  forecasts.push({
    player_id: 'volume', session_id: sessionId,
    predictions: Array.from({ length: i < 14 ? 10 : 9 }, (_, slot) => slot < volumeHits ? finishOrder[slot] : 'X'),
    ov_pick: i < 5 ? 'X' : 'Y',
  })
}

test('accuracy rate and total exact positions are separate records with their own denominators', () => {
  const result = buildSeasonHighlights(players, sessions, forecasts)
  assert.equal(result.bestAccuracy.player.id, 'precision')
  assert.equal(result.bestAccuracy.exact, 34)
  assert.equal(result.bestAccuracy.attempts, 127)
  assert.equal(result.mostExact.player.id, 'volume')
  assert.equal(result.mostExact.exact, 48)
  assert.equal(result.mostExact.attempts, 194)
  assert.equal(result.bestOvertakeCaller.player.id, 'precision')
  assert.equal(result.bestOvertakeCaller.overtakeHits, 7)
})

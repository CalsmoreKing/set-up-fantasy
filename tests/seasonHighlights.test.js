import test from 'node:test'
import assert from 'node:assert/strict'
import { buildSeasonHighlights, orderedResults } from '../src/lib/seasonHighlights.js'

const players = [
  { id:'p1', name:'Точний', base_pts:50 },
  { id:'p2', name:'Подачник', base_pts:45 },
]

const sessions = [
  { id:'race-1', type:'race', stage_id:'stage-1', committed:true, results:{1:'Verstappen',2:'Norris',3:'Leclerc'}, fl_pilot:'Norris', ov_pilot:'Albon', stages:{name:'Монако',sort_order:10} },
  { id:'race-2', type:'race', stage_id:'stage-2', committed:true, results:{1:'Norris',2:'Verstappen',3:'Leclerc'}, fl_pilot:'Leclerc', ov_pilot:'Sainz', stages:{name:'Канада',sort_order:11} },
  { id:'race-open', type:'race', stage_id:'stage-open', committed:false, results:{1:'Leclerc'}, stages:{name:'Ще триває',sort_order:12} },
]

test('orders results by official position whether stored as an object or array', () => {
  assert.deepEqual(orderedResults({'2':'B','1':'A'}), ['A','B'])
  assert.deepEqual(orderedResults(['A',null,'B']), ['A','B'])
})

test('builds meaningful individual season records from finalized sessions only', () => {
  const forecasts = [
    { player_id:'p1', session_id:'race-1', score:20, predictions:{1:'Verstappen',2:'Norris',3:'Leclerc'}, fl_pick:'Norris', ov_pick:'Albon' },
    { player_id:'p1', session_id:'race-2', score:17, predictions:{1:'Norris',2:'Verstappen',3:'Leclerc'}, fl_pick:'Leclerc', ov_pick:'Sainz' },
    { player_id:'p2', session_id:'race-1', score:18, predictions:{1:'Norris',2:'Verstappen',3:'Leclerc'}, fl_pick:'Norris', ov_pick:'' },
    { player_id:'p1', session_id:'race-open', score:99, predictions:{1:'Leclerc'} },
  ]
  const highlights = buildSeasonHighlights(players, sessions, forecasts, [])
  assert.equal(highlights.bestAccuracy.player.id, 'p1')
  assert.equal(highlights.bestAccuracy.exact, 6)
  assert.equal(highlights.bestAccuracy.attempts, 6)
  assert.equal(highlights.mostExact.player.id, 'p1')
  assert.equal(highlights.mostPerfectPodiums.player.id, 'p1')
  assert.equal(highlights.mostPerfectPodiums.perfectPodiums, 2)
  assert.equal(highlights.bestFastLapCaller.player.id, 'p1')
  assert.equal(highlights.bestFastLapCaller.fastLapHits, 2)
  assert.equal(highlights.bestWeekend.player.id, 'p1')
  assert.equal(highlights.bestWeekend.stageName, 'Монако')
  assert.equal(highlights.bestWeekend.points, 20)
})

test('includes exact qualifying positions in the precision record', () => {
  const qualifying = [{
    player_id:'p1', session_id:'qual-1', score:12,
    pilot_1:'Driver A', pred_pos_1:1,
    pilot_2:'Driver B', pred_pos_2:2,
  }]
  const qualSession = { id:'qual-1', type:'qual', stage_id:'stage-q', committed:true, results:{1:'Driver A',2:'Driver B'}, stages:{name:'Іспанія',sort_order:10} }
  const highlights = buildSeasonHighlights(players, [...sessions,qualSession], [], qualifying)
  assert.equal(highlights.bestAccuracy.exact, 2)
  assert.equal(highlights.bestAccuracy.attempts, 2)
  assert.equal(highlights.bestWeekend.stageName, 'Іспанія')
})

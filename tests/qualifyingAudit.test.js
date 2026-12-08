import test from 'node:test'
import assert from 'node:assert/strict'
import { buildQualifyingAudit } from '../src/lib/qualifyingAudit.js'

const playerA={id:'a',name:'Андрій',team:'Team A'}
const playerB={id:'b',name:'Іванна',team:'Team B'}
const stages=[7,8].map(order=>({id:`stage-${order}`,name:`Етап ${order}`,flag:'🏁',sort_order:order}))
const sessions=stages.flatMap(stage=>[
  {id:`qual-${stage.sort_order}`,type:'qual',committed:true,stage_id:stage.id,stages:stage},
  {id:`race-${stage.sort_order}`,type:'race',committed:true,stage_id:stage.id,stages:stage},
])
const row=(player,sessionId,fields={})=>({id:`${player}-${sessionId}`,player_id:player,session_id:sessionId,score:0,...fields})

test('scopes the qualifying journal to each player’s first evidenced race participation',()=>{
  const result=buildQualifyingAudit({
    players:[playerA,playerB],sessions,
    forecasts:[
      {player_id:'a',session_id:'race-8',predictions:{1:'Norris'}},
      {player_id:'b',session_id:'race-7',predictions:{1:'Piastri'}},
    ],
    assignments:[row('a','qual-7',{pilot_1:'Russell',pred_pos_1:1}),row('b','qual-8',{pilot_1:'Antonelli',pred_pos_1:2})],
  })
  const andrii=result.playerRows.find(item=>item.player.id==='a')
  const ivanna=result.playerRows.find(item=>item.player.id==='b')
  assert.deepEqual(andrii.stageRows.map(item=>item.session.id),['qual-8'])
  assert.equal(andrii.firstPlayedOrder,8)
  assert.deepEqual(ivanna.stageRows.map(item=>item.session.id),['qual-7','qual-8'])
  assert.equal(ivanna.stageRows[0].assignment,null)
  assert.equal(ivanna.missingCount,1)
})

test('uses saved score inputs for picks and flags repeats and unpositioned values',()=>{
  const result=buildQualifyingAudit({
    players:[playerB],sessions,
    forecasts:[{player_id:'b',session_id:'race-7',predictions:{1:'Piastri'}}],
    assignments:[
      row('b','qual-7',{pilot_1:'Ocon',pred_pos_1:4,scored_input:{pilot_1:'Ocon',pred_pos_1:4}}),
      row('b','qual-8',{pilot_1:'Camara',pred_pos_1:2,pilot_2:'Russell',pred_pos_2:null,scored_input:{pilot_1:'Camara',pred_pos_1:2,pilot_2:'Russell',pred_pos_2:null}}),
    ],
  })
  const player=result.playerRows[0]
  assert.equal(player.stageRows[1].picks[0].repeatedEarlier,true)
  assert.equal(player.stageRows[1].picks[1].unpositioned,true)
  assert.ok(player.stageRows[1].issues.some(issue=>issue.includes('Ocon')))
  assert.equal(player.pilotMap.has('Camara'),true)
})

test('falls back to the first committed qualifying record if no race submission is known',()=>{
  const result=buildQualifyingAudit({
    players:[playerA],sessions,
    assignments:[row('a','qual-8',{pilot_1:'Gasly',pred_pos_1:3})],
  })
  assert.equal(result.playerRows[0].firstPlayedOrder,8)
  assert.deepEqual(result.playerRows[0].stageRows.map(item=>item.session.id),['qual-8'])
})

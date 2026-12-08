import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CANDIDATE_2027, scoreCandidateRace, compareRaceRows, rankCandidateRace,
  rankCandidateSeason, fraction, addFractions, compareFractions, fractionToNumber,
  teamStatus, approvalThreshold, tallyTeamVotes,
} from '../src/lib/rules2027.js'
import { IsolatedVoteHarness, SYNTHETIC_TEST_ROSTER } from '../src/lib/vote2027TestHarness.js'

const predictions = Array.from({length:10},(_,i)=>`P${i+1}`)
const exact = {predictions,fastestLapPick:'P1',actualTopTen:predictions,actualFastestLap:'P1'}
const scoredRow = (participant, score, overrides={}) => ({participant,score,metrics:{exact:0,plus1:0,plus2:0,plus3:0,correctTopTenInclusion:10,...overrides}})

test('candidate metadata has only the agreed mechanics and a maximum of 62',()=>{
  assert.equal(CANDIDATE_2027.title,'Регламент основних гонок 2027: топ-10 + швидке коло')
  assert.equal(CANDIDATE_2027.race.maximumScore,62)
  assert.equal(CANDIDATE_2027.championshipPoints.length,15)
})

test('perfect top ten plus correct fastest lap is 62; wrong fastest lap is 60',()=>{
  assert.equal(scoreCandidateRace(exact).score,62)
  assert.equal(scoreCandidateRace({...exact,actualFastestLap:'P2'}).score,60)
})

test('all position-error boundaries are exact, and four-plus is zero',()=>{
  for(let error=0;error<=4;error++){
    const actual=[...predictions]
    const [pilot]=actual.splice(4,1)
    actual.splice(4+error,0,pilot)
    const result=scoreCandidateRace({...exact,actualTopTen:actual,fastestLapPick:'P10',actualFastestLap:'P9'})
    assert.equal(result.details[4].error,error)
    assert.equal(result.details[4].points,[6,3,2,1,0][error])
  }
})

test('pilot outside actual top ten scores zero even if numerically close',()=>{
  const result=scoreCandidateRace({...exact,actualTopTen:['P1','P2','P3','P4','P5','P6','P7','P8','P9','P10'].map(x=>`A-${x}`),fastestLapPick:'P1',actualFastestLap:'P1'})
  assert.equal(result.details[0].points,0)
  assert.equal(result.details[0].status,'outside-actual-top-10')
  assert.equal(result.score,2)
})

test('correct fastest lap outside actual top ten still earns two points',()=>{
  const result=scoreCandidateRace({...exact,fastestLapPick:'Outside',actualFastestLap:'Outside'})
  assert.equal(result.fastestLapPoints,2)
  assert.equal(result.score,62)
})

test('unknown official result remains preliminary, never substituted with zero',()=>{
  for(const input of [{...exact,actualTopTen:null},{...exact,actualFastestLap:null},{...exact,actualTopTen:['P1']}]){
    const result=scoreCandidateRace(input)
    assert.equal(result.complete,false)
    assert.equal(result.score,null)
    assert.equal(result.status,'preliminary')
  }
})

test('race tie-break evaluates each criterion in the requested order and only those criteria',()=>{
  const criteria=['score','exact','plus1','plus2','plus3','correctTopTenInclusion']
  for(const key of criteria){
    const a=scoredRow('A',100), b=scoredRow('B',100)
    if(key==='score') a.score=101
    else a.metrics[key]++
    assert.ok(compareRaceRows(a,b)<0,`${key} should rank A first`)
    assert.equal(compareRaceRows(b,a)>0,true)
  }
  const tiedA=scoredRow('A',10),tiedB=scoredRow('B',10)
  assert.equal(compareRaceRows(tiedA,tiedB),0)
})

test('two-way and three-way race ties share points exactly and skip occupied places',()=>{
  const before=Array.from({length:13},(_,i)=>scoredRow(`P${i+1}`,100-i))
  const tie=[scoredRow('Tie A',50),scoredRow('Tie B',50)]
  const after=scoredRow('Next',40)
  const ranked=rankCandidateRace([...before,...tie,after])
  const group=ranked.filter(r=>r.place===14)
  assert.equal(group.length,2)
  assert.deepEqual(group.map(r=>fractionToNumber(r.championshipPoints)),[1.5,1.5])
  assert.equal(ranked.find(r=>r.participant==='Next').place,16)
  assert.equal(fractionToNumber(ranked.find(r=>r.participant==='Next').championshipPoints),0)

  const trio=rankCandidateRace([...before,scoredRow('T1',50),scoredRow('T2',50),scoredRow('T3',50),scoredRow('Next17',40)])
  assert.equal(trio.filter(r=>r.place===14).length,3)
  assert.deepEqual(trio.filter(r=>r.place===14).map(r=>fractionToNumber(r.championshipPoints)),[1,1,1])
  assert.equal(trio.find(r=>r.participant==='Next17').place,17)
})

test('tie at P15/P16 includes the zero-point place; no rounding',()=>{
  const ranked=rankCandidateRace([
    ...Array.from({length:14},(_,i)=>scoredRow(`R${i+1}`,100-i)),
    scoredRow('Tie15',10),scoredRow('Tie16',10),scoredRow('Next',1),
  ])
  const group=ranked.filter(r=>r.place===15)
  assert.equal(group.length,2)
  assert.equal(fractionToNumber(group[0].championshipPoints),0.5)
  assert.equal(group[0].championshipPoints.n,1n)
  assert.equal(group[0].championshipPoints.d,2n)
  assert.equal(fractionToNumber(ranked.find(r=>r.participant==='Next').championshipPoints),0)
})

test('season ranking uses exact rational addition, then countback, then shared place',()=>{
  const races={
    one:[
      {participant:'A',place:1,championshipPoints:fraction(25)},
      {participant:'B',place:2,championshipPoints:fraction(20)},
    ],
    two:[
      {participant:'A',place:15,championshipPoints:fraction(1)},
      {participant:'B',place:10,championshipPoints:fraction(6)},
    ],
    three:[
      {participant:'C',place:3,championshipPoints:fraction(16)},
      {participant:'D',place:3,championshipPoints:fraction(16)},
    ],
  }
  const ranked=rankCandidateSeason(races)
  const a=ranked.find(r=>r.participant==='A'),b=ranked.find(r=>r.participant==='B')
  assert.equal(fractionToNumber(a.points),26)
  assert.equal(fractionToNumber(b.points),26)
  assert.equal(a.place,1)
  assert.equal(b.place,2)
  assert.equal(ranked.find(r=>r.participant==='C').place,3)
  assert.equal(ranked.find(r=>r.participant==='D').place,3)
  assert.equal(ranked.find(r=>r.participant==='C').seasonTieUnresolved,true)
})

test('fraction comparison has no floating-point equality errors',()=>{
  const exactHalf=addFractions(fraction(1,3),fraction(1,6))
  assert.equal(compareFractions(exactHalf,fraction(1,2)),0)
  assert.equal(compareFractions(fraction(999999999999999999n,3n),fraction(333333333333333333n)),0)
})

test('every two-voter team state is exact; incomplete pairs wait, disagreement abstains',()=>{
  assert.equal(teamStatus([null,null]),'waiting')
  assert.equal(teamStatus(['yes',null]),'waiting')
  assert.equal(teamStatus([null,'no']),'waiting')
  assert.equal(teamStatus(['yes','yes']),'yes')
  assert.equal(teamStatus(['no','no']),'no')
  assert.equal(teamStatus(['yes','no']),'abstain')
  assert.equal(teamStatus(['no','yes']),'abstain')
})

test('strict majority threshold and completed result: 6/10 passes, 5/10 does not',()=>{
  assert.equal(approvalThreshold(10),6)
  const make=(yes, abstain, no)=>[
    ...Array.from({length:yes},(_,i)=>({team:`Y${i}`,players:[],votes:['yes','yes']})),
    ...Array.from({length:abstain},(_,i)=>({team:`A${i}`,players:[],votes:['yes','no']})),
    ...Array.from({length:no},(_,i)=>({team:`N${i}`,players:[],votes:['no','no']})),
  ]
  const passed=tallyTeamVotes(make(6,2,2))
  assert.equal(passed.allSubmitted,true)
  assert.equal(passed.accepted,true)
  assert.deepEqual(passed.counts,{yes:6,abstain:2,no:2,waiting:0})
  const five=tallyTeamVotes(make(5,3,2))
  assert.equal(five.accepted,false)
  assert.equal(five.requiredYes,6)
  assert.equal(five.counts.yes+five.counts.abstain+five.counts.no,10)
  const fewer=tallyTeamVotes(make(4,5,1))
  assert.equal(fewer.accepted,false)
})

test('partial team pairs do not count as abstentions or final team votes',()=>{
  const tally=tallyTeamVotes([
    {team:'Alpha',players:[],votes:['yes','yes']},
    {team:'Beta',players:[],votes:['no',null]},
  ])
  assert.equal(tally.allSubmitted,false)
  assert.equal(tally.counts.waiting,1)
  assert.equal(tally.counts.abstain,0)
  assert.equal(tally.accepted,false)
})

test('synthetic vote harness freezes roster, supports changing own ballot and no duplicate voters',async()=>{
  const mutable=[{team:'Test A',players:[{id:'T-A',name:'Alpha'},{id:'T-B',name:'Beta'}]}]
  const engine=new IsolatedVoteHarness(mutable)
  mutable[0].players[0].name='changed-after-snapshot'
  assert.equal(engine.state('T-A').teammate_name,'Beta')
  await engine.cast('T-A','yes')
  await engine.cast('T-A','yes')
  assert.equal(engine.state('T-A').submitted_count,1)
  await engine.cast('T-A','no')
  assert.equal(engine.state('T-A').my_choice,'no')
  assert.equal(engine.state('T-A').submitted_count,1)
})

test('opposite vote requires confirmation, stale confirmation is rechecked by the server model',async()=>{
  const engine=new IsolatedVoteHarness()
  await engine.cast('TEST-A1','yes')
  const prompt=await engine.cast('TEST-A2','no')
  assert.equal(prompt.needs_confirmation,true)
  assert.equal(prompt.teammate_choice,'yes')
  assert.equal(engine.state('TEST-A2').my_choice,null)
  await engine.cast('TEST-A1','no')
  const stale=await engine.cast('TEST-A2','no',{confirmed:true,confirmedTeammateChoice:'yes'})
  assert.equal(stale.needs_confirmation,false)
  assert.equal(stale.state.team_status,'no')
})

test('concurrent pair requests cannot bypass opposite-vote confirmation',async()=>{
  const engine=new IsolatedVoteHarness()
  const [a,b]=await Promise.all([
    engine.cast('TEST-A1','yes'),
    engine.cast('TEST-A2','no'),
  ])
  assert.equal(engine.state('TEST-A1').submitted_count,1)
  assert.equal([a,b].filter(result=>result.needs_confirmation).length,1)
})

test('last concurrent ballot finalizes exactly once and closed ballots reject updates',async()=>{
  const roster=Array.from({length:10},(_,i)=>({team:`Team ${String(i).padStart(2,'0')}`,players:[{id:`p${i}a`,name:`Player ${i}a`},{id:`p${i}b`,name:`Player ${i}b`}]}))
  const engine=new IsolatedVoteHarness(roster)
  const yesTeams=new Set([0,1,2,3,4,5])
  const all=roster.flatMap((team,index)=>team.players.map(player=>engine.cast(player.id,yesTeams.has(index)?'yes':'no')))
  const results=await Promise.all(all)
  assert.equal(engine.closed,true)
  assert.equal(engine.finalizationCount,1)
  assert.equal(engine.finalResult.accepted,true)
  assert.equal(engine.finalResult.requiredYes,6)
  assert.equal(engine.state('p0a').submitted_count,20)
  await assert.rejects(engine.cast('p0a','no'),/завершене/)
  assert.equal(engine.finalizationCount,1)
  assert.deepEqual(engine.finalResult.teams.map(team=>team.status),Array(6).fill('yes').concat(Array(4).fill('no')))
})

test('5/10 does not pass even with abstentions and an incomplete vote never closes early',async()=>{
  const roster=Array.from({length:10},(_,i)=>({team:`Team ${i}`,players:[{id:`x${i}a`,name:`X${i}A`},{id:`x${i}b`,name:`X${i}B`}]}))
  const engine=new IsolatedVoteHarness(roster)
  for(let i=0;i<5;i++){await engine.cast(`x${i}a`,'yes');await engine.cast(`x${i}b`,'yes')}
  for(let i=5;i<8;i++){
    await engine.cast(`x${i}a`,'yes')
    const prompt=await engine.cast(`x${i}b`,'no')
    assert.equal(prompt.needs_confirmation,true)
    await engine.cast(`x${i}b`,'no',{confirmed:true,confirmedTeammateChoice:'yes'})
  }
  assert.equal(engine.closed,false)
  assert.equal(engine.finalizationCount,0)
  for(let i=8;i<10;i++){await engine.cast(`x${i}a`,'no');await engine.cast(`x${i}b`,'no')}
  assert.equal(engine.closed,true)
  assert.equal(engine.finalResult.accepted,false)
  assert.equal(engine.finalResult.counts.yes,5)
  assert.equal(engine.finalResult.counts.abstain,3)
  assert.equal(engine.finalResult.requiredYes,6)
})

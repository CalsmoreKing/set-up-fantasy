import test from 'node:test'
import assert from 'node:assert/strict'
import { DEMO_EVENTS, DEMO_PLAYERS, getSeasonData, sampleForecast } from './data.js'
import { rankEventResults, rankSeasonResults, scoreRaceForecast } from './model.js'

test('candidate scoring reaches 62 only from ten exact picks plus the fastest-lap bonus', () => {
  const topTen = Array.from({ length: 10 }, (_, i) => `d${i + 1}`)
  const scored = scoreRaceForecast(topTen, 'd1', topTen, 'd1')
  assert.equal(scored.valid, true)
  assert.equal(scored.positionalRating, 60)
  assert.equal(scored.fastestLapPoints, 2)
  assert.equal(scored.rating, 62)
})

test('missing, repeated and outside-top-ten predictions remain distinct and do not earn position points', () => {
  const topTen = Array.from({ length: 10 }, (_, i) => `d${i + 1}`)
  const outside = ['d11', ...topTen.slice(1)]
  const scored = scoreRaceForecast(outside, 'd12', topTen, 'd12')
  assert.equal(scored.positionRows[0].points, 0)
  assert.equal(scored.fastestLapPoints, 2)
  assert.equal(scored.rating, 56)
  assert.equal(scored.positionalRating, 54)
  assert.equal(scoreRaceForecast([...topTen.slice(0, 9), ''], '', topTen, 'd1').complete, false)
  assert.equal(scoreRaceForecast([...topTen.slice(0, 9), 'd1'], '', topTen, 'd1').unique, false)
})

test('unknown classification or fastest-lap result stays provisional instead of becoming zero', () => {
  const picks = Array.from({ length: 10 }, (_, i) => `d${i + 1}`)
  const unknownClassification = scoreRaceForecast(picks, 'd1', null, 'd1')
  assert.equal(unknownClassification.rating, null)
  assert.equal(unknownClassification.positionRows[0].points, null)
  const unknownFastest = scoreRaceForecast(picks, 'd1', picks, null)
  assert.equal(unknownFastest.positionalRating, 60)
  assert.equal(unknownFastest.fastestLapPoints, null)
  assert.equal(unknownFastest.ratingKnown, false)
  const ranked = rankEventResults([{ id: 'pending', rating: null }, { id: 'known', rating: 10, exact: 1, plus1: 0, plus2: 0, plus3: 0, inTopTen: 5 }])
  assert.equal(ranked[0].id, 'known')
  assert.equal(ranked[1].provisional, true)
  assert.equal(ranked[1].championshipPoints, null)
})

test('race ranking shares averaged championship points across occupied places', () => {
  const ranked = rankEventResults([
    { id: 'a', rating: 20, exact: 1, plus1: 0, plus2: 0, plus3: 0, inTopTen: 10 },
    { id: 'b', rating: 20, exact: 1, plus1: 0, plus2: 0, plus3: 0, inTopTen: 10 },
    { id: 'c', rating: 18, exact: 0, plus1: 1, plus2: 0, plus3: 0, inTopTen: 9 },
  ])
  assert.equal(ranked[0].place, 1)
  assert.equal(ranked[1].place, 1)
  assert.equal(ranked[0].championshipPoints, 22.5)
  assert.equal(ranked[1].championshipPoints, 22.5)
  assert.equal(ranked[2].place, 3)
  assert.equal(ranked[2].championshipPoints, 16)
})

test('exact season ties are shared and equal candidate forecasts produce deterministic standings', () => {
  const season = rankSeasonResults([
    { id: 'a', championshipPoints: 25, placeCounts: { 1: 1 } },
    { id: 'b', championshipPoints: 25, placeCounts: { 1: 1 } },
    { id: 'c', championshipPoints: 20, placeCounts: { 2: 1 } },
  ])
  assert.equal(season[0].rank, 1)
  assert.equal(season[1].rank, 1)
  assert.equal(season[2].rank, 3)
  for (let eventIndex = 0; eventIndex < DEMO_EVENTS.length; eventIndex += 1) {
    for (let playerIndex = 0; playerIndex < DEMO_PLAYERS.length; playerIndex += 1) {
      const forecast = sampleForecast(eventIndex, playerIndex)
      assert.equal(new Set(forecast.picks).size, 10)
      const event = DEMO_EVENTS[eventIndex]
      const score = scoreRaceForecast(forecast.picks, forecast.fastestLapPick, event.actualTopTen, event.actualFastestLap)
      assert.ok(score.rating >= 0 && score.rating <= 62)
    }
  }
  const standings = getSeasonData()
  assert.equal(standings.players.length, DEMO_PLAYERS.length)
  assert.equal(standings.teams.length, 4)
  assert.ok(standings.players.every(player => Number.isFinite(player.championshipPoints)))
})

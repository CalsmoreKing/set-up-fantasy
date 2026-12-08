const normalize = value => String(value || '').trim().toLocaleLowerCase('uk')

export function orderedResults(results) {
  if (Array.isArray(results)) return results.filter(Boolean)
  if (!results || typeof results !== 'object') return []
  return Object.entries(results)
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([, pilot]) => pilot)
    .filter(Boolean)
}

function predictedAt(predictions, position) {
  if (Array.isArray(predictions)) return predictions[position - 1]
  return predictions?.[String(position)] ?? predictions?.[position] ?? ''
}

function getPlayerStats(player) {
  return {
    player,
    exact: 0,
    attempts: 0,
    perfectPodiums: 0,
    fastLapHits: 0,
    fastLapAttempts: 0,
    overtakeHits: 0,
    overtakeAttempts: 0,
    weekendPoints: new Map(),
  }
}

function addWeekendPoints(stats, session, score) {
  if (!session?.stage_id || score == null) return
  const stage = Array.isArray(session.stages) ? session.stages[0] : session.stages
  const current = stats.weekendPoints.get(session.stage_id) || {
    stageId: session.stage_id,
    stageName: stage?.name || 'Гран-прі',
    sortOrder: Number(stage?.sort_order) || 0,
    points: 0,
  }
  current.points += Number(score) || 0
  stats.weekendPoints.set(session.stage_id, current)
}

export function buildSeasonHighlights(players = [], sessions = [], forecasts = [], qualifyingAssignments = []) {
  const statsByPlayer = new Map((players || []).map(player => [player.id, getPlayerStats(player)]))
  const sessionsById = new Map((sessions || []).filter(session => session?.committed).map(session => [session.id, session]))

  for (const row of forecasts || []) {
    const stats = statsByPlayer.get(row.player_id)
    const session = sessionsById.get(row.session_id)
    if (!stats || !session || !['race', 'sprint'].includes(session.type)) continue
    addWeekendPoints(stats, session, row.score)

    const actual = orderedResults(session.results)
    const slots = session.type === 'sprint' ? 5 : 10
    let predictedTopThree = []
    for (let position = 1; position <= slots; position++) {
      const pilot = predictedAt(row.predictions, position)
      if (!pilot) continue
      stats.attempts += 1
      if (position <= 3 && session.type === 'race') predictedTopThree.push(pilot)
      if (normalize(pilot) === normalize(actual[position - 1])) stats.exact += 1
    }

    if (session.type === 'race' && predictedTopThree.length === 3 && new Set(predictedTopThree.map(normalize)).size === 3) {
      const actualTopThree = actual.slice(0, 3)
      if (actualTopThree.length === 3 && new Set(actualTopThree.map(normalize)).size === 3
        && predictedTopThree.every(pilot => actualTopThree.some(actualPilot => normalize(actualPilot) === normalize(pilot)))) {
        stats.perfectPodiums += 1
      }
    }

    if (row.fl_pick) {
      stats.fastLapAttempts += 1
      if (normalize(row.fl_pick) === normalize(session.fl_pilot)) stats.fastLapHits += 1
    }
    if (row.ov_pick) {
      stats.overtakeAttempts += 1
      if (normalize(row.ov_pick) === normalize(session.ov_pilot)) stats.overtakeHits += 1
    }
  }

  for (const row of qualifyingAssignments || []) {
    const stats = statsByPlayer.get(row.player_id)
    const session = sessionsById.get(row.session_id)
    if (!stats || !session || session.type !== 'qual') continue
    addWeekendPoints(stats, session, row.score)
    const actual = orderedResults(session.results)
    for (let slot = 1; slot <= 22; slot++) {
      const pilot = row[`pilot_${slot}`]
      const position = Number(row[`pred_pos_${slot}`])
      if (!pilot || !Number.isInteger(position) || position < 1 || position > 22) continue
      stats.attempts += 1
      if (normalize(pilot) === normalize(actual[position - 1])) stats.exact += 1
    }
  }

  const all = [...statsByPlayer.values()]
  const accuracyPool = all.filter(item => item.attempts >= 40)
  const bestAccuracy = [...(accuracyPool.length ? accuracyPool : all)]
    .filter(item => item.attempts > 0)
    .sort((a, b) => (b.exact / b.attempts) - (a.exact / a.attempts) || b.exact - a.exact)[0] || null
  const mostExact = [...all].sort((a, b) => b.exact - a.exact || (b.attempts ? b.exact / b.attempts : 0) - (a.attempts ? a.exact / a.attempts : 0))[0] || null
  const mostPerfectPodiums = [...all].sort((a, b) => b.perfectPodiums - a.perfectPodiums || b.exact - a.exact)[0] || null
  const bestFastLapCaller = [...all].sort((a, b) => b.fastLapHits - a.fastLapHits || (b.fastLapAttempts ? b.fastLapHits / b.fastLapAttempts : 0) - (a.fastLapAttempts ? a.fastLapHits / a.fastLapAttempts : 0))[0] || null
  const bestOvertakeCaller = [...all].sort((a, b) => b.overtakeHits - a.overtakeHits || (b.overtakeAttempts ? b.overtakeHits / b.overtakeAttempts : 0) - (a.overtakeAttempts ? a.overtakeHits / a.overtakeAttempts : 0))[0] || null
  let bestWeekend = null
  for (const item of all) {
    for (const weekend of item.weekendPoints.values()) {
      if (!bestWeekend || weekend.points > bestWeekend.points) bestWeekend = { ...weekend, player: item.player }
    }
  }

  return { bestAccuracy, mostExact, mostPerfectPodiums, bestFastLapCaller, bestOvertakeCaller, bestWeekend }
}

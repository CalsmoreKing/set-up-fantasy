import {
  PILOT_TEAM_ROSTER,
  TEAM_RESERVE_PILOTS_2026,
  QUALIFYING_REUSE_START_ORDER,
  qualifyingPilotPairs,
  qualifyingPilotSlotKey,
} from './roster.js'

const hasPrediction = row => Object.values(row?.predictions || {}).some(Boolean)
const stageOrderOf = session => Number(session?.stages?.sort_order ?? session?.stage_sort_order)
const stageNameOf = session => session?.stages?.name || session?.stage_name || 'Етап'

function firstQualifyingOrder(assignments, sessionsById, playerId) {
  const orders = (assignments || []).filter(row => row.player_id === playerId).flatMap(row => {
    const session = sessionsById.get(row.session_id) || row.sessions
    const order = stageOrderOf(session)
    const submitted = qualifyingPilotPairs(row.scored_input || row).some(([pilot,position]) => pilot || Number(position) > 0)
    return session?.type === 'qual' && session?.committed && Number.isFinite(order) && submitted ? [order] : []
  })
  return orders.length ? Math.min(...orders) : Infinity
}

function pilotsForAssignment(assignment, scored) {
  const source = scored && assignment?.scored_input && typeof assignment.scored_input === 'object'
    ? assignment.scored_input
    : assignment
  return qualifyingPilotPairs(source).flatMap(([rawPilot,rawPosition],index) => {
    const pilot = String(rawPilot || '').trim()
    const position = rawPosition !== null && rawPosition !== undefined && String(rawPosition).trim() !== '' && Number(rawPosition) > 0
      ? Number(rawPosition)
      : null
    return pilot || position ? [{pilot,position,slot:index+1}] : []
  })
}

function teamForPilot(pilot) {
  return PILOT_TEAM_ROSTER.find(({team,drivers}) => drivers.includes(pilot) || (TEAM_RESERVE_PILOTS_2026[team] || []).includes(pilot))?.team || 'Інші'
}

export function buildQualifyingAudit({players=[],sessions=[],assignments=[],forecasts=[],changes=[]}={}) {
  const sessionsById = new Map(sessions.map(session => [session.id,session]))
  const firstRaceOrderByPlayer = new Map(players.map(player => {
    const orders = forecasts.filter(row => row.player_id === player.id && hasPrediction(row)).map(row => {
      const session = sessionsById.get(row.session_id) || row.sessions
      return session?.type === 'race' && session?.committed ? stageOrderOf(session) : Infinity
    }).filter(Number.isFinite)
    return [player.id,orders.length ? Math.min(...orders) : Infinity]
  }))
  const completedSessions = sessions
    .filter(session => session.type === 'qual' && session.committed && stageOrderOf(session) >= QUALIFYING_REUSE_START_ORDER)
    .sort((a,b) => stageOrderOf(a)-stageOrderOf(b))
  const draftSessions = sessions
    .filter(session => session.type === 'qual' && !session.committed && stageOrderOf(session) >= QUALIFYING_REUSE_START_ORDER)
    .sort((a,b) => stageOrderOf(a)-stageOrderOf(b))

  const playerRows = players.map(player => {
    let firstPlayedOrder = firstRaceOrderByPlayer.get(player.id) ?? Infinity
    if (!Number.isFinite(firstPlayedOrder)) firstPlayedOrder = firstQualifyingOrder(assignments,sessionsById,player.id)
    const stageRows = completedSessions.filter(session => stageOrderOf(session) >= firstPlayedOrder).map(session => {
      const matches = assignments.filter(row => row.player_id === player.id && row.session_id === session.id)
      const assignment = matches[0] || null
      const picks = pilotsForAssignment(assignment,true)
      const issues = []
      if (matches.length > 1) issues.push(`${matches.length} збережені рядки для одного етапу`)
      if (assignment && !picks.length) issues.push('Рядок є, але в ньому немає збережених пілотів або позицій')
      for (const pick of picks) {
        pick.unpositioned = Boolean(pick.pilot && !pick.position)
        pick.orphanPosition = Boolean(!pick.pilot && pick.position)
        pick.repeatedEarlier = false
        pick.repeatedThisStage = false
        if (pick.unpositioned) issues.push(`${pick.pilot}: у зарахованому етапі немає позиції`)
        if (pick.orphanPosition) issues.push(`P${pick.position}: позиція без пілота`)
      }
      return {
        session,
        assignment,
        picks,
        issues,
        score: assignment && assignment.score !== null && assignment.score !== undefined ? Number(assignment.score) || 0 : null,
        hasScoredSnapshot: Boolean(assignment?.scored_input),
      }
    })

    const usedSlots = new Set()
    for (const row of stageRows) {
      for (const pick of row.picks) {
        if (!pick.pilot || !pick.position) continue
        const slot = qualifyingPilotSlotKey(pick.pilot,changes)
        pick.repeatedEarlier = usedSlots.has(slot)
        pick.repeatedThisStage = row.picks.slice(0,row.picks.indexOf(pick)).some(previous => previous.pilot && previous.position && qualifyingPilotSlotKey(previous.pilot,changes) === slot)
        if (pick.repeatedEarlier || pick.repeatedThisStage) row.issues.push(`${pick.pilot}: повтор слот-пілота ${slot}`)
        usedSlots.add(slot)
      }
    }

    const draftRows = draftSessions.filter(session => stageOrderOf(session) >= firstPlayedOrder).map(session => {
      const matches = assignments.filter(row => row.player_id === player.id && row.session_id === session.id)
      const assignment = matches[0] || null
      return {session,assignment,picks:pilotsForAssignment(assignment,false),issues:[]}
    }).filter(row => row.picks.length > 0)

    const pilotMap = new Map()
    for (const [kind,rows] of [['saved',stageRows],['draft',draftRows]]) {
      for (const row of rows) for (const pick of row.picks) {
        if (!pick.pilot) continue
        if (!pilotMap.has(pick.pilot)) pilotMap.set(pick.pilot,{pilot:pick.pilot,team:teamForPilot(pick.pilot),events:[]})
        pilotMap.get(pick.pilot).events.push({
          key:`${kind}-${row.session.id}-${pick.slot}`,
          kind,
          stage:stageNameOf(row.session),
          flag:row.session.stages?.flag || '',
          position:pick.position,
        })
      }
    }
    const teamOrder = new Map(PILOT_TEAM_ROSTER.map((row,index) => [row.team,index]))
    const pilotTeams = [...new Set([...pilotMap.values()].map(row => row.team))]
      .sort((a,b) => (teamOrder.get(a) ?? 999)-(teamOrder.get(b) ?? 999) || a.localeCompare(b,'uk'))

    return {
      player,
      firstPlayedOrder,
      firstPlayedStage: sessions.find(session => stageOrderOf(session) === firstPlayedOrder)?.stages || null,
      stageRows,
      draftRows,
      pilotMap,
      pilotTeams,
      recordedCount:stageRows.filter(row => row.picks.some(pick => pick.pilot || pick.position)).length,
      missingCount:stageRows.filter(row => !row.picks.some(pick => pick.pilot || pick.position)).length,
      reviewCount:stageRows.reduce((sum,row) => sum+row.issues.length,0),
      draftPickCount:draftRows.reduce((sum,row) => sum+row.picks.filter(pick => pick.pilot).length,0),
    }
  })

  const teams = [...new Set(playerRows.map(row => row.player.team || 'Без команди'))]
    .sort((a,b) => a.localeCompare(b,'uk'))
  return {playerRows,teams,completedSessions,draftSessions}
}

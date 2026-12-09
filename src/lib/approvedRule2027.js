export const APPROVED_RULE_2027 = Object.freeze({
  candidate_id: 'main-race-2027-top10-fast-lap',
  candidate_hash: 'df4b7956114b438458b3855b9925aa778ee265663a1722caf102b7bea8f8893f',
  accepted: true,
  counts: Object.freeze({ no: 0, yes: 9, abstain: 1 }),
  required_yes: 6,
  team_count: 10,
  elector_count: 20,
  closed_at: '2026-12-09T20:03:24.650809+00:00',
  teams: Object.freeze([
    Object.freeze({ team_name: 'Альфа Ромео', status: 'yes' }),
    Object.freeze({ team_name: 'Астон Мартін', status: 'yes' }),
    Object.freeze({ team_name: 'Ауді', status: 'yes' }),
    Object.freeze({ team_name: 'Макларен', status: 'yes' }),
    Object.freeze({ team_name: 'Мерседес', status: 'yes' }),
    Object.freeze({ team_name: 'Порше', status: 'yes' }),
    Object.freeze({ team_name: 'Ред Булл', status: 'yes' }),
    Object.freeze({ team_name: 'Ред Булл Рейсінг', status: 'yes' }),
    Object.freeze({ team_name: 'Феррарі', status: 'yes' }),
    Object.freeze({ team_name: 'Альпін', status: 'abstain' }),
  ]),
})

const sameCounts = (left, right) => ['yes', 'no', 'abstain'].every(key => Number(left?.[key]) === right[key])
const normalizeTeams = teams => (teams || []).map(({ team_name, status }) => `${team_name}:${status}`).sort()

export function verifyApprovedRuleRecord(state) {
  const result = state?.final_result || state?.public_result || null
  const checks = {
    phaseClosed: state?.phase === 'closed' && state?.is_closed === true,
    candidateId: state?.candidate_id === APPROVED_RULE_2027.candidate_id && result?.candidate_id === APPROVED_RULE_2027.candidate_id,
    storedHash: state?.candidate_hash === APPROVED_RULE_2027.candidate_hash,
    finalHash: result?.candidate_hash === APPROVED_RULE_2027.candidate_hash,
    accepted: result?.accepted === true,
    counts: sameCounts(result?.counts, APPROVED_RULE_2027.counts),
    threshold: Number(result?.required_yes) === APPROVED_RULE_2027.required_yes,
    electorCount: Number(state?.elector_count) === APPROVED_RULE_2027.elector_count,
    teamCount: Number(result?.team_count) === APPROVED_RULE_2027.team_count,
    timestamp: state?.closed_at === APPROVED_RULE_2027.closed_at && result?.closed_at === APPROVED_RULE_2027.closed_at,
    frozenTeamOutcomes: JSON.stringify(normalizeTeams(result?.teams)) === JSON.stringify(normalizeTeams(APPROVED_RULE_2027.teams)),
  }
  return { ok: Object.values(checks).every(Boolean), checks, result }
}

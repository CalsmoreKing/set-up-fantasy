import test from 'node:test'
import assert from 'node:assert/strict'
import { APPROVED_RULE_2027, verifyApprovedRuleRecord } from './approvedRule2027.js'

const verifiedServerState = {
  phase: 'closed', is_closed: true, candidate_id: APPROVED_RULE_2027.candidate_id,
  candidate_hash: APPROVED_RULE_2027.candidate_hash, closed_at: APPROVED_RULE_2027.closed_at,
  elector_count: APPROVED_RULE_2027.elector_count,
  final_result: {
    ...APPROVED_RULE_2027, teams: [...APPROVED_RULE_2027.teams],
    counts: { ...APPROVED_RULE_2027.counts },
  },
}

test('the frozen server decision matches the owner-provided 2027 result and exact timestamp', () => {
  const verification = verifyApprovedRuleRecord(verifiedServerState)
  assert.equal(verification.ok, true)
  assert.equal(verification.checks.timestamp, true)
  assert.equal(APPROVED_RULE_2027.closed_at, '2026-12-09T20:03:24.650809+00:00')
})

test('the decision archive rejects a changed candidate hash, count, or frozen team outcome', () => {
  for (const change of [
    state => { state.final_result.candidate_hash = 'tampered' },
    state => { state.final_result.counts.no = 1 },
    state => { state.final_result.teams[0].status = 'no' },
    state => { state.final_result.closed_at = '2026-12-09T20:03:24Z' },
  ]) {
    const state = structuredClone(verifiedServerState)
    change(state)
    assert.equal(verifyApprovedRuleRecord(state).ok, false)
  }
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { confirmLocalTeamDraft, makeLocalTeamDraft } from './teamWorkspaceModel.js'

const existingTeams = [{ id: 'honda', name: 'Honda', members: ['self', 'yar'] }]
const startingState = {
  teamId: 'honda',
  user: { id: 'self', seasonTeamId: 'honda' },
  localTeam: null,
  localTeamDraft: null,
  claimedPastPlayers: [],
  adminResult: {},
}

test('team creation saves a draft without changing current team membership or publishing a vacancy', () => {
  const result = makeLocalTeamDraft(startingState, { name: 'Apex Horizon', color: '#e86448' }, existingTeams)
  assert.equal(result.ok, true)
  assert.equal(result.state.localTeamDraft.status, 'draft')
  assert.deepEqual(result.state.localTeamDraft.members, [])
  assert.equal(result.state.localTeam, null)
  assert.equal(result.state.teamId, 'honda')
  assert.equal(result.state.user.seasonTeamId, 'honda')
  assert.deepEqual(result.state.claimedPastPlayers, startingState.claimedPastPlayers)
  assert.deepEqual(result.state.adminResult, startingState.adminResult)
})

test('duplicate names, blank names, and a second local draft are rejected', () => {
  assert.equal(makeLocalTeamDraft(startingState, { name: '   ' }, existingTeams).ok, false)
  assert.equal(makeLocalTeamDraft(startingState, { name: ' hONDA ' }, existingTeams).ok, false)
  assert.equal(makeLocalTeamDraft({ ...startingState, localTeamDraft: { id: 'local-team-draft' } }, { name: 'New Name' }, existingTeams).ok, false)
})

test('final team creation requires an explicit confirmation and moves only the current player', () => {
  const draft = makeLocalTeamDraft(startingState, { name: 'Apex Horizon', color: '#e86448' }, existingTeams).state
  assert.equal(confirmLocalTeamDraft(draft, false).ok, false)
  const finalized = confirmLocalTeamDraft(draft, true)
  assert.equal(finalized.ok, true)
  assert.equal(finalized.state.user.seasonTeamId, 'local-team')
  assert.deepEqual(finalized.state.localTeam.members, ['self'])
  assert.equal(finalized.state.localTeam.status, 'private')
  assert.equal(finalized.state.localTeam.confirmedLocally, true)
  assert.deepEqual(existingTeams[0].members, ['self', 'yar'])
  assert.equal(finalized.state.claimedPastPlayers.length, 0)
  assert.deepEqual(finalized.state.adminResult, {})
})

test('a confirmed local team cannot be silently duplicated or confirmed twice', () => {
  const draft = makeLocalTeamDraft(startingState, { name: 'Apex Horizon' }, existingTeams).state
  const finalized = confirmLocalTeamDraft(draft, true).state
  assert.equal(makeLocalTeamDraft(finalized, { name: 'Another Name' }, existingTeams).ok, false)
  assert.equal(confirmLocalTeamDraft(finalized, true).ok, false)
})

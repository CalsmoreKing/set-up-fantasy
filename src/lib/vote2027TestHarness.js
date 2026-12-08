import { tallyTeamVotes } from './rules2027.js'

// Isolated in-memory test harness. It only accepts synthetic IDs/names and is never used by vote2027Api.
export const SYNTHETIC_TEST_ROSTER = Object.freeze([
  { team: 'Тестова команда А', players: [{ id: 'TEST-A1', name: 'Тест-гравець 1' }, { id: 'TEST-A2', name: 'Тест-гравець 2' }] },
  { team: 'Тестова команда Б', players: [{ id: 'TEST-B1', name: 'Тест-гравець 3' }, { id: 'TEST-B2', name: 'Тест-гравець 4' }] },
])

export class IsolatedVoteHarness {
  constructor(roster = SYNTHETIC_TEST_ROSTER) {
    if (!roster.length || roster.some(team => team.players.length !== 2)) throw new Error('Тестовий реєстр має містити пари.')
    this.roster = structuredClone(roster)
    this.electors = new Map(this.roster.flatMap(team => team.players.map(player => [player.id, { ...player, team: team.team }])))
    this.ballots = new Map()
    this.closed = false
    this.finalizationCount = 0
    this.lock = Promise.resolve()
  }

  async cast(playerId, choice, { confirmed = false, confirmedTeammateChoice = null } = {}) {
    const run = async () => {
      if (choice !== 'yes' && choice !== 'no') throw new Error('Неприпустимий вибір.')
      if (this.closed) throw new Error('Тестове голосування завершене.')
      const elector = this.electors.get(playerId)
      if (!elector) throw new Error('Тестовий ID не входить до зафіксованого складу.')
      const teammate = this.roster.find(team => team.team === elector.team).players.find(row => row.id !== playerId)
      const teammateChoice = this.ballots.get(teammate.id) ?? null
      if (teammateChoice && teammateChoice !== choice && (!confirmed || confirmedTeammateChoice !== teammateChoice)) {
        return { needs_confirmation: true, teammate_choice: teammateChoice, state: this.state(playerId) }
      }
      this.ballots.set(playerId, choice)
      const closedNow = this.ballots.size === this.electors.size
      if (closedNow && !this.closed) {
        const result = tallyTeamVotes(this.roster.map(team => ({ team: team.team, players: team.players.map(p => p.name), votes: team.players.map(p => this.ballots.get(p.id) ?? null) })))
        this.finalizationCount++
        this.finalResult = { ...result, accepted: result.counts.yes >= result.requiredYes, candidate_hash: 'TEST-ONLY-NOT-A-PRODUCTION-HASH' }
        this.closed = true
      }
      return { needs_confirmation: false, closed_now: closedNow, state: this.state(playerId) }
    }
    const result = this.lock.then(run, run)
    this.lock = result.then(() => undefined, () => undefined)
    return result
  }

  state(playerId) {
    const elector = this.electors.get(playerId)
    const ownTeam = elector && this.roster.find(team => team.team === elector.team)
    const teammate = ownTeam?.players.find(player => player.id !== playerId)
    const rows = this.roster.map(team => ({ team: team.team, players: team.players.map(player => player.name), votes: team.players.map(player => this.ballots.get(player.id) ?? null) }))
    return {
      phase: this.closed ? 'closed' : 'open',
      is_elector: Boolean(elector),
      team_name: ownTeam?.team ?? null,
      my_choice: this.ballots.get(playerId) ?? null,
      teammate_name: teammate?.name ?? null,
      teammate_choice: teammate ? this.ballots.get(teammate.id) ?? null : null,
      submitted_count: this.ballots.size,
      elector_count: this.electors.size,
      team_status: ownTeam ? this.finalResult?.teams.find(row => row.team === ownTeam.team)?.status ?? (this.ballots.get(playerId) && teammate && this.ballots.get(teammate.id) ? this.ballots.get(playerId) === this.ballots.get(teammate.id) ? this.ballots.get(playerId) : 'abstain' : 'waiting') : null,
      final_result: this.closed ? this.finalResult : null,
      internalTestTeamRows: rows,
    }
  }
}

export const CANDIDATE_2027 = Object.freeze({
  id: 'main-race-2027-top10-fast-lap',
  title: 'Регламент основних гонок 2027: топ-10 + швидке коло',
  version: 1,
  scope: 'Основні гонки 2027. Спринти, кваліфікації та інші категорії не змінюються.',
  race: Object.freeze({
    positions: 10,
    positionErrorPoints: Object.freeze([6, 3, 2, 1, 0]),
    fastestLapPoints: 2,
    maximumScore: 62,
  }),
  championshipPoints: Object.freeze([25, 20, 16, 13, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]),
  raceTieBreak: Object.freeze(['score', 'exact', 'plus1', 'plus2', 'plus3', 'correctTopTenInclusion', 'shared-place']),
  seasonTieBreak: 'total championship points, then counts of P1, P2, P3, ... for every assigned place; exact equality shares place',
})

const abs = n => n < 0n ? -n : n
function gcd(a, b) { a = abs(a); b = abs(b); while (b) [a, b] = [b, a % b]; return a || 1n }
export function fraction(numerator, denominator = 1) {
  let n = BigInt(numerator), d = BigInt(denominator)
  if (d === 0n) throw new Error('Fraction denominator must be non-zero')
  if (d < 0n) { n = -n; d = -d }
  const divisor = gcd(n, d)
  return { n: n / divisor, d: d / divisor }
}
export function addFractions(a, b) { return fraction(a.n * b.d + b.n * a.d, a.d * b.d) }
export function compareFractions(a, b) { const delta = a.n * b.d - b.n * a.d; return delta === 0n ? 0 : delta > 0n ? 1 : -1 }
export function fractionToNumber(value) { return Number(value.n) / Number(value.d) }
export function serializeFraction(value) { return { numerator: value.n.toString(), denominator: value.d.toString(), value: fractionToNumber(value) } }

function assertUniquePicks(picks) {
  if (!Array.isArray(picks) || picks.length !== 10 || picks.some(p => typeof p !== 'string' || !p.trim()) || new Set(picks).size !== 10) {
    throw new Error('Потрібні десять різних пілотів на P1–P10.')
  }
}

export function scoreCandidateRace({ predictions, fastestLapPick, actualTopTen, actualFastestLap }) {
  assertUniquePicks(predictions)
  if (typeof fastestLapPick !== 'string' || !fastestLapPick.trim()) throw new Error('Потрібен прогноз швидкого кола.')
  const actualKnown = Array.isArray(actualTopTen) && actualTopTen.length === 10 && actualTopTen.every(p => typeof p === 'string' && p.trim()) && new Set(actualTopTen).size === 10
  if (!actualKnown || typeof actualFastestLap !== 'string' || !actualFastestLap.trim()) {
    return { complete: false, status: 'preliminary', score: null, positionScore: null, fastestLapPoints: null, metrics: null, details: null }
  }
  const actualPosition = new Map(actualTopTen.map((pilot, index) => [pilot, index + 1]))
  const details = predictions.map((pilot, index) => {
    const predictedPosition = index + 1
    const fact = actualPosition.get(pilot)
    if (fact == null) return { pilot, predictedPosition, actualPosition: null, error: null, points: 0, status: 'outside-actual-top-10' }
    const error = Math.abs(predictedPosition - fact)
    return { pilot, predictedPosition, actualPosition: fact, error, points: CANDIDATE_2027.race.positionErrorPoints[Math.min(error, 4)], status: 'scored' }
  })
  const metrics = {
    exact: details.filter(row => row.error === 0).length,
    plus1: details.filter(row => row.error === 1).length,
    plus2: details.filter(row => row.error === 2).length,
    plus3: details.filter(row => row.error === 3).length,
    correctTopTenInclusion: details.filter(row => row.actualPosition != null).length,
  }
  const positionScore = details.reduce((sum, row) => sum + row.points, 0)
  const fastestLapPoints = fastestLapPick === actualFastestLap ? 2 : 0
  return { complete: true, status: 'final', score: positionScore + fastestLapPoints, positionScore, fastestLapPoints, metrics, details }
}

const raceTieKeys = ['score', 'exact', 'plus1', 'plus2', 'plus3', 'correctTopTenInclusion']
export function compareRaceRows(a, b) {
  for (const key of raceTieKeys) {
    const av = key === 'score' ? a.score : a.metrics[key]
    const bv = key === 'score' ? b.score : b.metrics[key]
    if (av !== bv) return bv - av
  }
  return 0
}

export function rankCandidateRace(rows) {
  const complete = rows.filter(row => row.complete !== false && Number.isInteger(row.score) && row.metrics)
  const sorted = [...complete].sort(compareRaceRows)
  const ranked = []
  let place = 1
  for (let index = 0; index < sorted.length;) {
    let end = index + 1
    while (end < sorted.length && compareRaceRows(sorted[index], sorted[end]) === 0) end++
    const group = sorted.slice(index, end)
    const total = Array.from({ length: group.length }, (_, offset) => {
      const placeIndex = place + offset - 1
      return placeIndex < CANDIDATE_2027.championshipPoints.length ? CANDIDATE_2027.championshipPoints[placeIndex] : 0
    }).reduce((sum, points) => sum + points, 0)
    const award = fraction(total, group.length)
    for (const row of group) ranked.push({ ...row, place, sharedPlace: group.length > 1, championshipPoints: award })
    place += group.length
    index = end
  }
  return ranked
}

export function rankCandidateSeason(raceRankings, participantNames = []) {
  const names = new Set(participantNames)
  for (const rows of Object.values(raceRankings)) for (const row of rows) names.add(row.participant)
  const placeCountLength = Math.max(20, names.size)
  const stats = new Map([...names].map(participant => [participant, {
    participant, points: fraction(0), raceEntries: 0, placeCounts: Array(placeCountLength).fill(0), perRace: [],
  }]))
  for (const [stageKey, rows] of Object.entries(raceRankings)) {
    for (const row of rows) {
      const current = stats.get(row.participant)
      current.points = addFractions(current.points, row.championshipPoints)
      current.raceEntries++
      if (row.place >= 1 && row.place <= current.placeCounts.length) current.placeCounts[row.place - 1]++
      current.perRace.push({ stageKey, place: row.place, championshipPoints: row.championshipPoints })
    }
  }
  const comparator = (a, b) => {
    const byPoints = compareFractions(a.points, b.points)
    if (byPoints) return -byPoints
    for (let i = 0; i < placeCountLength; i++) if (a.placeCounts[i] !== b.placeCounts[i]) return b.placeCounts[i] - a.placeCounts[i]
    return 0
  }
  const sorted = [...stats.values()].filter(row => row.raceEntries).sort(comparator)
  const ranked = []
  let place = 1
  for (let index = 0; index < sorted.length;) {
    let end = index + 1
    while (end < sorted.length && comparator(sorted[index], sorted[end]) === 0) end++
    const group = sorted.slice(index, end)
    for (const row of group) ranked.push({ ...row, place, seasonTieUnresolved: group.length > 1 })
    place += group.length
    index = end
  }
  return ranked
}

export function teamStatus(choices) {
  if (!Array.isArray(choices) || choices.length !== 2 || choices.some(choice => choice == null)) return 'waiting'
  if (choices[0] === choices[1]) return choices[0] === 'yes' ? 'yes' : 'no'
  return 'abstain'
}
export function approvalThreshold(teamCount) {
  if (!Number.isInteger(teamCount) || teamCount < 1) throw new Error('Потрібна додатна кількість команд.')
  return Math.floor(teamCount / 2) + 1
}
export function tallyTeamVotes(teamRows) {
  const counts = { yes: 0, abstain: 0, no: 0, waiting: 0 }
  const teams = teamRows.map(team => {
    const status = teamStatus(team.votes)
    counts[status]++
    return { team: team.team, players: team.players, status }
  })
  const requiredYes = approvalThreshold(teams.length)
  const allSubmitted = teams.every(team => team.status !== 'waiting')
  const order = { yes: 0, abstain: 1, no: 2, waiting: 3 }
  return {
    teams: teams.sort((a, b) => order[a.status] - order[b.status] || a.team.localeCompare(b.team, 'uk')),
    counts, requiredYes, accepted: allSubmitted && counts.yes >= requiredYes, allSubmitted,
  }
}

export const SIMPLE_VOTING_COPY = `Нові правила гонок на 2027?\nПрогнозуєш топ-10 і швидке коло. Все.\n\nБали за кожного пілота:\nТочно вгадав місце → 6\nПомилився на 1 → 3\nНа 2 → 2\nНа 3 → 1\nНа 4 і більше або пілот поза фактичним топ-10 → 0 за позицію\nВгадав швидке коло → ще +2.\nМаксимум за гонку — 62 бали.\n\nБільше балів — вище місце.\nЯкщо балів порівну — порівнюємо кількість точних влучань, потім похибок на 1, 2, 3 і правильних пілотів топ-10. Повна рівність — спільне місце.\n\nОчки чемпіонату отримують перші 15:\n25 · 20 · 16 · 13 · 11 · 10 · 9 · 8 · 7 · 6 · 5 · 4 · 3 · 2 · 1\n\nПри спільному місці очки зайнятих позицій діляться порівну. Наприклад, двоє на P2 отримують по 18 очок; наступний — P4.\n\nНічия в сезоні: очки → кількість перемог (P1) → P2 → P3 і далі; за повної рівності — спільне місце.\n\nБез прориву, провалу та додаткових піків.\nГолосування завершується, коли проголосують усі 20 гравців.`

export const CANDIDATE_RULES = Object.freeze({
  label: 'Кандидат · не підтверджено результатом голосування',
  positionPoints: [6, 3, 2, 1, 0],
  fastestLapBonus: 2,
  maximumRating: 62,
  championshipPoints: [25, 20, 16, 13, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1],
})

const pointsForPlace = place => CANDIDATE_RULES.championshipPoints[place - 1] || 0

export function scoreRaceForecast(picks, fastestLapPick, actualTopTen, actualFastestLap) {
  const list = Array.isArray(picks) ? picks : []
  const classificationKnown = Array.isArray(actualTopTen)
  const fastestLapKnown = actualFastestLap != null
  const duplicateIds = list.filter((id, index) => id && list.indexOf(id) !== index)
  const complete = list.length === 10 && list.every(Boolean)
  const unique = duplicateIds.length === 0
  const positionRows = list.map((driverId, index) => {
    const actualIndex = classificationKnown ? actualTopTen.indexOf(driverId) : -1
    const actualPosition = actualIndex < 0 ? null : actualIndex + 1
    const predictedPosition = index + 1
    const error = actualPosition == null ? null : Math.abs(predictedPosition - actualPosition)
    const points = !classificationKnown ? null : actualPosition == null ? 0 : (CANDIDATE_RULES.positionPoints[error] ?? 0)
    return { driverId, predictedPosition, actualPosition, error, points }
  })
  const exact = positionRows.filter(row => row.actualPosition === row.predictedPosition).length
  const plus1 = positionRows.filter(row => row.error === 1).length
  const plus2 = positionRows.filter(row => row.error === 2).length
  const plus3 = positionRows.filter(row => row.error === 3).length
  const inTopTen = positionRows.filter(row => row.actualPosition != null).length
  const fastestLapPoints = !fastestLapKnown ? null : fastestLapPick && fastestLapPick === actualFastestLap ? CANDIDATE_RULES.fastestLapBonus : 0
  const positionalRating = classificationKnown ? positionRows.reduce((sum, row) => sum + row.points, 0) : null
  const ratingKnown = classificationKnown && fastestLapKnown
  const rating = ratingKnown ? positionalRating + fastestLapPoints : null
  return {
    complete,
    unique,
    valid: complete && unique,
    duplicateIds: [...new Set(duplicateIds)],
    positionRows,
    exact,
    plus1,
    plus2,
    plus3,
    inTopTen,
    positionalRating,
    fastestLapPoints,
    classificationKnown,
    fastestLapKnown,
    ratingKnown,
    rating,
    maximumRating: CANDIDATE_RULES.maximumRating,
  }
}

export function compareRaceMetrics(a, b) {
  for (const key of ['rating', 'exact', 'plus1', 'plus2', 'plus3', 'inTopTen']) {
    const delta = (Number(b[key]) || 0) - (Number(a[key]) || 0)
    if (delta) return delta
  }
  return 0
}

export function rankEventResults(rows) {
  const rated = rows.filter(row => row.rating != null)
  const unknown = rows.filter(row => row.rating == null)
  const sorted = [...rated].sort((a, b) => compareRaceMetrics(a, b) || String(a.id).localeCompare(String(b.id)))
  const ranked = []
  let index = 0
  while (index < sorted.length) {
    let end = index + 1
    while (end < sorted.length && compareRaceMetrics(sorted[index], sorted[end]) === 0) end += 1
    const place = index + 1
    const championshipPoints = sorted.slice(index, end).reduce((sum, _, offset) => sum + pointsForPlace(place + offset), 0) / (end - index)
    for (let i = index; i < end; i += 1) {
      ranked.push({ ...sorted[i], place, tied: end - index > 1, championshipPoints })
    }
    index = end
  }
  return [...ranked, ...unknown.map(row => ({ ...row, place: null, tied: false, championshipPoints: null, provisional: true }))]
}

export function rankSeasonResults(rows) {
  const compare = (a, b) => {
    const pointsDelta = (Number(b.championshipPoints) || 0) - (Number(a.championshipPoints) || 0)
    if (pointsDelta) return pointsDelta
    for (let place = 1; place <= 15; place += 1) {
      const delta = (Number(b.placeCounts?.[place]) || 0) - (Number(a.placeCounts?.[place]) || 0)
      if (delta) return delta
    }
    return 0
  }
  const sorted = [...rows].sort((a, b) => compare(a, b) || String(a.id).localeCompare(String(b.id)))
  const ranked = []
  let index = 0
  while (index < sorted.length) {
    let end = index + 1
    while (end < sorted.length && compare(sorted[index], sorted[end]) === 0) end += 1
    for (let i = index; i < end; i += 1) ranked.push({ ...sorted[i], rank: index + 1, tied: end - index > 1 })
    index = end
  }
  return ranked
}

export function formatDemoPoints(value) {
  const number = Number(value) || 0
  return new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 1, minimumFractionDigits: Number.isInteger(number) ? 0 : 1 }).format(number)
}

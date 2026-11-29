export function findDuplicatePredictions(predictions, slots = 10) {
  const values = Array.isArray(predictions)
    ? predictions.slice(0, slots)
    : Array.from({ length: slots }, (_, index) => predictions?.[index + 1] ?? predictions?.[String(index + 1)] ?? '')
  const seen = new Set()
  const duplicates = []
  values.forEach((pilot, index) => {
    if (!pilot) return
    if (seen.has(pilot)) duplicates.push({ pilot, position: index + 1 })
    else seen.add(pilot)
  })
  return duplicates
}

export function hasDuplicatePredictions(predictions, slots = 10) {
  return findDuplicatePredictions(predictions, slots).length > 0
}

const VALID_NUMBER = /^(?:[2-9]|[1-9]\d)$/

export function checkProfileNumber(value, players = [], excludeId = null) {
  const normalized = String(value ?? '').trim()
  if (!VALID_NUMBER.test(normalized) || Number(normalized) === 17) {
    return { valid: false, owner: null, normalized, reason: 'Введіть ціле число від 2 до 99, крім 17.' }
  }
  const owner = players.find(player => !player.isSelf && player.id !== excludeId && String(player.number) === normalized) || null
  if (owner) return { valid: false, owner, normalized, reason: `№${normalized} зайнятий — ${owner.name}, ${owner.team || 'команда не вказана'}.` }
  return { valid: true, owner: null, normalized, reason: 'Номер вільний у цій демонстрації; серверної перевірки немає.' }
}

export function chooseFreeProfileNumber(players = [], excludeId = null, random = Math.random) {
  const free = []
  for (let number = 2; number <= 99; number += 1) {
    if (number === 17) continue
    if (!players.some(player => !player.isSelf && player.id !== excludeId && String(player.number) === String(number))) free.push(number)
  }
  if (!free.length) return null
  const sample = Math.min(Math.max(Number(random()) || 0, 0), 0.999999999999)
  return free[Math.floor(sample * free.length)]
}

export function getProfileBannerCrop({ imageWidth, imageHeight, outputWidth = 1200, outputHeight = 675, zoom = 1, offsetX = 0, offsetY = 0 }) {
  if (![imageWidth, imageHeight, outputWidth, outputHeight, zoom, offsetX, offsetY].every(Number.isFinite) || imageWidth <= 0 || imageHeight <= 0 || outputWidth <= 0 || outputHeight <= 0 || zoom < 1) {
    throw new TypeError('Некоректні параметри кадрування банера.')
  }
  const scale = Math.max(outputWidth / imageWidth, outputHeight / imageHeight) * zoom
  const width = imageWidth * scale
  const height = imageHeight * scale
  const left = (outputWidth - width) / 2 + offsetX * outputWidth
  const top = (outputHeight - height) / 2 + offsetY * outputHeight
  return { scale, width, height, left, top, outputWidth, outputHeight }
}

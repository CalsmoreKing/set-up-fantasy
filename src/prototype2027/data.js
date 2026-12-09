import { rankEventResults, rankSeasonResults, scoreRaceForecast } from './model.js'

export const DRIVERS = [
  { id: 'd1', name: 'Лео Марч', team: 'Nova', number: 11, color: '#f0a548' },
  { id: 'd2', name: 'Алекс Восс', team: 'Silverline', number: 8, color: '#7ea5d4' },
  { id: 'd3', name: 'Міка Сол', team: 'Northstar', number: 27, color: '#8ec1b3' },
  { id: 'd4', name: 'Раян Вега', team: 'Orion', number: 19, color: '#bf8bca' },
  { id: 'd5', name: 'Енцо Рей', team: 'Nova', number: 4, color: '#f0a548' },
  { id: 'd6', name: 'Кай Вест', team: 'Silverline', number: 22, color: '#7ea5d4' },
  { id: 'd7', name: 'Тео Арден', team: 'Northstar', number: 6, color: '#8ec1b3' },
  { id: 'd8', name: 'Саша Лейн', team: 'Orion', number: 14, color: '#bf8bca' },
  { id: 'd9', name: 'Ноа Рів', team: 'Nova', number: 31, color: '#f0a548' },
  { id: 'd10', name: 'Іво Крус', team: 'Silverline', number: 2, color: '#7ea5d4' },
  { id: 'd11', name: 'Еміль Грей', team: 'Northstar', number: 45, color: '#8ec1b3' },
  { id: 'd12', name: 'Джун Парк', team: 'Orion', number: 17, color: '#bf8bca' },
]

export const DEMO_EVENTS = [
  { id: 'sakhir', name: 'ГП Сахіру', location: 'Сахір · демо-етап', flag: 'BH', date: '12 березня', deadline: 'Нд · 16:00 CEST', actualTopTen: ['d1','d2','d3','d4','d5','d6','d7','d8','d9','d10'], actualFastestLap: 'd2', committed: true },
  { id: 'miami', name: 'ГП Маямі', location: 'Маямі · демо-етап', flag: 'US', date: '03 травня', deadline: 'Нд · 15:30 EDT', actualTopTen: ['d2','d5','d1','d8','d3','d7','d4','d9','d6','d10'], actualFastestLap: 'd8', committed: true },
  { id: 'barcelona', name: 'ГП Барселони', location: 'Барселона · демо-етап', flag: 'ES', date: '14 червня', deadline: 'Нд · 14:00 CEST', actualTopTen: ['d3','d1','d6','d2','d9','d5','d8','d4','d10','d7'], actualFastestLap: 'd3', committed: true },
  { id: 'montreal', name: 'ГП Монреаля', location: 'Монреаль · демо-етап', flag: 'CA', date: '21 червня', deadline: 'Нд · 16:00 EDT', actualTopTen: ['d2','d3','d4','d1','d5','d8','d6','d7','d9','d10'], actualFastestLap: 'd4', committed: false },
]

export const DEMO_PLAYERS = [
  { id: 'self', name: 'Лада Коваль', number: 27, teamId: 'honda', color: '#e86448', pattern: 'arc', isSelf: true },
  { id: 'yar', name: 'Яр Тереш', number: 41, teamId: 'honda', color: '#8da9bd', pattern: 'split' },
  { id: 'nika', name: 'Ніка Вольт', number: 16, teamId: 'orion', color: '#a98ac2', pattern: 'bolt' },
  { id: 'severyn', name: 'Северин Лін', number: 9, teamId: 'orion', color: '#8fc2b1', pattern: 'arc' },
  { id: 'marta', name: 'Марта Старт', number: 5, teamId: 'apex', color: '#e3b257', pattern: 'split' },
  { id: 'orest', name: 'Орест Рівер', number: 64, teamId: 'apex', color: '#76a4d2', pattern: 'bolt' },
  { id: 'eva', name: 'Ева Лінія', number: 12, teamId: 'northstar', color: '#d37979', pattern: 'arc' },
  { id: 'myron', name: 'Мирон Піт', number: 7, teamId: 'northstar', color: '#b9a78c', pattern: 'split' },
]

export const DEMO_TEAMS = [
  { id: 'honda', name: 'Honda', short: 'H', color: '#e86448', secondary: '#f0c56e', members: ['self','yar'], status: 'private', base: 'Повернення до паддоку · демо-приклад' },
  { id: 'orion', name: 'Orion Works', short: 'OW', color: '#9875b5', secondary: '#cfb3df', members: ['nika','severyn'], status: 'published', base: 'Точність у кожному повороті' },
  { id: 'apex', name: 'Apex North', short: 'AN', color: '#d89a3c', secondary: '#f2d28e', members: ['marta','orest'], status: 'published', base: 'На вершині кожного вікенду' },
  { id: 'northstar', name: 'Northstar', short: 'NS', color: '#5d99a1', secondary: '#b9dfd5', members: ['eva','myron'], status: 'draft', base: 'Свій курс · свій ритм' },
]

const rotate = (items, count) => items.map((_, index) => items[(index + count + items.length) % items.length])

export function sampleForecast(eventIndex, playerIndex) {
  const event = DEMO_EVENTS[eventIndex % DEMO_EVENTS.length]
  const shift = (playerIndex * 2 + eventIndex) % 10
  const picks = rotate(event.actualTopTen, shift)
  if (playerIndex % 3 === 1) [picks[2], picks[3]] = [picks[3], picks[2]]
  if (playerIndex % 4 === 2) [picks[6], picks[7]] = [picks[7], picks[6]]
  const fastestLapPick = playerIndex % 3 === 0 ? event.actualFastestLap : event.actualTopTen[(playerIndex + eventIndex * 2) % 10]
  return { picks, fastestLapPick }
}

export function getEventForecastRows(eventIndex, resultOverride, savedSelfForecast) {
  const event = DEMO_EVENTS[eventIndex]
  const actualTopTen = resultOverride?.topTen || event.actualTopTen
  const actualFastestLap = resultOverride?.fastestLap || event.actualFastestLap
  return DEMO_PLAYERS.flatMap((player, playerIndex) => {
    const forecast = player.isSelf && savedSelfForecast?.eventId === event.id
      ? savedSelfForecast
      : sampleForecast(eventIndex, playerIndex)
    if (!forecast?.picks?.every(Boolean)) return []
    const score = scoreRaceForecast(forecast.picks, forecast.fastestLapPick, actualTopTen, actualFastestLap)
    return [{ ...player, ...forecast, ...score }]
  })
}

export function getEventLeaderboard(eventIndex, resultOverride, savedSelfForecast) {
  return rankEventResults(getEventForecastRows(eventIndex, resultOverride, savedSelfForecast))
}

export function getSeasonData(resultOverrides = {}, savedSelfForecast = null, committedOnly = true, selfProfile = null) {
  const personalRows = DEMO_PLAYERS.map(player => ({
    ...player,
    ...(player.isSelf && selfProfile ? selfProfile : {}),
    championshipPoints: 0,
    ratingTotal: 0,
    eventCount: 0,
    placeCounts: {},
    events: [],
  }))
  const teamRows = DEMO_TEAMS.map(team => ({ ...team, championshipPoints: 0, ratingTotal: 0, eventCount: 0, placeCounts: {}, events: [] }))
  DEMO_EVENTS.forEach((event, eventIndex) => {
    const resultOverride = resultOverrides[event.id]
    if (committedOnly && !event.committed && !resultOverride?.published) return
    const ranked = getEventLeaderboard(eventIndex, resultOverride, savedSelfForecast)
    ranked.forEach(row => {
      const player = personalRows.find(item => item.id === row.id)
      if (!player || row.provisional) return
      player.championshipPoints += row.championshipPoints
      player.ratingTotal += row.rating
      player.eventCount += 1
      player.placeCounts[row.place] = (player.placeCounts[row.place] || 0) + 1
      player.events.push({ eventId: event.id, place: row.place, tied: row.tied, rating: row.rating, championshipPoints: row.championshipPoints })
    })
  })
  personalRows.forEach(player => {
    const team = teamRows.find(item => item.id === player.teamId)
    if (!team) return
    team.championshipPoints += player.championshipPoints
    team.ratingTotal += player.ratingTotal
    team.eventCount = Math.max(team.eventCount, player.eventCount)
    for (const [place, count] of Object.entries(player.placeCounts)) team.placeCounts[place] = (team.placeCounts[place] || 0) + count
  })
  return {
    players: rankSeasonResults(personalRows),
    teams: [...teamRows].sort((a, b) => b.championshipPoints - a.championshipPoints || b.ratingTotal - a.ratingTotal),
  }
}

export function getPlayerById(id) {
  return DEMO_PLAYERS.find(player => player.id === id) || DEMO_PLAYERS[0]
}

export function getTeamById(id) {
  return DEMO_TEAMS.find(team => team.id === id) || DEMO_TEAMS[0]
}

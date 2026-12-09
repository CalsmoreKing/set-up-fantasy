import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase, TEAM_META, QUALIFYING_PILOT_COLUMNS } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { buildSeasonHighlights } from '../lib/seasonHighlights'

const PODIUM_CLASS = ['gold', 'silver', 'bronze']

function formatPoints(value) {
  return new Intl.NumberFormat('uk-UA').format(Number(value) || 0)
}

function highlightCards(highlights) {
  if (!highlights) return []
  const cards = []
  const precise = highlights.bestAccuracy
  if (precise) cards.push({
    title: 'НАЙВИЩА ТОЧНІСТЬ ПРОГНОЗІВ',
    value: `${Math.round(precise.exact / precise.attempts * 100)}%`,
    name: precise.player.name,
    detail: `${precise.exact} точні позиції з ${precise.attempts} прогнозів`,
  })
  const exact = highlights.mostExact
  if (exact?.exact) cards.push({
    title: 'НАЙБІЛЬШЕ ТОЧНИХ ПОЗИЦІЙ',
    value: formatPoints(exact.exact),
    name: exact.player.name,
    detail: `${exact.exact} із ${exact.attempts} прогнозів · точність ${Math.round(exact.exact / exact.attempts * 100)}%`,
  })
  const podium = highlights.mostPerfectPodiums
  if (podium?.perfectPodiums) cards.push({
    title: 'ПОВНІСТЮ ВГАДАНИЙ ТОП-3',
    value: formatPoints(podium.perfectPodiums),
    name: podium.player.name,
    detail: 'усі троє пілотів подіуму в одному прогнозі',
  })
  const fastLap = highlights.bestFastLapCaller
  if (fastLap?.fastLapHits) cards.push({
    title: 'ВГАДАНЕ ШВИДКЕ КОЛО',
    value: `${fastLap.fastLapHits} / ${fastLap.fastLapAttempts}`,
    name: fastLap.player.name,
    detail: 'точних прогнозів швидкого кола',
  })
  const overtake = highlights.bestOvertakeCaller
  if (overtake?.overtakeHits) cards.push({
    title: 'НАЙБІЛЬШЕ ВГАДАНИХ ОБГОНІВ',
    value: `${overtake.overtakeHits} / ${overtake.overtakeAttempts}`,
    name: overtake.player.name,
    detail: 'точних прогнозів пілота з найбільшою кількістю обгонів',
  })
  const weekend = highlights.bestWeekend
  if (weekend) cards.push({
    title: 'НАЙКРАЩИЙ УЇКЕНД',
    value: `${formatPoints(weekend.points)} балів`,
    name: weekend.player.name,
    detail: weekend.stageName,
  })
  return cards
}

export default function SeasonLandingPage() {
  const navigate = useNavigate()
  const { isAdmin } = useAuth()
  const [players, setPlayers] = useState([])
  const [highlights, setHighlights] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    let alive = true
    async function loadFinalSeason() {
      try {
        const [playersResult, sessionsResult] = await Promise.all([
          supabase.from('players').select('id,name,team,base_pts').order('base_pts', { ascending: false }),
          supabase.from('sessions').select('id,type,stage_id,committed,results,fl_pilot,ov_pilot,stages(id,name,key,sort_order)').eq('committed', true),
        ])
        if (playersResult.error) throw playersResult.error
        if (sessionsResult.error) throw sessionsResult.error
        const activeSessions = (sessionsResult.data || []).filter(session => {
          const stage = Array.isArray(session.stages) ? session.stages[0] : session.stages
          return Number(stage?.sort_order) >= 10
        })
        const forecastSessionIds = activeSessions.filter(session => ['race', 'sprint'].includes(session.type)).map(session => session.id)
        const qualifyingSessionIds = activeSessions.filter(session => session.type === 'qual').map(session => session.id)
        const [forecastsResult, qualifyingResult] = await Promise.all([
          forecastSessionIds.length
            ? supabase.from('forecasts').select('player_id,session_id,score,predictions,fl_pick,ov_pick').in('session_id', forecastSessionIds)
            : Promise.resolve({ data: [], error: null }),
          qualifyingSessionIds.length
            ? supabase.from('qual_assignments').select(`player_id,session_id,score,${QUALIFYING_PILOT_COLUMNS}`).in('session_id', qualifyingSessionIds)
            : Promise.resolve({ data: [], error: null }),
        ])
        if (forecastsResult.error) throw forecastsResult.error
        if (qualifyingResult.error) throw qualifyingResult.error
        if (!alive) return
        const activePlayers = playersResult.data || []
        setPlayers(activePlayers)
        setHighlights(buildSeasonHighlights(activePlayers, activeSessions, forecastsResult.data || [], qualifyingResult.data || []))
      } catch (error) {
        if (alive) setLoadError(error?.message || 'Не вдалося завантажити підсумки сезону.')
      } finally {
        if (alive) setLoading(false)
      }
    }
    loadFinalSeason()
    return () => { alive = false }
  }, [])

  const rankedPlayers = useMemo(() => [...players]
    .filter(player => Number(player.base_pts) > 0)
    .sort((a, b) => Number(b.base_pts) - Number(a.base_pts) || String(a.name).localeCompare(String(b.name), 'uk')),
  [players])

  const constructorCup = useMemo(() => {
    const totals = new Map()
    for (const player of players) {
      const team = String(player.team || '').trim()
      if (!team || team === 'Без команди') continue
      const entry = totals.get(team) || { team, points: 0, members: [] }
      entry.points += Number(player.base_pts) || 0
      entry.members.push(player.name)
      totals.set(team, entry)
    }
    return [...totals.values()].sort((a, b) => b.points - a.points || a.team.localeCompare(b.team, 'uk'))
  }, [players])

  const cards = highlightCards(highlights)

  return (
    <main className="season-hall-page">
      <div className="hall-topline">
        <div className="hall-brand"><span className="hall-brand-mark">SF</span><span>SET-UP FANTASY</span></div>
        <span className="hall-season-tag"><i /> СЕЗОН 2026 · ФІНАЛ</span>
        {isAdmin && <button className="hall-admin-2027" onClick={() => navigate('/2027')}>2027 <span>↗</span></button>}
        <button className="hall-archive-top-link" onClick={() => navigate('/archive')}>АРХІВ <span aria-hidden="true">↗</span></button>
      </div>

      <section className="hall-hero" aria-labelledby="hall-title">
        <h1 id="hall-title">ЗАЛ <span>СЛАВИ</span></h1>
      </section>

      {loading ? (
        <div className="hall-loading">ЗАВАНТАЖЕННЯ ФІНАЛЬНИХ РЕЗУЛЬТАТІВ…</div>
      ) : loadError ? (
        <div className="hall-loading hall-error" role="status">{loadError}</div>
      ) : (
        <>
          <section className="hall-section" aria-label="Фінальний подіум сезону">
            <div className="hall-podium">
              {[1, 0, 2].map(rankIndex => {
                const player = rankedPlayers[rankIndex]
                if (!player) return null
                const place = rankIndex + 1
                return (
                  <article key={player.id} aria-label={`Місце ${place}: ${player.name}`} className={`hall-player-card hall-${PODIUM_CLASS[place - 1]}`}>
                    <div className="hall-player-light" />
                    <h2>{player.name}</h2>
                    <span className="hall-player-team">{player.team || 'Учасник ліги'}</span>
                    <strong className="hall-player-points">{formatPoints(player.base_pts)} <small>PTS</small></strong>
                    <div className={`hall-podium-step hall-step-${place}`} aria-hidden="true" />
                  </article>
                )
              })}
              {!rankedPlayers.length && <p className="hall-empty">Підсумки сезону ще готуються.</p>}
            </div>
          </section>

          <section className="hall-constructor-section" aria-label="Командний подіум сезону">
            <div className="hall-constructor-list">
              {constructorCup.slice(0, 3).map((constructor, index) => {
                const meta = TEAM_META[constructor.team] || {}
                return (
                  <article aria-label={`Командне місце ${index + 1}: ${constructor.team}`} className={`hall-constructor-row hall-constructor-${index + 1}`} key={constructor.team}>
                    {meta.logo ? (
                      <img className="hall-constructor-logo" src={meta.logo} alt="" aria-hidden="true" />
                    ) : (
                      <span className="hall-constructor-glyph" style={{ '--constructor-color': meta.color || '#777' }}>{meta.glyph || '◆'}</span>
                    )}
                    <div className="hall-constructor-info">
                      <strong>{meta.code ? `${meta.code} · ` : ''}{constructor.team}</strong>
                      <span>{constructor.members.join(' + ')}</span>
                    </div>
                    <b className="hall-constructor-points">{formatPoints(constructor.points)} <small>PTS</small></b>
                  </article>
                )
              })}
              {!constructorCup.length && <p className="hall-empty">Командні результати ще не опубліковані.</p>}
            </div>
          </section>

          <section className="hall-highlights" aria-label="Індивідуальні досягнення сезону">
            {cards.map(card => (
              <article className="hall-highlight-card" key={card.title}>
                <span className="hall-highlight-title">{card.title}</span>
                <strong className="hall-highlight-value">{card.value}</strong>
                <b className="hall-highlight-name">{card.name}</b>
                <small className="hall-highlight-detail">{card.detail}</small>
              </article>
            ))}
            {!cards.length && <p className="hall-empty">Індивідуальна статистика з’явиться після завантаження прогнозів.</p>}
          </section>
        </>
      )}

      <div className="hall-actions">
        <button className="hall-archive-button" onClick={() => navigate('/vote-2027')}>
          <span>Кандидат регламенту гонок 2027 · командне голосування</span><b aria-hidden="true">↗</b>
        </button>
      </div>

      <footer className="hall-footer">
        <strong>Ліга прогнозистів 2027 скоро</strong>
      </footer>
    </main>
  )
}

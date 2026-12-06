import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase, TEAM_META } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'

const MEDALS = ['01', '02', '03']
const PODIUM_CLASS = ['gold', 'silver', 'bronze']

function formatPoints(value) {
  return new Intl.NumberFormat('uk-UA').format(Number(value) || 0)
}

export default function SeasonLandingPage() {
  const navigate = useNavigate()
  const { isAdmin } = useAuth()
  const [players, setPlayers] = useState([])
  const [completedRounds, setCompletedRounds] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    let alive = true
    Promise.all([
      supabase.from('players').select('id,name,team,base_pts').order('base_pts', { ascending: false }),
      supabase.from('stages').select('id').gte('sort_order', 10),
      supabase.from('sessions').select('stage_id').eq('type', 'race').eq('committed', true),
    ]).then(([playersResult, stagesResult, racesResult]) => {
      if (playersResult.error) throw playersResult.error
      if (stagesResult.error) throw stagesResult.error
      if (racesResult.error) throw racesResult.error
      if (!alive) return
      setPlayers(playersResult.data || [])
      const activeStageIds = new Set((stagesResult.data || []).map(stage => stage.id))
      setCompletedRounds(new Set((racesResult.data || []).map(race => race.stage_id).filter(id => activeStageIds.has(id))).size)
    }).catch(error => {
      if (alive) setLoadError(error?.message || 'Не вдалося завантажити підсумки сезону.')
    }).finally(() => {
      if (alive) setLoading(false)
    })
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

  const totalPoints = players.reduce((sum, player) => sum + (Number(player.base_pts) || 0), 0)
  const titleGap = rankedPlayers.length > 1 ? rankedPlayers[0].base_pts - rankedPlayers[1].base_pts : 0

  return (
    <main className="season-hall-page">
      <div className="hall-topline">
        <div className="hall-brand"><span className="hall-brand-mark">SF</span><span>SET-UP FANTASY</span></div>
        <span className="hall-season-tag"><i /> СЕЗОН 2026 · ФІНАЛ</span>
        {isAdmin && <button className="hall-admin-2027" onClick={() => navigate('/2027')}>2027 <span>↗</span></button>}
      </div>

      <section className="hall-hero" aria-labelledby="hall-title">
        <div className="hall-eyebrow">THE CHECKERED FLAG · 2026</div>
        <h1 id="hall-title">ЗАЛ <span>СЛАВИ</span></h1>
        <p className="hall-intro">Сезон завершено. Прогнози, нерви й боротьба до останнього кола — ось ті, хто піднявся на подіум.</p>
      </section>

      {loading ? (
        <div className="hall-loading">ЗАВАНТАЖУЄМО ФІНАЛЬНІ РЕЗУЛЬТАТИ…</div>
      ) : loadError ? (
        <div className="hall-loading hall-error" role="status">{loadError}</div>
      ) : (
        <>
          <section className="hall-section" aria-label="Фінальний подіум сезону">
            <div className="hall-section-heading"><span>01 / ЧЕМПІОНАТ ГРАВЦІВ</span><b>ФІНАЛЬНИЙ ПОДІУМ</b></div>
            <div className="hall-podium">
              {[1, 0, 2].map((rankIndex, podiumIndex) => {
                const player = rankedPlayers[rankIndex]
                if (!player) return null
                const place = rankIndex + 1
                return (
                  <article key={player.id} className={`hall-player-card hall-${PODIUM_CLASS[place - 1]}`}>
                    <div className="hall-player-light" />
                    <span className="hall-place">{MEDALS[place - 1]}</span>
                    <span className="hall-place-caption">{place === 1 ? 'ЧЕМПІОН' : `МІСЦЕ ${place}`}</span>
                    <h2>{player.name}</h2>
                    <span className="hall-player-team">{player.team || 'Учасник ліги'}</span>
                    <strong className="hall-player-points">{formatPoints(player.base_pts)} <small>PTS</small></strong>
                    <div className={`hall-podium-step hall-step-${place}`} aria-hidden="true"><span>{place}</span></div>
                  </article>
                )
              })}
              {!rankedPlayers.length && <p className="hall-empty">Підсумки сезону ще готуються.</p>}
            </div>
          </section>

          <section className="hall-constructor-section" aria-label="Кубок конструкторів ліги">
            <div className="hall-section-heading"><span>02 / КУБОК КОНСТРУКТОРІВ</span><b>КОМАНДНИЙ ЗАЛ СЛАВИ</b></div>
            <div className="hall-constructor-list">
              {constructorCup.slice(0, 3).map((constructor, index) => {
                const meta = TEAM_META[constructor.team] || {}
                return (
                  <article className={`hall-constructor-row hall-constructor-${index + 1}`} key={constructor.team}>
                    <span className="hall-constructor-rank">{MEDALS[index]}</span>
                    <span className="hall-constructor-glyph" style={{ '--constructor-color': meta.color || '#777' }}>{meta.glyph || '◆'}</span>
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

          <section className="hall-stats" aria-label="Статистика сезону">
            <div className="hall-stat"><strong>{completedRounds || '—'}</strong><span>ГРАН-ПРІ</span></div>
            <div className="hall-stat"><strong>{rankedPlayers.length || '—'}</strong><span>УЧАСНИКІВ З ОЧКАМИ</span></div>
            <div className="hall-stat"><strong>{constructorCup.length || '—'}</strong><span>КОМАНД У КУБКУ</span></div>
            <div className="hall-stat"><strong>{formatPoints(totalPoints)}</strong><span>ОЧОК У ЛІЗІ</span></div>
            <div className="hall-stat hall-stat-highlight"><strong>+{formatPoints(titleGap)}</strong><span>РОЗРИВ ЗА ТИТУЛ</span></div>
          </section>
        </>
      )}

      <div className="hall-actions">
        <button className="hall-archive-button" onClick={() => navigate('/archive')}>
          <span>Переглянути архівний сезон</span><b aria-hidden="true">↗</b>
        </button>
      </div>

      <footer className="hall-footer">
        <span>SET-UP FANTASY · УКРАЇНСЬКА ЛІГА ПРОГНОЗИСТІВ</span>
        <strong>Ліга прогнозистів 2027<span>…</span></strong>
        <small>СКОРО…</small>
      </footer>
    </main>
  )
}

import React from 'react'
import { DEMO_EVENTS, getTeamById } from './data.js'
import './dashboard.css'

const formatPoints = value => new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 1 }).format(Number(value) || 0)

export default function Dashboard({ state, season, activeEvent, unreadCount, onNavigate, onOpenInbox }) {
  const ranked = season.players.filter(player => player.eventCount > 0)
  const self = season.players.find(player => player.id === 'self')
  const upcoming = DEMO_EVENTS.filter(event => event.id !== activeEvent.id).slice(0, 2)
  const teamId = state.user.seasonTeamId
  const team = teamId ? (teamId === 'local-team' ? state.localTeam : getTeamById(teamId)) : null
  const savedForecast = state.savedForecasts[activeEvent.id]
  const forecastStatus = savedForecast?.status || 'Чернетка'

  return <div className="page-wrap command-page">
    <section className="command-hero">
      <div className="command-hero-copy">
        <p className="command-kicker">SET-UP FANTASY <span>·</span> СЕЗОН 2027</p>
        <h1>Штаб <em>пілота.</em></h1>
        <p>Твій короткий маршрут до наступного вікенду: прогноз, таблиця, команда та профіль — в одному місці.</p>
        <div className="command-hero-actions">
          <button className="button primary" onClick={() => onNavigate('race', 'forecast')}>Відкрити прогноз <span>↗</span></button>
          <button className="button command-secondary" onClick={() => onNavigate('championship', 'championship')}>Таблиця сезону</button>
        </div>
      </div>
      <div className="command-round-card">
        <span className="command-card-label">АКТИВНИЙ ДЕМОЕТАП</span>
        <div className="command-round-number">{String(DEMO_EVENTS.indexOf(activeEvent) + 1).padStart(2, '0')}<i>/04</i></div>
        <strong>{activeEvent.name}</strong>
        <small>{activeEvent.location} · {activeEvent.date}</small>
        <div className="command-round-divider" />
        <div className="command-deadline"><span>СТАН ПРОГНОЗУ</span><b className={savedForecast?.status === 'confirmed' ? 'is-confirmed' : ''}>{forecastStatus}</b></div>
      </div>
      <span className="command-grid-mark" aria-hidden="true">SF<br />27</span>
    </section>

    <section className="command-kpis" aria-label="Стан сезону в демоданих">
      <article><span>МІСЦЕ В ЧЕМПІОНАТІ</span><strong>{self?.rank ? `P${self.rank}` : '—'}</strong><small>{self?.tied ? 'спільне місце' : 'за демо-очками'}</small></article>
      <article><span>ОЧКИ ЧЕМПІОНАТУ</span><strong>{formatPoints(self?.championshipPoints)}</strong><small>за опубліковані демоетапи</small></article>
      <article><span>РЕЙТИНГ ПРОГНОЗІВ</span><strong>{formatPoints(self?.ratingTotal)}</strong><small>окрема метрика, не очки чемпіонату</small></article>
      <article><span>КОМАНДА СЕЗОНУ</span><strong className="command-team-value">{team?.name || 'Не обрана'}</strong><small>{team ? 'локальна демоконфігурація' : 'можна переглянути варіанти'}</small></article>
    </section>

    <div className="command-content-grid">
      <section className="command-panel command-leader-panel">
        <div className="command-section-title"><div><span>ЧЕМПІОНАТ · ДЕМО</span><h2>Таблиця пілотів</h2></div><button onClick={() => onNavigate('championship', 'championship')}>Уся таблиця <b>↗</b></button></div>
        {ranked.length ? <ol className="command-leaderboard">{ranked.slice(0, 4).map(player => <li key={player.id} className={player.id === 'self' ? 'is-self' : ''}><span className="command-position">{String(player.rank).padStart(2, '0')}{player.tied ? '=' : ''}</span><span className="command-driver-name">{player.name}<small>{player.id === 'self' ? 'ЦЕ ТИ · ДЕМОДАНІ' : 'СИНТЕТИЧНИЙ УЧАСНИК'}</small></span><b>{formatPoints(player.championshipPoints)}<small>чемпіонат</small></b></li>)}</ol> : <div className="command-empty">Поки немає підтверджених рядків у демотаблиці.</div>}
        <p className="command-metric-note">Рейтингові бали за прогноз і чемпіонатні очки показано окремо.</p>
      </section>
      <section className="command-panel command-next-panel">
        <div className="command-section-title"><div><span>НАСТУПНИЙ КРОК</span><h2>Підготовка до гонки</h2></div><span className="command-live-mark"><i /> DEMO</span></div>
        <div className="command-forecast-status"><div><span className="command-status-glyph">↗</span><span><b>{activeEvent.name}</b><small>Прогноз: {forecastStatus.toLocaleLowerCase('uk')}</small></span></div><button aria-label="Перейти до прогнозу" onClick={() => onNavigate('race', 'forecast')}>→</button></div>
        <div className="command-action-links"><button onClick={() => onNavigate('paddock', 'team')}><span>⌘</span><span><b>Перевірити командний розділ</b><small>Без надсилання заявок чи зміни членства</small></span><i>↗</i></button><button onClick={() => onNavigate('profile', 'league-profile')}><span>●</span><span><b>Оновити профіль</b><small>Локальні дані цього браузера</small></span><i>↗</i></button></div>
      </section>
      <section className="command-panel command-events-panel">
        <div className="command-section-title"><div><span>КАЛЕНДАР · СИНТЕТИЧНИЙ</span><h2>Інші демоетапи</h2></div><button onClick={() => onNavigate('race', 'race')}>До прогнозу <b>↗</b></button></div>
        <div className="command-event-list">{upcoming.map((event, index) => <button key={event.id} onClick={() => onNavigate('race', 'race', event.id)}><span className="command-event-round">R{String(DEMO_EVENTS.indexOf(event) + 1).padStart(2, '0')}</span><span><b>{event.name}</b><small>{event.location} · {event.date}</small></span><i>{index === 0 ? '→' : '↗'}</i></button>)}</div>
        <p className="command-data-disclaimer">Дати, етапи, результати й учасники тут вигадані для ізольованої демонстрації та не є календарем реальної ліги або F1.</p>
      </section>
      <button className="command-inbox-card" onClick={onOpenInbox}>
        <span className="command-inbox-icon">✳</span><span><small>ЦЕНТР СПОВІЩЕНЬ</small><b>{unreadCount ? `${unreadCount} непрочитаних приклади` : 'Усі приклади переглянуто'}</b><em>Фільтри за прогнозами, командою, профілем і службою</em></span><strong>Відкрити <i>↗</i></strong>
      </button>
    </div>
  </div>
}

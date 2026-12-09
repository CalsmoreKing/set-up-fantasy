import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { CANDIDATE_RULES, compareRaceMetrics, formatDemoPoints, rankEventResults, scoreRaceForecast } from './model.js'
import { DEMO_EVENTS, DEMO_PLAYERS, DEMO_TEAMS, DRIVERS, getEventLeaderboard, getPlayerById, getSeasonData, getTeamById, sampleForecast } from './data.js'
import './prototype.css'
import ProfileFlow from './ProfileFlow.jsx'
import { clearProfileRecord, loadProfileRecord } from './profileStorage.js'
import HelmetStudio, { HelmetDesignPreview } from './HelmetStudio.jsx'
import SiteTour, { TOUR_ROUTE } from './SiteTour.jsx'
import Dashboard from './Dashboard.jsx'
import NotificationCenter, { DEMO_NOTIFICATIONS } from './NotificationCenter.jsx'
import { confirmLocalTeamDraft, makeLocalTeamDraft } from './teamWorkspaceModel.js'
import './experience.css'

const SECTIONS = [
  { id: 'overview', name: 'Штаб', glyph: '⌂' },
  { id: 'race', name: 'Прогноз', glyph: '↗' },
  { id: 'championship', name: 'Таблиця', glyph: '▤' },
  { id: 'paddock', name: 'Команда', glyph: '⌘' },
  { id: 'profile', name: 'Профіль', glyph: '●' },
]
const STORAGE_KEY = 'set-up-fantasy-2027-prototype-v2'
const TOUR_STORAGE_KEY = 'set-up-fantasy-2027-first-tour-v1'
const ANTONELLI_IMAGE = '/prototype2027/kimi-antonelli-2026.jpg'
const START_FORECAST = ['d1','d2','d3','d4','d5','d6','d7','d8','d9','d10']
const COLORS = ['#e86448','#c8d5dd','#e3b257','#56a59c','#8f75bb','#4d77a6','#cf7590','#f1ead8']
const PATTERNS = ['arc','split','bolt','stripes']

function defaultState() {
  return {
    role: 'new', stage: 'welcome', section: 'race', user: { name: '', number: '', bannerImage: '', helmetImage: '', helmetDesign: null, seasonTeamId: null, teamId: null },
    readNotificationIds: [], linked: false, historyChoice: null, legacyPlayerId: null, claimedPastPlayers: [], presentationSeen: false, demoMode: 'normal', selectedEvent: 'sakhir', forecast: [...START_FORECAST], fastestLap: 'd1', forecastStatus: 'draft', savedForecasts: {}, teamId: 'honda', teamNameDraft: '', inviteState: 'pending', adminResult: {}, adminLog: [], adminTopTen: [...START_FORECAST], adminFastest: 'd2', adminValidated: false,
  }
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
    if (!saved || saved.version !== 2) return defaultState()
    const restored = { ...defaultState(), ...saved.data, user: { ...defaultState().user, ...(saved.data?.user || {}), bannerImage: '' } }
    if (['link', 'history', 'returning'].includes(restored.stage)) restored.stage = 'welcome'
    return restored
  } catch {
    return defaultState()
  }
}

function Helmet({ className = '', imageSrc = '', number = '' }) {
  if (imageSrc) return <img className={`helmet ${className}`} src={imageSrc} alt="Зображення гравця" loading="lazy" />
  return <span className={`helmet helmet-fallback ${className}`} aria-label={number ? `Номер ${number}` : 'Позначка гравця'}>{number ? `№${number}` : 'SF'}</span>
}

function PlayerHelmet({ player, className = '' }) {
  if (player?.helmetDesign) return <HelmetDesignPreview design={player.helmetDesign} userName={player.name} number={player.number} teamName={player.teamName || ''} className={`player-helmet-design ${className}`} />
  return <Helmet number={player?.number} className={className} />
}

function Flag({ code }) {
  const flag = { BH: '🇧🇭', US: '🇺🇸', ES: '🇪🇸', CA: '🇨🇦' }[code] || '🏁'
  return <span aria-label={code} className="flag">{flag}</span>
}

function Mark({ team }) {
  return <span className="team-name-label">{team.name}</span>
}

function Tag({ children, tone = '' }) { return <span className={`tag ${tone}`}>{children}</span> }
function Button({ children, variant = 'secondary', className = '', ...props }) { return <button className={`button ${variant} ${className}`} {...props}>{children}</button> }
function ScoringBadge({ label, value }) { return <div className="score-badge"><span>{label}</span><strong>{value}</strong></div> }
function getSeasonTeamName(user, state) {
  if (!user?.seasonTeamId) return ''
  if (user.seasonTeamId === 'local-team') return state.localTeam?.name || ''
  return getTeamById(user.seasonTeamId).name
}
function applySelfProfile(rows, profile, localTeam = null) {
  const teamName = profile.seasonTeamId === 'local-team' ? localTeam?.name || '' : profile.seasonTeamId ? getTeamById(profile.seasonTeamId).name : ''
  return rows.map(row => row.id === 'self' ? { ...row, ...profile, id: 'self', isSelf: true, teamId: profile.seasonTeamId || null, teamName } : row)
}
function Toast({ message, onDismiss }) {
  useEffect(() => { if (!message) return undefined; const t = window.setTimeout(onDismiss, 2800); return () => window.clearTimeout(t) }, [message, onDismiss])
  if (!message) return null
  return <div role="status" className="toast">{message}<button aria-label="Закрити повідомлення" onClick={onDismiss}>×</button></div>
}

class ScreenBoundary extends React.Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error) { console.error('Prototype screen failed to render:', error) }
  render() {
    if (!this.state.failed) return this.props.children
    return <section className="screen-fallback" role="alert"><h1>Не вдалося відкрити цей екран</h1><p>Локальні демодані могли бути пошкоджені. Поверніться до початку — ваші зміни в реальній лізі не зачеплені.</p><button className="button primary" onClick={this.props.onRecover}>Повернутися до входу</button></section>
  }
}

export default function App() {
  const [state, setState] = useState(loadState)
  const [toast, setToast] = useState('')
  const [confirmDanger, setConfirmDanger] = useState(false)
  const [resultFilter, setResultFilter] = useState('all')
  const [helmetHistory, setHelmetHistory] = useState([])
  const [helmetFuture, setHelmetFuture] = useState([])
  const [adminPreview, setAdminPreview] = useState(false)
  const [tourStep, setTourStep] = useState(null)
  const [notificationOpen, setNotificationOpen] = useState(false)

  const update = useCallback((patchOrFn) => {
    setState(current => typeof patchOrFn === 'function' ? patchOrFn(current) : { ...current, ...patchOrFn })
  }, [])
  useEffect(() => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 2, data: state })) } catch { /* ProfileFlow reports IndexedDB save errors explicitly. */ } }, [state])
  useEffect(() => {
    let active = true
    loadProfileRecord().then(({ profile }) => {
      if (active && profile) setState(current => current.stage === 'welcome' ? ({ ...current, user: { ...current.user, name: profile.name || '', number: profile.number || '', seasonTeamId: profile.seasonTeamId || current.user.seasonTeamId || null, bannerImage: '' }, historyChoice: profile.historyChoice ?? null, legacyPlayerId: profile.legacyPlayerId || null, stage: 'profile-ready' }) : current)
    }).catch(() => {})
    return () => { active = false }
  }, [])

  const notify = useCallback((message) => setToast(message), [])
  const activeEvent = DEMO_EVENTS.find(event => event.id === state.selectedEvent) || DEMO_EVENTS[0]
  const eventIndex = DEMO_EVENTS.indexOf(activeEvent)
  const actualTopTen = state.adminResult[activeEvent.id]?.topTen || activeEvent.actualTopTen
  const actualFastest = state.adminResult[activeEvent.id]?.fastestLap || activeEvent.actualFastestLap
  const season = useMemo(() => getSeasonData(state.adminResult, state.savedForecasts[DEMO_EVENTS[0].id] || null, true, state.user), [state.adminResult, state.savedForecasts, state.user])
  const scoredForecast = scoreRaceForecast(state.forecast, state.fastestLap, actualTopTen, actualFastest)
  const forecastComplete = state.forecast.every(Boolean)
  const deadlineLocked = state.demoMode === 'after-deadline' || state.forecastStatus === 'locked'
  const readNotificationIds = state.readNotificationIds || []
  const unreadNotificationsCount = DEMO_NOTIFICATIONS.filter(item => !readNotificationIds.includes(item.id)).length

  function go(section, stage, eventId = null) {
    update(current => ({ ...current, section, stage: stage || ({ overview: 'dashboard', race: 'forecast', paddock: 'team', championship: 'championship', garage: 'garage', profile: 'league-profile' }[section]), ...(eventId ? { selectedEvent: eventId, forecast: current.savedForecasts[eventId]?.picks || [...START_FORECAST], fastestLap: current.savedForecasts[eventId]?.fastestLapPick || 'd1', forecastStatus: current.savedForecasts[eventId]?.status || 'draft' } : {}) }))
    window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }
  function markNotificationRead(id) {
    update(current => ({ ...current, readNotificationIds: [...new Set([...(current.readNotificationIds || []), id])] }))
  }
  function markAllNotificationsRead() {
    update(current => ({ ...current, readNotificationIds: DEMO_NOTIFICATIONS.map(item => item.id) }))
  }
  function setForecast(next) {
    if (deadlineLocked) { notify('Дедлайн минув: прогноз заблоковано в цій демоверсії.'); return }
    update({ forecast: next, forecastStatus: 'draft' })
  }
  function movePick(index, delta) {
    const other = index + delta
    if (other < 0 || other > 9) return
    const next = [...state.forecast]
    ;[next[index], next[other]] = [next[other], next[index]]
    setForecast(next)
  }
  function chooseDriver(index, driverId) {
    if (state.forecast.includes(driverId) && state.forecast[index] !== driverId) { notify('Цей пілот уже стоїть на іншій позиції. Спершу поміняй їх місцями.'); return }
    const next = [...state.forecast]
    next[index] = driverId
    setForecast(next)
  }
  function saveForecast(confirm = false) {
    if (!scoredForecast.valid) { notify('Заповни десять різних позицій, перш ніж зберігати прогноз.'); return }
    const status = confirm ? 'confirmed' : 'saved'
    const snapshot = { eventId: activeEvent.id, picks: [...state.forecast], fastestLapPick: state.fastestLap, status, savedAt: new Date().toISOString() }
    update(current => ({ ...current, forecastStatus: status, savedForecasts: { ...current.savedForecasts, [activeEvent.id]: snapshot } }))
    notify(confirm ? 'Прогноз підтверджено й зафіксовано для демосценарію.' : 'Чернетку збережено локально на цьому пристрої.')
  }
  async function resetDemo() {
    if (!window.confirm('Скинути весь локальний стан демонстрації? Це не впливає на справжні акаунти чи результати.')) return
    try {
      await clearProfileRecord()
    } catch (error) {
      notify(`Не вдалося очистити сховище профілю: ${error?.message || 'спробуйте ще раз.'}`)
      return
    }
    localStorage.removeItem(STORAGE_KEY)
    localStorage.removeItem(TOUR_STORAGE_KEY)
    setTourStep(null)
    setState(defaultState())
    setHelmetHistory([]); setHelmetFuture([]); setAdminPreview(false); setConfirmDanger(false)
    notify('Демо скинуто. Дані реальної системи не змінювались.')
  }

  function openTourStep(index) {
    const route = TOUR_ROUTE[index]
    if (route) go(route.section, route.stage)
    setTourStep(index)
  }
  function startTour() { openTourStep(0) }
  function finishTour() {
    try { localStorage.setItem(TOUR_STORAGE_KEY, 'seen') } catch { /* the in-memory flag still prevents repeat prompts this visit */ }
    setTourStep(null)
  }
  function advanceTour() {
    if (tourStep === null) return
    if (tourStep >= TOUR_ROUTE.length - 1) { finishTour(); return }
    openTourStep(tourStep + 1)
  }

  let body
  switch (state.stage) {
    case 'dashboard': body = <Dashboard {...{ state, season, activeEvent, unreadCount: unreadNotificationsCount, onNavigate: go, onOpenInbox: () => setNotificationOpen(true) }} />; break
    case 'welcome': body = <ProfileFlow mode="login" state={state} update={update} onLogin={() => update({ stage: 'profile', historyChoice: null, legacyPlayerId: null })} />; break
    case 'profile': body = <ProfileFlow mode="edit" state={state} update={update} onBack={() => update({ stage: state.profileReturnStage || 'welcome', profileReturnStage: null })} />; break
    case 'profile-ready': body = <ProfileFlow mode="ready" state={state} update={update} onEdit={() => update({ stage: 'profile' })} onEnterLeague={() => go('overview', 'dashboard')} onCustomize={() => go('garage', 'garage')} />; break
    case 'league-profile': body = <ProfileFlow mode="ready" state={state} update={update} onEdit={() => update({ stage: 'profile', profileReturnStage: 'league-profile' })} onEnterLeague={() => go('overview', 'dashboard')} onCustomize={() => go('garage', 'garage')} />; break
    case 'link': case 'history': case 'returning': body = <ProfileFlow mode="login" state={state} update={update} onLogin={() => update({ stage: 'profile', historyChoice: null, legacyPlayerId: null })} />; break
    case 'race': body = <RaceScreen {...{ state, activeEvent, eventIndex, forecastComplete, deadlineLocked, scoredForecast, update, go, setForecast, movePick, chooseDriver, saveForecast, notify }} />; break
    case 'forecast': body = <ForecastScreen {...{ state, activeEvent, eventIndex, deadlineLocked, scoredForecast, update, setForecast, movePick, chooseDriver, saveForecast, notify }} />; break
    case 'results': body = <ResultsScreen {...{ state, activeEvent, eventIndex, actualTopTen, actualFastest, resultFilter, setResultFilter, go }} />; break
    case 'team': body = <TeamScreen {...{ state, update, teamNameDraft: state.teamNameDraft, go, notify }} />; break
    case 'championship': body = <ChampionshipScreen {...{ state, season, go, setState }} />; break
    case 'garage': body = <GarageScreen {...{ state, update, go, notify }} />; break
    case 'reveal': body = <PresentationScreen state={state} update={update} notify={notify} />; break
    case 'admin': body = <AdminScreen {...{ state, update, adminPreview, setAdminPreview, confirmDanger, setConfirmDanger, notify, actualTopTen, actualFastest }} />; break
    default: body = <RaceScreen {...{ state, activeEvent, eventIndex, forecastComplete, deadlineLocked, scoredForecast, update, go, setForecast, movePick, chooseDriver, saveForecast, notify }} />
  }

  const standalone = ['welcome', 'profile', 'profile-ready', 'link', 'history', 'returning'].includes(state.stage)
  return <div className={`app-shell${standalone ? ' profile-flow-shell' : ''}`}>
    {!standalone && <div className="demo-strip"><span className="demo-dot" /> <strong>ЛІГА ПРОГНОЗИСТІВ 2027</strong><span className="demo-separator">/</span> інтерактивний прототип <span className="demo-warn">ДЕМО · ЛОКАЛЬНІ СИНТЕТИЧНІ ДАНІ</span><button className="demo-reset" onClick={resetDemo}>Скинути демонстрацію</button></div>}
    {!standalone && <header className="topbar">
      <button className="brand" aria-label="Відкрити штаб" onClick={() => go('overview', 'dashboard')}><span className="brand-copy"><strong>ЛІГА ПРОГНОЗИСТІВ</strong><small>2027</small></span></button>
      <nav className="desktop-nav" aria-label="Основна навігація">{SECTIONS.map(item => <button key={item.id} className={`nav-item ${(state.section === item.id || (item.id === 'race' && ['race','forecast','results'].includes(state.stage))) ? 'active' : ''}`} onClick={() => go(item.id)}><span>{item.name}</span></button>)}</nav>
      <div className="header-right"><button className="notification-trigger" type="button" aria-label={`Сповіщення: ${unreadNotificationsCount} непрочитаних прикладів`} onClick={() => setNotificationOpen(true)}><span aria-hidden="true">♢</span>{unreadNotificationsCount > 0 && <b>{unreadNotificationsCount}</b>}</button><button className="site-tour-link" type="button" onClick={startTour}>Довідка</button><span className="header-season">СЕЗОН <b>2027</b></span><button className="profile-chip" onClick={() => go('profile', 'league-profile')} aria-label="Відкрити мій профіль"><span>{state.user.name || 'Профіль'}</span>{state.user.number && <b className="profile-number">№{state.user.number}</b>}</button></div>
    </header>}
    {!standalone && <DemoControls state={state} update={update} go={go} />}
    <main className={`main-content ${standalone ? 'standalone' : ''}`}><ScreenBoundary key={state.stage} onRecover={() => update({ stage: 'welcome', section: 'race' })}>{body}</ScreenBoundary></main>
    {!standalone && <nav className="mobile-nav" aria-label="Основна навігація">{SECTIONS.map(item => <button key={item.id} className={(state.section === item.id || (item.id === 'race' && ['race','forecast','results'].includes(state.stage))) ? 'active' : ''} onClick={() => go(item.id)}><span className="mobile-glyph">{item.glyph}</span><span>{item.name}</span></button>)}</nav>}
    {tourStep !== null && <SiteTour step={tourStep} onNext={advanceTour} onSkip={finishTour} />}
    {!standalone && notificationOpen && <NotificationCenter readIds={readNotificationIds} onRead={markNotificationRead} onReadAll={markAllNotificationsRead} onClose={() => setNotificationOpen(false)} onNavigate={go} />}
    {!standalone && <footer className="site-footer"><span>ДЕМОНСТРАЦІЙНА СИСТЕМА · БЕЗ ПІДКЛЮЧЕННЯ ДО PRODUCTION</span><span>СИНТЕТИЧНА ДЕМОНСТРАЦІЯ · БЕЗ ПРОDUCTION-ДАНИХ</span></footer>}
    <Toast message={toast} onDismiss={() => setToast('')} />
  </div>
}

function DemoControls({ state, update, go }) {
  const [open, setOpen] = useState(false)
  return <div className={`demo-controls ${open ? 'expanded' : ''}`}>
    <button className="demo-controls-toggle" aria-expanded={open} onClick={() => setOpen(value => !value)}><span><i className="demo-dot" /> ПЕРЕМИКАЧ ДЕМО</span><b>{open ? 'Згорнути −' : 'Роль / стан +'}</b></button>
    {open && <div className="demo-controls-content"><label>Перегляд <select value={state.role} onChange={event => { const role = event.target.value; update({ role, stage: role === 'new' ? 'welcome' : role === 'existing' ? 'link' : role === 'owner' ? 'team' : 'admin', section: role === 'owner' ? 'paddock' : 'race' }) }}><option value="new">Новий гравець</option><option value="existing">Існуючий · прив’язка</option><option value="owner">Власник команди</option><option value="admin">Адміністратор</option></select></label><label>Умови <select value={state.demoMode} onChange={event => update({ demoMode: event.target.value, presentationSeen: event.target.value === 'after-presentation' })}><option value="normal">До презентації · відкрито</option><option value="after-presentation">Після відкриття гаражів</option><option value="after-deadline">Після дедлайну · блокування</option><option value="loading">Стан: завантаження</option><option value="empty">Стан: порожньо</option><option value="error">Стан: помилка даних</option></select></label><label>Швидкий перехід <select value={state.stage} onChange={event => go(event.target.value === 'admin' ? 'admin' : ({ dashboard: 'overview', team: 'paddock', reveal: 'paddock', championship: 'championship', garage: 'garage', race: 'race', forecast: 'race', results: 'race' }[event.target.value] || 'race'), event.target.value)}><option value="dashboard">Штаб</option><option value="race">Гонка</option><option value="forecast">Редактор прогнозу</option><option value="results">Результати ГП</option><option value="team">Команди / Паддок</option><option value="reveal">Відкриття гаражів</option><option value="championship">Чемпіонат</option><option value="garage">Гараж / шолом</option><option value="admin">Адмінпанель</option></select></label><span className="demo-controls-note">Це перемикач демосценарію, не автентифікація. Усі дані зберігаються лише в localStorage цього браузера.</span></div>}
  </div>
}

function RaceScreen(props) {
  const { state, activeEvent, forecastComplete, deadlineLocked, scoredForecast, update, go } = props
  const nextIndex = Math.min(DEMO_EVENTS.indexOf(activeEvent) + 1, DEMO_EVENTS.length - 1)
  const team = state.user.seasonTeamId === 'local-team' ? state.localTeam : DEMO_TEAMS.find(item => item.id === state.user.seasonTeamId) || null
  const myPlayer = { id: 'self', ...state.user, name: state.user.name, isSelf: true }
  const currentScore = scoredForecast.rating
  return <div className="page-wrap race-page">
    <div className="race-heading"><div><div className="page-eyebrow">СЕЗОН 2027 · ДЕМОЕТАП {String(DEMO_EVENTS.indexOf(activeEvent)+1).padStart(2,'0')}</div><h1>{activeEvent.name}</h1><p>Оберіть пілотів і збережіть прогноз на етап.</p></div><button className="career-card" onClick={() => go('garage')}><div className="career-avatar"><PlayerHelmet player={state.user}/></div><span><small>МІЙ ПРОФІЛЬ</small><b>{state.user.name || '—'}</b><i>{state.user.number ? `№ ${state.user.number}` : 'Номер не обрано'}</i></span><b className="career-arrow">↗</b></button></div>
    <section className="race-hero panel"><div className="race-hero-main"><div className="round-label"><span>ЕТАП {String(DEMO_EVENTS.indexOf(activeEvent) + 1).padStart(2,'0')}</span><span>ГРАН-ПРІ ЛІГИ</span></div><div className="race-title"><Flag code={activeEvent.flag} /><div><h2>{activeEvent.name}</h2><p>{activeEvent.location}</p></div></div><div className="race-countdown"><span className="countdown-icon">◷</span><span><small>{deadlineLocked ? 'ПРОГНОЗ ЗАБЛОКОВАНО' : 'ДЕДЛАЙН ПРОГНОЗУ'}</small><b>{activeEvent.deadline}</b></span><Tag tone={deadlineLocked ? 'danger' : state.forecastStatus === 'confirmed' ? 'success' : 'accent'}>{deadlineLocked ? 'ЗАКРИТО' : state.forecastStatus === 'confirmed' ? 'ПІДТВЕРДЖЕНО' : 'ВІДКРИТО'}</Tag></div></div><div className="race-hero-visual"><img className="event-portrait" src={ANTONELLI_IMAGE} alt="Гонщик у шоломі CALSMORE" loading="lazy"/></div></section>
    <div className="race-tools"><label className="event-select-label"><span>ОБЕРИ ВІКЕНД ДЛЯ ДЕМО</span><select value={activeEvent.id} onChange={event => update({ selectedEvent: event.target.value, forecast: state.savedForecasts[event.target.value]?.picks || [...START_FORECAST], fastestLap: state.savedForecasts[event.target.value]?.fastestLapPick || 'd1', forecastStatus: state.savedForecasts[event.target.value]?.status || 'draft' })}>{DEMO_EVENTS.map(event => <option key={event.id} value={event.id}>{event.name} · {event.date}</option>)}</select></label><div className="race-action"><span className="saved-indicator"><i className={state.forecastStatus === 'confirmed' ? 'green' : ''} /> {state.forecastStatus === 'confirmed' ? 'ПІДТВЕРДЖЕНО' : 'АВТОЗБЕРЕЖЕННЯ'}</span><Button variant="primary" onClick={() => go('race','forecast')}>Зібрати прогноз <span>↗</span></Button></div></div>
    <div className="race-content-grid"><section className="race-standings panel"><div className="section-header"><div><div className="page-eyebrow">ПІДСУМОК · ДЕМО-ПРОГНОЗИ</div><h2>Чемпіонат уікенду</h2></div><button className="small-link" onClick={() => go('race','results')}>Результати та бали →</button></div>{state.demoMode === 'loading' ? <div className="state-message"><span className="spinner"/> Завантажуємо демонстраційні результати…</div> : state.demoMode === 'empty' ? <div className="state-message">Поки немає опублікованих прогнозів. Створи перший — і таблиця оживе.</div> : state.demoMode === 'error' ? <div className="state-message error-state">Не вдалося прочитати демо-результати. Дані можна відновити, перемкнувши умови у налаштування демо.</div> : <Leaderboard rows={applySelfProfile(getEventLeaderboard(DEMO_EVENTS.indexOf(activeEvent), state.adminResult[activeEvent.id], state.savedForecasts[activeEvent.id]), state.user, state.localTeam)} selfId="self" maxRows={5} onSelect={id => go('race','results')} /> }<div className="standings-footer"><span>РЕЙТИНГОВІ БАЛИ ≠ ОЧКИ ЧЕМПІОНАТУ</span><button onClick={() => go('race','results')}>Повна таблиця ↗</button></div></section><aside className="race-side"><section className="next-event panel"><div className="section-header"><div><div className="page-eyebrow">НАСТУПНИЙ ВІКЕНД</div><h3>{DEMO_EVENTS[nextIndex].name}</h3></div><Flag code={DEMO_EVENTS[nextIndex].flag} /></div><p>{DEMO_EVENTS[nextIndex].location} <span>·</span> {DEMO_EVENTS[nextIndex].date}</p><div className="weekend-lines"><span>П’ЯТНИЦЯ <b>ТРЕНУВАННЯ 01</b></span><span>СУБОТА <b>КВАЛІФІКАЦІЯ</b></span><span>НЕДІЛЯ <b>ГОНКА</b></span></div><button className="small-link" onClick={() => update({ selectedEvent: DEMO_EVENTS[nextIndex].id })}>Обрати етап →</button></section><section className="team-widget panel"><div className="widget-top"><div><div className="page-eyebrow">КОМАНДА СЕЗОНУ</div><h3>{team?.name || 'Не обрана'}</h3></div>{team && <Mark team={team} />}</div>{team ? <div className="team-preview-members">{team.members.slice(0,4).map((id, index) => { const player = id === 'self' ? myPlayer : getPlayerById(id); return <span key={id} style={{ zIndex: 5-index }}><PlayerHelmet player={player} /></span> })}<span className="member-count">{team.members.length} ПІЛОТИ</span></div> : <p className="team-unassigned">Команду не призначено. Її можна вибрати у розділі «Команда».</p>}<button className="small-link" onClick={() => go('paddock','team')}>{team ? 'Відкрити команду →' : 'Перейти до команд →'}</button></section></aside></div>
    <section className="career-steps"><div className="career-step-heading"><div><div className="page-eyebrow">ЛІГА ПРОГНОЗИСТІВ 2027</div><h2>Три розділи для сезону.</h2></div><button className="small-link" onClick={() => go('garage')}>Мій гараж →</button></div><div className="career-step-grid">{[{n:'01',title:'Твій шолом',text:'Завантажте власні фото.',action:'Кастомізувати',to:'garage',icon:'◉'},{n:'02',title:'Паддок команди',text:'Знайди пілотів, яким довіряєш.',action:'Перейти в паддок',to:'paddock',icon:'⌘'},{n:'03',title:'Влуч у десятку',text:'Спрогнозуй фініш десяти пілотів.',action:'Скласти прогноз',to:'race',icon:'↗'}].map(step => <button key={step.n} className="career-step panel" onClick={() => step.n==='03' ? go('race','forecast') : go(step.to)}><span className="step-num">{step.n}</span><span className="step-icon">{step.icon}</span><b>{step.title}</b><small>{step.text}</small><em>{step.action} ↗</em></button>)}</div></section>
  </div>
}

function ForecastScreen({ state, activeEvent, deadlineLocked, scoredForecast, update, setForecast, movePick, chooseDriver, saveForecast, notify }) {
  const [localTab, setLocalTab] = useState('grid')
  const [showRuleDetails, setShowRuleDetails] = useState(false)
  const selected = new Set(state.forecast.filter(Boolean))
  return <div className="page-wrap forecast-page"><button className="back-link" onClick={() => update({ stage:'race', section:'race' })}>← Назад до вікенду</button><div className="forecast-head"><div><div className="page-eyebrow">ПРОГНОЗ · {activeEvent.name.toUpperCase()}</div><h1>Влуч у <em>десятку.</em></h1><p>Розстав десятьох пілотів. Угадай швидке коло. Перемагай.</p></div><div className="forecast-score-card"><div className="forecast-pilot-preview"><PlayerHelmet player={state.user}/><span>{state.user.name || 'Профіль'}{state.user.number ? ` · №${state.user.number}` : ''}</span></div><small>ПОПЕРЕДНІЙ РЕЙТИНГ</small><b>{scoredForecast.rating}<i> / {CANDIDATE_RULES.maximumRating}</i></b><span>Кандидат правил · демо</span></div></div>{deadlineLocked && <div role="alert" className="deadline-alert"><b>ДЕДЛАЙН МИНУВ.</b> Прогноз заблокований у цьому демосценарії. Повернись до демо-перемикача, щоб відкрити його.</div>}<div className="forecast-layout"><section className="forecast-main panel"><div className="section-header"><div><div className="page-eyebrow">СТАРТОВІ ПОЗИЦІЇ</div><h2>Фінішна десятка</h2></div><Tag tone={scoredForecast.valid?'success':'accent'}>{state.forecast.filter(Boolean).length} / 10 ОБРАНО</Tag></div><div className="forecast-mode-tabs"><button className={localTab==='grid'?'active':''} onClick={() => setLocalTab('grid')}>Список пілотів</button><button className={localTab==='lineup'?'active':''} onClick={() => setLocalTab('lineup')}>Позиції · швидке переставляння</button></div>{localTab === 'grid' ? <div className="driver-select-grid">{DRIVERS.map(driver => { const position = state.forecast.indexOf(driver.id); return <button key={driver.id} className={`driver-select ${position>=0?'selected':''}`} disabled={deadlineLocked} onClick={() => { const emptyIndex = state.forecast.findIndex(id => !id); if(position>=0) { const next=[...state.forecast]; next[position]=''; setForecast(next) } else if(emptyIndex>=0) chooseDriver(emptyIndex,driver.id); else notify('Усі позиції заповнено. Зніми одного пілота або поміняй порядок.') }}><span className="driver-color" style={{'--driver-color':driver.color}}/><span><b>{driver.name}</b><small>{driver.team} · #{driver.number}</small></span><span className="driver-position">{position>=0?`P${position+1}`:'＋'}</span></button>})}</div> : <div className="lineup-list">{state.forecast.map((id,index) => <ForecastPosition key={index} {...{id,index,deadlineLocked,chooseDriver,movePick}} />)}</div>}<div className="fastest-lap-select"><div><span className="fastest-icon">◉</span><span><b>Швидке коло</b><small>Один додатковий прогноз · не входить до десятки</small></span></div><select value={state.fastestLap} disabled={deadlineLocked} onChange={event => update({fastestLap:event.target.value,forecastStatus:'draft'})}><option value="">Не обирати</option>{DRIVERS.map(driver => <option key={driver.id} value={driver.id}>{driver.name} · {driver.team}</option>)}</select></div><div className="forecast-submit"><span>{scoredForecast.valid?'Усі позиції готові. Перевір і підтвердь прогноз.':'Обери десять різних пілотів; змінюй порядок стрілками.'}</span><Button onClick={() => saveForecast(false)} disabled={deadlineLocked}>Зберегти чернетку</Button><Button variant="primary" onClick={() => saveForecast(true)} disabled={deadlineLocked}>Підтвердити прогноз <span>↗</span></Button></div>{state.forecastStatus==='confirmed'&&!deadlineLocked&&<div className="confirmed-note">✓ Прогноз підтверджено. До демонстраційного дедлайну його ще можна змінити.</div>}</section><aside className="forecast-aside"><section className="scoring-card panel"><div className="page-eyebrow">ЯК РАХУЄМО?</div><h3>Твій рейтинг<br />цього вікенду.</h3><div className="scoring-points"><ScoringBadge label="Точне місце" value="6"/><ScoringBadge label="Похибка ±1»" value="3"/><ScoringBadge label="Похибка ±2»" value="2"/><ScoringBadge label="Похибка ±3»" value="1"/><ScoringBadge label="Інше / поза топ-10" value="0"/><ScoringBadge label="Вгадав швидке коло" value="+2"/></div><button className="rules-disclosure" aria-expanded={showRuleDetails} onClick={() => setShowRuleDetails(value=>!value)}>{showRuleDetails?'−':'+'} Деталі та застереження</button>{showRuleDetails&&<p className="rules-disclaimer">{CANDIDATE_RULES.label}. Максимум 62 за етап і сезонний тай-брейк P15 — лише кандидати для обговорення. Це не підтвердження голосування чи регламент.</p>}<div className="max-score"><span>МАКСИМУМ ЗА ЕТАП</span><b>62</b></div></section><section className="form-summary panel"><div className="page-eyebrow">ПРОГНОЗ · ЗВЕДЕННЯ</div><div className="summary-row"><span>Позиції без повторів</span><b>{new Set(state.forecast.filter(Boolean)).size}/10</b></div><div className="summary-row"><span>Швидке коло</span><b>{DRIVERS.find(d=>d.id===state.fastestLap)?.name || '—'}</b></div><div className="summary-row"><span>Статус</span><b>{state.forecastStatus==='confirmed'?'Підтверджено':state.forecastStatus==='saved'?'Чернетка':'Не збережено'}</b></div><button className="small-link" onClick={()=>setLocalTab('lineup')}>Перевірити порядок →</button></section></aside></div></div>
}

function ForecastPosition({id,index,deadlineLocked,chooseDriver,movePick}) {
  const driver=DRIVERS.find(d=>d.id===id)
  return <div className="lineup-row"><b className="lineup-rank">P{index+1}</b><span className="driver-color" style={{'--driver-color':driver?.color||'#56616b'}}/><select value={id||''} disabled={deadlineLocked} aria-label={`Пілот на позиції ${index+1}`} onChange={event=>chooseDriver(index,event.target.value)}><option value="">Обери пілота</option>{DRIVERS.map(item=><option key={item.id} value={item.id}>{item.name} · {item.team}</option>)}</select><button aria-label={`Перемістити позицію ${index+1} вгору`} disabled={index===0||deadlineLocked} onClick={()=>movePick(index,-1)}>↑</button><button aria-label={`Перемістити позицію ${index+1} вниз`} disabled={index===9||deadlineLocked} onClick={()=>movePick(index,1)}>↓</button></div>
}

function Leaderboard({ rows, selfId, maxRows, onSelect }) {
  const visible = maxRows ? rows.slice(0,maxRows) : rows
  return <div className="table-scroll"><table className="leaderboard"><thead><tr><th>ПОЗ.</th><th>ПІЛОТ</th><th>ТОЧНІ</th><th>±1</th><th>РЕЙТИНГ</th><th>ОЧКИ ЧЕМП.</th></tr></thead><tbody>{visible.map(row=><tr key={row.id} className={row.id===selfId?'self-row':''} onClick={()=>onSelect?.(row.id)}><td><span className={`rank-number ${row.place===1?'gold':''}`}>{String(row.place).padStart(2,'0')}{row.tied?'=':''}</span></td><td><div className="table-driver"><PlayerHelmet player={row}/><span><b>{row.name}</b><small>{row.isSelf?'ЦЕ ТИ':row.teamId?getTeamById(row.teamId).name:'ПАДДОК'}</small></span></div></td><td>{row.exact ?? '—'}</td><td>{row.plus1 ?? '—'}</td><td><b>{row.rating ?? row.ratingTotal}</b><small className="table-unit">рейтингові</small></td><td><b>{formatDemoPoints(row.championshipPoints)}</b><small className="table-unit">чемпіонат</small></td></tr>)}</tbody></table></div>
}

function ResultsScreen({state,activeEvent,eventIndex,actualTopTen,actualFastest,resultFilter,setResultFilter,go}) {
  const rows = applySelfProfile(getEventLeaderboard(eventIndex,state.adminResult[activeEvent.id],state.savedForecasts[activeEvent.id]),state.user,state.localTeam).map(row=>({...row,championshipPoints:row.championshipPoints}))
  const filtered = resultFilter==='team'?rows.filter(row=>row.teamId===(state.teamId||'honda')):resultFilter==='self'?rows.filter(row=>row.id==='self'):rows
  const selfRow=rows.find(row=>row.id==='self')
  const selfForecast=selfRow?.positionRows||[]
  return <div className="page-wrap results-page"><button className="back-link" onClick={()=>go('race','race')}>← До гонки</button><div className="page-eyebrow">ПІДСУМКИ ВІКЕНДУ <span>·</span> {activeEvent.name.toUpperCase()}</div><div className="results-heading"><div><h1>Кожен бал — <em>твій.</em></h1><p>Від прогнозу до факту: перевір, де влучив і скільки це принесло.</p></div><Tag tone="success">ДЕМО · ОПУБЛІКОВАНО</Tag></div><div className="result-summary-grid"><div className="result-summary panel"><span>ТВОЄ МІСЦЕ</span><strong>{selfRow?.place?`P${selfRow.place}`:'—'}{selfRow?.tied?' =':''}</strong><small>у вікенді</small></div><div className="result-summary panel"><span>РЕЙТИНГОВІ БАЛИ</span><strong>{selfRow?.rating??0}</strong><small>за прогноз</small></div><div className="result-summary panel"><span>ОЧКИ ЧЕМПІОНАТУ</span><strong>{formatDemoPoints(selfRow?.championshipPoints??0)}</strong><small>окремо від рейтингу</small></div><div className="result-summary panel"><span>ТОЧНІ ВЛУЧАННЯ</span><strong>{selfRow?.exact??0}<i> / 10</i></strong><small>місце пілота</small></div></div><section className="result-comparison panel"><div className="section-header"><div><div className="page-eyebrow">ПРОГНОЗ → ФАКТ → ОЦІНКА</div><h2>Деталізація твого результату</h2></div><button className="download-card" onClick={()=>downloadAnnouncement({name:activeEvent.name,place:selfRow?.place,rating:selfRow?.rating,championshipPoints:selfRow?.championshipPoints})}>↓ Картка результату</button></div><div className="table-scroll"><table className="results-table"><thead><tr><th>ПІЛОТ</th><th>ТВІЙ ПРОГНОЗ</th><th>ФАКТИЧНО</th><th>ПОХИБКА</th><th>РЕЙТИНГ</th></tr></thead><tbody>{selfForecast.map(row=>{const driver=DRIVERS.find(d=>d.id===row.driverId);const actualDriver=actualTopTen.indexOf(row.driverId);const pts=row.points;return <tr key={row.driverId}><td><span className="driver-color" style={{'--driver-color':driver?.color}}/>{driver?.name}</td><td>P{row.predictedPosition}</td><td>{actualDriver<0?<Tag tone="danger">ПОЗА ТОП-10</Tag>:`P${actualDriver+1}`}</td><td>{row.error==null?'—':row.error===0?'ТОЧНО':`±${row.error}`}</td><td><b>{pts}</b></td></tr>})}<tr className="fastest-result"><td>Швидке коло · {DRIVERS.find(d=>d.id===state.savedForecasts[activeEvent.id]?.fastestLapPick)?.name||'не обрано'}</td><td>—</td><td>{DRIVERS.find(d=>d.id===actualFastest)?.name}</td><td>{state.savedForecasts[activeEvent.id]?.fastestLapPick===actualFastest?'ВЛУЧАННЯ':'НЕ ВЛУЧЕНО'}</td><td><b>{state.savedForecasts[activeEvent.id]?.fastestLapPick===actualFastest?2:0}</b></td></tr></tbody></table></div><div className="results-footnote">Рейтинг — сума за окремі прогнози. Очки чемпіонату нараховуються за місце в таблиці етапу. Кандидат правил · не затверджений регламент.</div></section><section className="result-leaderboard panel"><div className="section-header"><div><div className="page-eyebrow">РЕЙТИНГОВІ БАЛИ ≠ ОЧКИ ЧЕМПІОНАТУ</div><h2>Таблиця етапу</h2></div><div className="table-filter"><button className={resultFilter==='all'?'active':''} onClick={()=>setResultFilter('all')}>Усі</button><button className={resultFilter==='team'?'active':''} onClick={()=>setResultFilter('team')}>Моя команда</button><button className={resultFilter==='self'?'active':''} onClick={()=>setResultFilter('self')}>Я</button></div></div><Leaderboard rows={rankEventResults(filtered)} selfId="self" /></section><div className="head-to-head panel"><div><div className="page-eyebrow">ОЧНЕ ПОРІВНЯННЯ · ДЕМО</div><h3>Ти проти {getPlayerById('yar').name}</h3></div><div className="head-to-head-score"><span>ТИ <b>{selfRow?.rating??0}</b></span><i>ПРОТИ</i><span>ПАРТНЕР <b>{rows.find(row=>row.id==='yar')?.rating??0}</b></span></div></div></div>
}

function TeamScreen({state,update,teamNameDraft,go,notify}) {
  const [editing,setEditing]=useState(false)
  const [showCreate,setShowCreate]=useState(false)
  const [showFinalize,setShowFinalize]=useState(false)
  const [finalizeAcknowledged,setFinalizeAcknowledged]=useState(false)
  const [newTeam,setNewTeam]=useState({name:'',color:'#e86448',tagline:''})
  const [inviteCode,setInviteCode]=useState('PIT-27-01')
  const [inviteDecision,setInviteDecision]=useState('pending')
  const current=DEMO_TEAMS.find(team=>team.id===state.teamId)||DEMO_TEAMS[0]
  function createTeam(){
    const result=makeLocalTeamDraft(state,newTeam,DEMO_TEAMS)
    if(!result.ok){notify(result.reason);return}
    update(result.state)
    update({teamId:'local-team-draft'})
    setShowCreate(false)
    notify('Чернетку збережено локально. Твоє місце в поточній команді не змінилося.')
  }
  function finalizeTeam(){
    if(!finalizeAcknowledged)return
    update(currentState=>{
      const result=confirmLocalTeamDraft(currentState,finalizeAcknowledged)
      return result.ok?result.state:currentState
    })
    setShowFinalize(false)
    setFinalizeAcknowledged(false)
    notify('Локально підтверджено: ти перейшов лише у власну демокоманду, з одним відкритим місцем. Серверного переходу немає.')
  }
  const teamList=[...DEMO_TEAMS,...(state.localTeam?[state.localTeam]:[]),...(state.localTeamDraft?[state.localTeamDraft]:[])]
  const active=teamList.find(team=>team.id===state.teamId)||current
  const activeMembers=active.members.filter(id=>id!=='self'||state.user.seasonTeamId===active.id).map(id=>id==='self'?{...state.user,id:'self'}:getPlayerById(id))
  return <div className="page-wrap paddock-page"><div className="page-eyebrow">СЕЗОН 2027 <span>·</span> ПАДДОК</div><div className="paddock-heading"><div><h1>Твій гараж.<br /><em>Твої люди.</em></h1><p>Команди та таблиці сезону.</p></div><Button variant="primary" disabled={Boolean(state.localTeam||state.localTeamDraft)} onClick={()=>setShowCreate(true)}>＋ Створити команду</Button></div><div className="paddock-layout"><aside className="team-list panel"><div className="section-header"><div><div className="page-eyebrow">КОНСТРУКТОРИ</div><h2>Команди паддоку</h2></div><span className="count-pill">{teamList.length}</span></div>{teamList.map(team=><button key={team.id} className={`team-list-item ${team.id===state.teamId?'active':''}`} onClick={()=>update({teamId:team.id,teamNameDraft:team.name})}><Mark team={team}/><span><b>{team.name}</b><small>{team.members.length} пілоти · {team.status==='private'?'закритий гараж':team.status==='draft'?'чернетка':'опублікована'}</small></span><span className="team-chevron">→</span></button>)}<div className="paddock-list-note">Умовні знаки й команди — синтетична демонстрація, не реальні логотипи.</div></aside><div className="team-detail-column"><section className="team-detail panel" style={{'--team':active.color}}><div className="team-detail-top"><div className="team-banner-mark"><Mark team={active} size="lg"/><div><div className="page-eyebrow">КОМАНДА · СЕЗОН 2027</div><h2>{editing?<input aria-label="Назва команди" value={teamNameDraft} onChange={event=>update({teamNameDraft:event.target.value})}/>:active.name}</h2></div></div><div className="team-actions">{editing?<><Button onClick={()=>{update(currentState=>{if(currentState.localTeam)return {...currentState,localTeam:{...currentState.localTeam,name:currentState.teamNameDraft}};return {...currentState,localTeam:{...active,name:currentState.teamNameDraft},teamId:'local-team'}});setEditing(false);notify('Чернетку команди збережено в демо.')}}>Зберегти</Button><Button onClick={()=>setEditing(false)}>Скасувати</Button></>:<Button onClick={()=>setEditing(true)}>Редагувати</Button>}<button className="more-button" aria-label="Додаткові дії" onClick={()=>notify('Доступні лише демо-дії для цієї команди.')}>•••</button></div></div>{active.id==='local-team-draft'?<div className="team-draft-confirm"><Tag tone="accent">ЧЕРНЕТКА · НІЧОГО НЕ ПЕРЕЙШЛО</Tag><p>Поточне місце не змінено. Переглянь наслідки та окремо підтвердь створення — тільки тоді локальний демопрофіль перейде до нової команди.</p><Button variant="primary" onClick={()=>{setFinalizeAcknowledged(false);setShowFinalize(true)}}>Переглянути підтвердження</Button></div>:<button className="team-select-profile" type="button" onClick={()=>{if(active.id==='local-team'||active.id===state.user.seasonTeamId){notify('Це вже вибране локальне членство.');return}notify('Приєднання команд до інших складів у цій демоверсії вимкнене: потрібні серверні згода, місце та перевірка умов.')}}>{state.user.seasonTeamId===active.id?'Обрано для профілю':'Перехід недоступний у локальному демо'}</button>}<p className="team-tagline">{active.id==='local-team'?active.tagline||'':active.base}</p><div className="team-stats"><span><b>{activeMembers.length} / 2</b> МІСЦЯ</span><span><b>{seasonTeamPoints(active.id,state)}</b> ОЧКИ ЧЕМПІОНАТУ</span><span><b>{active.status==='private'?'ПРИВАТНИЙ':active.status==='draft'?'ЧЕРНЕТКА':'ОПУБЛІКОВАНИЙ'}</b> СКЛАД</span></div><div className="roster-header"><div><div className="page-eyebrow">ПІЛОТИ КОМАНДИ</div><h3>Склад · {active.status==='private'&&!state.presentationSeen?'закрито до презентації':'відкрито в демо'}</h3></div><Tag tone={active.status==='private'&&!state.presentationSeen?'accent':'success'}>{active.status==='private'&&!state.presentationSeen?'СЕКРЕТНИЙ ДЕМО':'ВІДКРИТО'}</Tag></div>{active.status==='private'&&!state.presentationSeen?<div className="private-roster"><div className="lock-icon">◈</div><b>Склад приховано до «Відкриття гаражів»</b><p>Це лише клієнтський демо-стан. Серверного захисту, авторизації чи конфіденційності тут немає.</p><Button variant="primary" onClick={()=>go('paddock','reveal')}>Перейти до презентації →</Button></div>:<div className="member-list">{activeMembers.map((player,index)=><div className="member-row" key={player.id}><span className="member-place">0{index+1}</span><div className="member-helmet"><PlayerHelmet player={player}/></div><span className="member-name"><b>{player.name}</b><small>{player.isSelf?'ВЛАСНИК · ЦЕ ТИ':'ПІЛОТ · ДЕМО'}</small></span><span className="member-points">{state.teamId==='honda'&&index===0?'186':'142'}<small>рейтингові</small></span><button aria-label={`Дії для ${player.name}`} onClick={()=>notify(player.id==='self'?'Ти — власник цієї демокоманди.':'Управління членством доступне лише як локальна симуляція.')}>•••</button></div>)}</div>}{active.id==='honda'&&<div className="team-history-note"><Tag tone="accent">СИНТЕТИЧНИЙ ПРИКЛАД</Tag><p>Honda створено лише у цьому прототипі. Реальний Audi й історія його даних не змінювались.</p></div>}</section>{active.id==='local-team'?<section className="team-invite panel"><div><div className="page-eyebrow">ЗАПРОШЕННЯ В ГАРАЖ · ЛОКАЛЬНЕ ДЕМО</div><h3>Запроси нового пілота.</h3><p>Симуляція надсилання, прийняття або відхилення запрошення.</p></div><div className="invite-control"><label>ДЕМО-КОД<input value={inviteCode} onChange={event=>setInviteCode(event.target.value.toUpperCase())}/></label><Button onClick={()=>{if(!inviteCode.trim()){notify('Введи демо-код запрошення.');return}setInviteDecision('sent');notify(`Запрошення ${inviteCode} створено локально.`)}}>Створити інвайт</Button></div><div className="invite-preview"><span><b>Запрошення від {active.name}</b><small>Код {inviteCode} · локальна демосистема</small></span><div><Button onClick={()=>{setInviteDecision('accepted');notify('Учасника додано до демо-складу.') }}>Прийняти</Button><Button onClick={()=>{setInviteDecision('declined');notify('Запрошення відхилено в демо.') }}>Відхилити</Button></div></div>{inviteDecision!=='pending'&&<Tag tone={inviteDecision==='accepted'?'success':'accent'}>СТАН: {inviteDecision==='accepted'?'ПРИЙНЯТО':inviteDecision==='declined'?'ВІДХИЛЕНО':'НАДІСЛАНО'} · ДЕМО</Tag>}</section>:<div className="team-invite panel team-invite-locked"><b>{active.id==='local-team-draft'?'Запрошення ще недоступні':'Запрошення вимкнені для чужих демокоманд'}</b><p>{active.id==='local-team-draft'?'Спершу пройди окреме підтвердження створення.':'Без підтверджених згод, вільного місця та серверної транзакції інвайти тут не змінюють склад.'}</p></div>}</div></div>{showCreate&&<div className="modal-backdrop" role="presentation" onClick={event=>event.target===event.currentTarget&&setShowCreate(false)}><div className="dialog panel" role="dialog" aria-modal="true" aria-labelledby="create-team-title"><button className="modal-close" onClick={()=>setShowCreate(false)} aria-label="Закрити">×</button><div className="page-eyebrow">НОВИЙ ГАРАЖ · ДЕМО</div><h2 id="create-team-title">Створи власний бокс.</h2><label className="field-label">Назва команди<input value={newTeam.name} onChange={event=>setNewTeam({...newTeam,name:event.target.value})} placeholder="Наприклад, Honda" /></label><label className="field-label">Кольорова ідентичність<input type="color" value={newTeam.color} onChange={event=>setNewTeam({...newTeam,color:event.target.value})}/></label><label className="field-label">Слоган<input value={newTeam.tagline} onChange={event=>setNewTeam({...newTeam,tagline:event.target.value})} placeholder="Власний курс · свій ритм"/></label><p className="dialog-note">Спершу буде лише локальна чернетка: без зміни членства, вакансії чи інвайтів. Жодних брендових логотипів не додаємо.</p><Button variant="primary" onClick={createTeam}>Зберегти чернетку</Button></div></div>}
    {showFinalize&&<div className="modal-backdrop" role="presentation" onClick={event=>event.target===event.currentTarget&&setShowFinalize(false)}><div className="dialog panel team-finalize-dialog" role="dialog" aria-modal="true" aria-labelledby="finalize-team-title"><button className="modal-close" onClick={()=>setShowFinalize(false)} aria-label="Закрити">×</button><div className="page-eyebrow">ОКРЕМЕ ПІДТВЕРДЖЕННЯ · ЛИШЕ ДЕМО</div><h2 id="finalize-team-title">Створити {state.localTeamDraft?.name}?</h2><p>Після підтвердження цей локальний браузер покаже тебе засновником нової команди з одним вільним місцем. Поточне місце зміниться лише для твого демопрофілю. Запрошень чи публікації оголошення автоматично не буде.</p><p>Ця демонстрація не резервує місце, не виконує серверну транзакцію та не змінює справжні акаунти або склади.</p><label className="team-finalize-check"><input type="checkbox" checked={finalizeAcknowledged} onChange={event=>setFinalizeAcknowledged(event.target.checked)}/><span>Я розумію: це лише локальний приклад, а рішення є окремим від чернетки.</span></label><div className="team-finalize-actions"><Button onClick={()=>setShowFinalize(false)}>Назад до чернетки</Button><Button variant="primary" disabled={!finalizeAcknowledged} onClick={finalizeTeam}>Підтвердити локальну демокоманду</Button></div></div></div>}</div>
}

function seasonTeamPoints(teamId,state){if(teamId==='local-team')return 0;return getSeasonData(state.adminResult,state.savedForecasts[DEMO_EVENTS[0].id]||null).teams.find(team=>team.id===teamId)?.championshipPoints||0}

function ChampionshipScreen({state,season,go,setState}) {
  const [tab,setTab]=useState('drivers')
  const [selected,setSelected]=useState('self')
  const [h2hOpponent,setH2hOpponent]=useState('yar')
  const [archive,setArchive]=useState(false)
  const selectedPlayer=season.players.find(player=>player.id===selected)||season.players[0]
  const selfPlayer=season.players.find(player=>player.id==='self')
  const headToHead=season.players.find(player=>player.id===h2hOpponent)||season.players.find(player=>player.id==='yar')
  return <div className="page-wrap championship-page"><div className="page-eyebrow">СЕЗОН 2027 <span>·</span> ЧЕМПІОНАТ</div><div className="championship-heading"><div><h1>Дорога до <em>титулу.</em></h1><p>Кожен етап — твоя історія. Особисті й командні очки в одній таблиці.</p></div><Tag tone="accent">{season.players.reduce((sum,p)=>sum+p.eventCount,0)/Math.max(season.players.length,1)} ДЕМО-ЕТАПИ ЗАРАХОВАНО</Tag></div><section className="champ-leader panel"><div className="champ-leader-label"><span>ЛІДЕР ЧЕМПІОНАТУ</span><span>ПІСЛЯ 3 ДЕМО-ЕТАПІВ</span></div><div className="champ-leader-content"><div className="champ-rank">01</div><PlayerHelmet player={season.players[0]} className="champ-helmet"/><div><small>ГРАВЕЦЬ ЛІГИ · {season.players[0]?.teamId?.toUpperCase()}</small><h2>{season.players[0]?.name}</h2><span>{season.players[0]?.events?.length||0} етапи · <b>{season.players[0]?.ratingTotal||0}</b> рейтингових балів</span></div><div className="champ-total"><b>{formatDemoPoints(season.players[0]?.championshipPoints||0)}</b><small>ОЧКИ ЧЕМПІОНАТУ</small></div></div><div className="champ-leader-footer"><span>МАКСИМУМ ЗА ЕТАП <b>25 очок чемпіонату*</b></span><span>*Кандидат системи нарахування · не затверджено</span></div></section><div className="championship-layout"><section className="champ-table-panel panel"><div className="champ-table-head"><div className="table-filter"><button className={tab==='drivers'?'active':''} onClick={()=>setTab('drivers')}>Пілоти</button><button className={tab==='teams'?'active':''} onClick={()=>setTab('teams')}>Команди</button></div><button className="small-link" onClick={()=>setArchive(!archive)}>{archive?'Сховати архів':'Архів сезонів'} ↗</button></div>{tab==='drivers'?<div className="table-scroll"><table className="standings-table"><thead><tr><th>ПОЗ</th><th>ПІЛОТ</th>{[1,2,3,4].map(index=><th key={index}>Э{index}</th>)}<th>РЕЙТИНГ</th><th>ЧЕМП.</th></tr></thead><tbody>{season.players.map(player=><tr key={player.id} className={`${player.id===selected?'selected-row':''} ${player.id==='self'?'self-row':''}`} onClick={()=>setSelected(player.id)}><td><b>{String(player.rank).padStart(2,'0')}{player.tied?'=':''}</b></td><td><div className="table-driver"><PlayerHelmet player={player}/><span><b>{player.name}</b><small>{player.id==='self'?'ЦЕ ТИ':getTeamById(player.teamId).name}</small></span></div></td>{DEMO_EVENTS.map(event=><td key={event.id}>{player.events.find(e=>e.eventId===event.id)?.place?`P${player.events.find(e=>e.eventId===event.id).place}`:'—'}</td>)}<td><b>{player.ratingTotal}</b></td><td><b>{formatDemoPoints(player.championshipPoints)}</b></td></tr>)}</tbody></table></div>:<div className="table-scroll"><table className="standings-table"><thead><tr><th>ПОЗ</th><th>КОМАНДА</th><th>ПІЛОТИ</th><th>РЕЙТИНГ</th><th>ЧЕМПІОНАТ</th></tr></thead><tbody>{season.teams.map((team,index)=><tr key={team.id}><td><b>{String(index+1).padStart(2,'0')}</b></td><td><span className="table-team"><Mark team={team}/><b>{team.name}</b></span></td><td>{team.members.length}</td><td>{team.ratingTotal}</td><td><b>{formatDemoPoints(team.championshipPoints)}</b></td></tr>)}</tbody></table></div>}<div className="champ-table-note">Рейтинг за прогнози та чемпіонатні очки показані окремо. Рейтингова нічиїх розв’язуємо за точними місцями, ±1, ±2, ±3 та кількістю пілотів у топ-10; сезонна шкала P15 — лише кандидат. Рівність тай-брейків ділить місце.</div>{archive&&<div className="archive-panel"><div className="page-eyebrow">АРХІВ · СИНТЕТИЧНИЙ ДЕМО</div><div className="archive-row"><span>2027 · Демосезон</span><b>{season.players[0]?.name}</b><Tag>У ПРОЦЕСІ</Tag></div><div className="archive-row"><span>2026 · Демонстраційний приклад</span><b>Архівний сезон</b><Tag>ДЕМО</Tag></div></div>}</section><aside className="champ-aside"><section className="selected-player panel"><div className="page-eyebrow">ОБРАНИЙ ПІЛОТ</div><div className="selected-player-id"><PlayerHelmet player={selectedPlayer}/><div><b>{selectedPlayer.name}</b><small>{selectedPlayer.isSelf?'ТВОЯ КАР’ЄРА':getTeamById(selectedPlayer.teamId).name}</small></div></div><div className="selected-player-stats"><span><b>{selectedPlayer.rank||'—'}</b> МІСЦЕ</span><span><b>{formatDemoPoints(selectedPlayer.championshipPoints)}</b> ЧЕМП.</span><span><b>{selectedPlayer.ratingTotal}</b> РЕЙТИНГ</span></div><div className="event-mini-list">{selectedPlayer.events.map((event,index)=><div key={event.eventId}><span>{DEMO_EVENTS.find(item=>item.id===event.eventId)?.name}</span><b>P{event.place}{event.tied?'=':''} · {formatDemoPoints(event.championshipPoints)} оч.</b></div>)}</div></section><section className="h2h-card panel"><div className="page-eyebrow">ОЧНЕ ПОРІВНЯННЯ</div><h3>Порівняй сезон.</h3><label>Суперник<select value={h2hOpponent} onChange={event=>setH2hOpponent(event.target.value)}>{season.players.filter(player=>player.id!=='self').map(player=><option key={player.id} value={player.id}>{player.name}</option>)}</select></label><div className="h2h-compare"><span>{selfPlayer?.name}<b>{formatDemoPoints(selfPlayer?.championshipPoints)}</b></span><i>ПРОТИ</i><span>{headToHead?.name}<b>{formatDemoPoints(headToHead?.championshipPoints)}</b></span></div></section></aside></div><div className="champ-rule-note"><b>Важливо.</b> Система 6/3/2/1/0, +2 за швидке коло, максимум 62, сезонна шкала P15 і тай-брейки — кандидат для демонстрації, не підтверджений регламент і не зміна статусу голосування.</div></div>
}

function GarageScreen({ state, update, go, notify }) {
  const teamName = getSeasonTeamName(state.user, state)
  return <div className="page-wrap garage-page">
    <button className="back-link" onClick={() => go('profile', 'league-profile')}>← До профілю</button>
    <HelmetStudio user={state.user} teamName={teamName} update={update} notify={notify} />
  </div>
}

function AdminScreen({state,update,adminPreview,setAdminPreview,confirmDanger,setConfirmDanger,notify,actualTopTen,actualFastest}) {
  const [adminEvent,setAdminEvent]=useState(state.selectedEvent)
  const event=DEMO_EVENTS.find(item=>item.id===adminEvent)||DEMO_EVENTS[0]
  const eventIndex=DEMO_EVENTS.indexOf(event)
  const currentOverride=state.adminResult[event.id]
  const [draft,setDraft]=useState({topTen:currentOverride?.topTen||event.actualTopTen,fastestLap:currentOverride?.fastestLap||event.actualFastestLap})
  const [sessionStatus,setSessionStatus]=useState('open')
  const [resultError,setResultError]=useState('')
  const [releaseStatus,setReleaseStatus]=useState('hidden')
  const [rosterReady,setRosterReady]=useState(false)
  const [correctionMode,setCorrectionMode]=useState(false)
  const [correctionReason,setCorrectionReason]=useState('')
  const originalRows=applySelfProfile(getEventLeaderboard(eventIndex,currentOverride,state.savedForecasts[event.id]),state.user,state.localTeam)
  const previewRows=rankEventResults(applySelfProfile(getEventLeaderboard(eventIndex,{topTen:draft.topTen,fastestLap:draft.fastestLap},state.savedForecasts[event.id]),state.user,state.localTeam))
  const validDraft=draft.topTen.length===10&&new Set(draft.topTen).size===10&&draft.topTen.every(id=>DRIVERS.some(driver=>driver.id===id))&&DRIVERS.some(driver=>driver.id===draft.fastestLap)
  useEffect(()=>{setDraft({topTen:currentOverride?.topTen||event.actualTopTen,fastestLap:currentOverride?.fastestLap||event.actualFastestLap})},[event.id])
  function updateAdminLog(action){update(current=>({...current,adminLog:[{at:new Date().toLocaleString('uk-UA'),event:event.id,action},...current.adminLog].slice(0,30)}))}
  function publish(){if(!validDraft){setResultError('Заповни десять унікальних позицій і вибери швидке коло.');return}if(correctionMode&&!correctionReason.trim()){setResultError('Для корекції обов’язково вкажи причину перед публікацією.');return}const result={topTen:[...draft.topTen],fastestLap:draft.fastestLap,published:true,correction:correctionMode,reason:correctionReason};update(current=>({...current,adminResult:{...current.adminResult,[event.id]:result}}));updateAdminLog(correctionMode?'Корекцію опубліковано':'Результат підтверджено й опубліковано');setResultError('');setAdminPreview(false);notify(correctionMode?'Корекцію опубліковано лише в демо.':'Результати опубліковано лише в демо.')}
  function closeDanger(){setConfirmDanger(false);setReleaseStatus('visible');setRosterReady(false);updateAdminLog('Небезпечна дія: демо-склади відкрито без ready-чекліста')}
  return <div className="page-wrap admin-page"><div className="admin-banner"><div><div className="page-eyebrow">ДЕМОПАНЕЛЬ АДМІНІСТРАТОРА <span>·</span> ІЗОЛЬОВАНИЙ КОНТУР</div><h1>Операційна <em>панель.</em></h1><p>Усі дії залишаються в локальній демо-системі. Жодних production-записів.</p></div><Tag tone="danger">НЕ PRODUCTION</Tag></div><div className="admin-dashboard-grid"><aside className="admin-sidebar panel"><div className="page-eyebrow">СТАТУС СЕЗОНУ</div><div className="admin-status-line"><span>Активний раунд</span><b>{event.name}</b></div><div className="admin-status-line"><span>Прогнози</span><b>{sessionStatus==='open'?'Прийом відкрито':'Прийом закрито'}</b></div><div className="admin-status-line"><span>Публікація</span><b>{currentOverride?.published?'Опубліковано':'Чернетка'}</b></div><div className="admin-status-line"><span>Склади</span><b>{releaseStatus==='visible'?'Відкрито':'Приховані в демо'}</b></div><div className="admin-separator"/><label>Гран-прі<select value={adminEvent} onChange={event=>{setAdminEvent(event.target.value);update({selectedEvent:event.target.value})}}>{DEMO_EVENTS.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label><button className="admin-side-link" onClick={()=>setSessionStatus(value=>value==='open'?'closed':'open')}>◷ <span>{sessionStatus==='open'?'Закрити прогноз':'Відкрити прогноз'}</span><b>{sessionStatus==='open'?'→':'↺'}</b></button><button className="admin-side-link" onClick={()=>notify('Демо-перелік учасників: 8 синтетичних пілотів.')}>♙ <span>Учасники <small>8 синтетичних</small></span><b>→</b></button><button className="admin-side-link" onClick={()=>notify('Список із чотирьох команд доступний у Паддоку.')}>⌘ <span>Команди <small>4 + локальні</small></span><b>→</b></button><button className="admin-side-link" onClick={()=>setRosterReady(value=>!value)}>◈ <span>Готовність складів <small>{rosterReady?'4 / 4 готові':'Перевірити mock'}</small></span><b>{rosterReady?'✓':'→'}</b></button></aside><div className="admin-workspace"><section className="admin-results-editor panel"><div className="section-header"><div><div className="page-eyebrow">01 · ВВЕДЕННЯ РЕЗУЛЬТАТУ</div><h2>Фінішна десятка</h2></div><Tag tone={validDraft?'success':'danger'}>{validDraft?'ВАЛІДНО':'Є ПОМИЛКИ'}</Tag></div><div className="admin-result-grid">{draft.topTen.map((driverId,index)=><label key={index} className="admin-position"><span>P{index+1}</span><select value={driverId} onChange={event=>{const next=[...draft.topTen];next[index]=event.target.value;setDraft({...draft,topTen:next});setAdminPreview(false)}} aria-label={`Фактичний результат позиція ${index+1}`}><option value="">Пілот</option>{DRIVERS.map(driver=><option key={driver.id} value={driver.id}>{driver.name} · {driver.team}</option>)}</select><button aria-label={`Перемістити результат P${index+1} вгору`} disabled={index===0} onClick={()=>{const next=[...draft.topTen];[next[index],next[index-1]]=[next[index-1],next[index]];setDraft({...draft,topTen:next});setAdminPreview(false)}}>↑</button><button aria-label={`Перемістити результат P${index+1} вниз`} disabled={index===9} onClick={()=>{const next=[...draft.topTen];[next[index],next[index+1]]=[next[index+1],next[index]];setDraft({...draft,topTen:next});setAdminPreview(false)}}>↓</button></label>)}</div><label className="field-label fastest-admin">Швидке коло<select value={draft.fastestLap} onChange={event=>{setDraft({...draft,fastestLap:event.target.value});setAdminPreview(false)}}>{DRIVERS.map(driver=><option key={driver.id} value={driver.id}>{driver.name} · {driver.team}</option>)}</select></label>{!validDraft&&<div className="admin-error">Помилка валідації: у фінішній десятці мають бути рівно десять різних пілотів.</div>}{resultError&&<div className="admin-error">{resultError}</div>}<div className="admin-stage-actions"><Button onClick={()=>{if(!validDraft){setResultError('Спершу виправ помилки в результаті.');return}setAdminPreview(true);updateAdminLog('Результат пройшов валідацію; preview обчислень створено')}}>02 · Валідувати й переглянути</Button>{currentOverride?.published&&<Button onClick={()=>{setCorrectionMode(true);setAdminPreview(false);notify('Режим корекції активний; порівняй зміни перед публікацією.')}}>Підготувати корекцію</Button>}<Button variant="primary" disabled={!adminPreview||!validDraft} onClick={()=>publish()}>03 · Підтвердити й опублікувати</Button></div>{adminPreview&&<div className="admin-preview-block"><div className="section-header"><div><div className="page-eyebrow">ПОПЕРЕДНІЙ ПЕРЕГЛЯД · НІЧОГО НЕ ОПУБЛІКОВАНО</div><h3>{correctionMode?'Порівняння корекції':'Попередній перерахунок'}</h3></div><Tag tone="success">ВАЛІДАЦІЯ ПРОЙШЛА</Tag></div>{correctionMode&&<label className="field-label">Причина корекції<input value={correctionReason} onChange={event=>setCorrectionReason(event.target.value)} placeholder="Наприклад, уточнення фактичного фінішу" /></label>}<div className="admin-preview-diff">{previewRows.slice(0,5).map(row=>{const old=originalRows.find(item=>item.id===row.id);return <div key={row.id}><span>{row.name}</span><span>{old?`P${old.place} · ${formatDemoPoints(old.championshipPoints)} оч.`:'—'}</span><b>→ P{row.place} · {formatDemoPoints(row.championshipPoints)} оч.</b></div>})}</div><p>Рейтинг прогнозу й очки чемпіонату перераховані окремо за кандидатними правилами. Це preview мок-даних.</p></div>}</section><section className="admin-ops-grid"><div className="admin-ops-card panel"><div className="page-eyebrow">02 · ГОТОВНІСТЬ</div><h3>Перевір перед стартом.</h3><div className="checklist-row"><span>Сесії та дедлайни</span><Tag tone={sessionStatus==='open'?'success':'accent'}>{sessionStatus==='open'?'ВІДКРИТО':'ЗАКРИТО'}</Tag></div><div className="checklist-row"><span>Учасники в демо</span><b>8 / 8</b></div><div className="checklist-row"><span>Команди в демо</span><b>4 / 4</b></div><div className="checklist-row"><span>Склад підтвердив готовність</span><b>{rosterReady?'4 / 4':'2 / 4'}</b></div><div className="checklist-row"><span>Проблемні записи</span><b>{validDraft?'0':'1'}</b></div><Button onClick={()=>setRosterReady(value=>!value)}>{rosterReady?'Скасувати готовність':'Позначити всі демо-склади готовими'}</Button></div><div className="admin-ops-card danger-zone panel"><div className="page-eyebrow">03 · НЕБЕЗПЕЧНА ДІЯ</div><h3>Відкрити всі склади.</h3><p>Зміна видимості для всіх учасників демонстраційної системи. Це не серверний контроль і не змінює production.</p>{confirmDanger?<div className="danger-confirm"><b>Вплив:</b> усі demo-команди перестануть показуватись як «секретні». Повернути стан автоматично неможливо — лише скидання демо.<label className="check-row"><input type="checkbox" checked={rosterReady} onChange={event=>setRosterReady(event.target.checked)}/><span>Я розумію незворотність цього demo-кроку.</span></label><Button variant="danger" disabled={!rosterReady} onClick={closeDanger}>Підтвердити відкриття</Button><Button onClick={()=>setConfirmDanger(false)}>Скасувати</Button></div>:<Button variant="danger" onClick={()=>setConfirmDanger(true)}>Відкрити склади · небезпечно</Button>}</div></section><section className="admin-log panel"><div className="section-header"><div><div className="page-eyebrow">04 · ЖУРНАЛ</div><h3>Історія демонстраційних дій</h3></div><Tag>ЛОКАЛЬНО</Tag></div>{state.adminLog.length?<div className="admin-log-list">{state.adminLog.map((row,index)=><div key={index}><time>{row.at}</time><span>{row.action}</span><b>{DEMO_EVENTS.find(item=>item.id===row.event)?.name||'Сезон'}</b></div>)}</div>:<div className="empty-log">Ще немає дій. Перевірка й публікація створять локальний запис.</div>}</section></div></div><div className="admin-warning">Адмінпанель повністю mock: немає реальних ролей, API, авторитетного підрахунку, аудиту сервера або захищеної публікації. Ніколи не використовуйте як інтерфейс production-адміністрування.</div></div>
}

function PresentationScreen({state,update,notify}) {
  const [index,setIndex]=useState(0)
  const [dismissed,setDismissed]=useState(false)
  const [expanded,setExpanded]=useState(false)
  const [reduced,setReduced]=useState(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const ownerTeam=[...DEMO_TEAMS,...(state.localTeam?[state.localTeam]:[])].find(item=>item.id===state.teamId)||DEMO_TEAMS[0]
  const publishedTeams=[ownerTeam,...DEMO_TEAMS.filter(item=>item.status==='published'&&item.id!==ownerTeam.id)]
  const team=publishedTeams[index%publishedTeams.length]
  const members=team.members.map(id=>id==='self'?{...state.user,id:'self',isSelf:true}:getPlayerById(id))
  function finish(){update({presentationSeen:true});setDismissed(true);notify('«Відкриття гаражів» завершено. Видимість змінилася лише в локальному mock.')}
  if(dismissed)return <div className="page-wrap presentation-finished"><Tag tone="success">ГАРАЖІ ВІДКРИТО · ДЕМО</Tag><h1>Паддок <em>тебе чекає.</em></h1><p>Відкрий сторінку команди, щоб побачити демонстраційні склади.</p><Button variant="primary" onClick={()=>update({stage:'team',section:'paddock'})}>До списку команд →</Button></div>
  return <section className={`presentation-screen ${reduced?'reduce':''}`}><div className="presentation-top"><button className="back-link" onClick={()=>update({stage:'team',section:'paddock'})}>← До паддоку</button><Tag>ВІДКРИТТЯ КОМАНД · ДЕМО</Tag><button className="skip-presentation" onClick={finish}>Пропустити презентацію ↗</button></div><div className="presentation-progress">{publishedTeams.map((item,i)=><span key={item.id} className={i<=index?'active':''}/>)}</div><div className="presentation-content" key={team.id}><div className="reveal-label">ГАРАЖ ВІДЧИНЕНО <span>2027</span></div><Mark team={team} size="lg"/><h1>{team.name}</h1><p className="reveal-motto">{team.base}</p><div className="reveal-crew">{members.map((player,i)=><div key={player.id} className="reveal-driver" style={{'--delay':`${i*100}ms`}}><PlayerHelmet player={player}/><div><small>ГРАВЕЦЬ ЛІГИ · 0{i+1}</small><b>{player.name}</b><span>#{player.number} · {player.isSelf?'МОЯ КОМАНДА':'ПІЛОТ'}</span></div></div>)}</div><button className="reveal-expand" aria-expanded={expanded} onClick={()=>setExpanded(value=>!value)}>{expanded?'− Сховати маніфест':'+ Показати картку оголошення'}</button>{expanded&&<div className="reveal-manifest"><span>ЛІГА ПРОГНОЗИСТІВ 2027 · ПРЕЗЕНТАЦІЯ КОМАНДИ</span><h2>{team.name} <i>·</i> СЕЗОН 27</h2><p>Чотири пілоти. Одна траєкторія. Наш паддок починається тут.</p><button onClick={()=>downloadAnnouncement({name:`${team.name} · відкриття гаража`,place:null,rating:null,championshipPoints:null})}>↓ Завантажити картку оголошення</button></div>}</div><div className="presentation-bottom"><label><input type="checkbox" checked={reduced} onChange={event=>setReduced(event.target.checked)}/> Менше руху</label><div><Button onClick={()=>setIndex(value=>(value-1+publishedTeams.length)%publishedTeams.length)}>← Попередня</Button>{index<publishedTeams.length-1?<Button variant="primary" onClick={()=>setIndex(value=>value+1)}>Наступна команда →</Button>:<Button variant="primary" onClick={finish}>Відкрити паддок ✓</Button>}</div><span>{index+1} / {publishedTeams.length}</span></div><small className="presentation-disclaimer">Вміст складів — локальний mock; приховування в цьому UI не є серверним захистом.</small></section>
}

function downloadAnnouncement() {
  const photo = new Image()
  photo.onload = () => {
    const canvas = document.createElement('canvas')
    canvas.width = photo.naturalWidth || 1080
    canvas.height = photo.naturalHeight || 1080
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(photo, 0, 0, canvas.width, canvas.height)
    const link = document.createElement('a')
    link.download = 'liga-prohnozystiv-foto.jpg'
    link.href = canvas.toDataURL('image/jpeg', 0.92)
    link.click()
  }
  photo.src = ANTONELLI_IMAGE
}

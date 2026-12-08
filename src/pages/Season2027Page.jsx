import { useNavigate } from 'react-router-dom'
import { useEffect, useMemo, useState } from 'react'
import './Season2027Lab.css'
import configA from '../../experiments/season-2027-lab/config-a.json'
import configB from '../../experiments/season-2027-lab/config-b.json'
import configC from '../../experiments/season-2027-lab/config-c.json'

const configs = { A: configA, B: configB, C: configC }
const cNotice = 'В: позиції + швидке коло. Без відсутніх історичних прогнозів провалу та Joker. Не повна симуляція регламенту В'
const disclaimer = 'Ретроспективна симуляція правил-кандидатів 2027 на поточних збережених заявках і результатах основних гонок 2026. Це експеримент, не аудит чи сертифікація історії; учасники подавали ці заявки за іншого регламенту.'

function download(name, contents, mime) {
  const url = URL.createObjectURL(new Blob([contents], { type: mime }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  URL.revokeObjectURL(url)
}

async function downloadArtifact(kind) {
  const assets = {
    races: () => import('../../experiments/season-2027-lab/race_results.csv?raw'),
    season: () => import('../../experiments/season-2027-lab/season_standings.csv?raw'),
    ties: () => import('../../experiments/season-2027-lab/tie_break_audit.csv?raw'),
    issues: () => import('../../experiments/season-2027-lab/data_issues.csv?raw'),
  }
  if (kind === 'json') {
    const [{ default: fullResult }, { default: snapshot }] = await Promise.all([
      import('../../experiments/season-2027-lab/simulation-output.json'),
      import('../../experiments/season-2027-lab/input_snapshot.json'),
    ])
    download('season-2027-lab.json', JSON.stringify({ snapshot, result: fullResult }, null, 2), 'application/json')
    return
  }
  const module = await assets[kind]()
  const names = { races: 'race_results.csv', season: 'season_standings.csv', ties: 'tie_break_audit.csv', issues: 'data_issues.csv' }
  download(names[kind], module.default, 'text/csv;charset=utf-8')
}

export default function Season2027Page() {
  const navigate = useNavigate()
  const [variant, setVariant] = useState('A')
  const [result, setResult] = useState(null)
  const [raceKey, setRaceKey] = useState('')
  useEffect(() => {
    let active = true
    import('../../experiments/season-2027-lab/simulation-ui.json').then(({ default: data }) => {
      if (active) { setResult(data); setRaceKey(data.raceStandings[0]?.stageKey ?? '') }
    })
    return () => { active = false }
  }, [])
  const race = useMemo(() => result?.raceStandings.find(item => item.stageKey === raceKey), [result, raceKey])
  const seasonRows = result?.seasonStandings[variant] ?? []
  const raceRows = race?.forecasts ?? []
  const raceRanked = race?.variants?.[variant] ?? []
  const commonAB = result?.fullABRaceKeys ?? []
  const issueCounts = {
    races: result?.racesInSnapshot ?? 0,
    forecasts: result?.forecastsInSnapshot ?? 0,
    sharedAB: commonAB.length,
    cRaces: result?.cKnownComponentsRaceCount ?? 0,
  }
  const variantLabel = variant === 'C' ? 'В — спостережувані компоненти' : `Режим ${variant}`
  const rankById = new Map(raceRanked.map(row => [row.forecastId, row]))
  const rankedRows = raceRows.map(row => ({ ...row, ...(rankById.get(row.forecastId) ?? {}), shownPlace: rankById.get(row.forecastId)?.place ?? null }))

  if (!result) return <main className="season-2027-page lab-page"><header className="lab-header"><div className="season-2027-mark">SF<span> / LAB 27</span></div><h1>РЕГЛАМЕНТ<br /><span>2027</span></h1><p className="lab-disclaimer">Завантажуємо локальний результат симуляції…</p></header></main>

  return <main className="season-2027-page lab-page">
    <button className="season-2027-back" onClick={() => navigate('/')}>← НАЗАД</button>
    <header className="lab-header">
      <div className="season-2027-mark">SF<span> / LAB 27</span></div>
      <p className="season-2027-kicker">АРХІВНА ЛАБОРАТОРІЯ · НЕ СЕЗОН 2027</p>
      <h1>РЕГЛАМЕНТ<br /><span>2027</span></h1>
      <p className="lab-disclaimer">{disclaimer}</p>
    </header>

    <section className="lab-notice" role="status">
      <span className="lab-notice-dot" />
      <div><strong>Реальні локальні розрахунки доступні · без запису у production.</strong>
        <p>Покриття: {issueCounts.races} гонок / {issueCounts.forecasts} прогнозів. Спільний повний набір A/B: {issueCounts.sharedAB} етапів. Відомі компоненти C: {issueCounts.cRaces} етапів. Неповні заявки й поля позначені окремо, не замінені нулями.</p></div>
    </section>

    <section className="lab-section">
      <div className="lab-section-title"><span>01</span><h2>ПАРАМЕТРИ РЕЖИМІВ</h2></div>
      <div className="lab-candidates lab-three-candidates">{Object.values(configs).map((config, index) => <article className={`lab-candidate candidate-${config.id.toLowerCase()}`} key={config.id}>
        <div className="lab-card-heading"><span>{config.label}</span><small>ЕКСПЕРИМЕНТ</small></div>
        <dl>
          <div><dt>Позиції P1–P10</dt><dd>6 / 3 / 2 / 1 / 0</dd></div>
          <div><dt>Швидке коло</dt><dd>+{config.race.fastestLap}</dd></div>
          <div><dt>Прорив</dt><dd>{config.race.breakthrough == null ? 'недоступний у C' : `+${config.race.breakthrough}`}</dd></div>
          <div><dt>Шкала чемпіонату</dt><dd>25–18–15–12–10–8–6–4–2–1</dd></div>
        </dl>
        {index === 1 && <p className="lab-candidate-note">Golden/Silver-піки відсутні. Нерозв’язані групи усереднені технічно лише для таблиці, це не фінальний регламент.</p>}
        {index === 2 && <p className="lab-candidate-note">{cNotice}</p>}
      </article>)}</div>
    </section>

    <section className="lab-section">
      <div className="lab-section-title"><span>02</span><h2>СЕЗОННИЙ ЗАЛІК</h2></div>
      <div className="lab-tabs" role="tablist" aria-label="Режим симуляції">
        {['A', 'B', 'C'].map(id => <button key={id} type="button" role="tab" aria-selected={variant === id} className={variant === id ? 'active' : ''} onClick={() => setVariant(id)}>{id === 'C' ? 'В · відомі компоненти' : `Режим ${id}`}</button>)}
      </div>
      <p className="lab-footnote">{variant === 'A' || variant === 'B' ? `Основне порівняння раховано тільки на спільних повних етапах: ${commonAB.length ? commonAB.join(', ') : 'немає'}.` : cNotice}</p>
      <div className="lab-table-wrap"><table className="lab-table"><thead><tr><th>Місце</th><th>Учасник</th><th>Очки</th><th>Етапи з результатом</th><th>Пропущені заявки</th><th>Примітки</th></tr></thead><tbody>
        {seasonRows.map(row => <tr key={row.player}><td>{row.place}{row.seasonTieUnresolved ? ' =' : ''}</td><td>{row.player}</td><td>{Number(row.points.toFixed(2))}</td><td>{row.raceEntries}/{row.availableRaces}</td><td>{row.missingEntries}</td><td>{row.technicalAveraging ? 'технічне усереднення нічиєї' : row.seasonTieUnresolved ? 'нічия не розв’язана' : '—'}</td></tr>)}
      </tbody></table></div>
      {variant === 'C' && <p className="lab-warning">{cNotice} Не є повним чи чесним порівнянням C проти A/B.</p>}
    </section>

    <section className="lab-section">
      <div className="lab-section-title"><span>03</span><h2>ОКРЕМА ГОНКА</h2></div>
      <label className="lab-select-label">Виберіть гонку
        <select value={raceKey} onChange={event => setRaceKey(event.target.value)}>{result.raceStandings.map(item => <option value={item.stageKey} key={item.stageKey}>{item.sortOrder}. {item.stageName}</option>)}</select>
      </label>
      {race && <>
        <div className="lab-race-summary"><strong>{race.stageName} · {variantLabel}</strong><span>{race.abComplete ? 'повний A/B етап' : `неповні дані · рейтинг доступний для ${raceRanked.length} з ${race.forecastCount} заявок`}</span></div>
        {variant === 'C' && <p className="lab-warning">{cNotice}</p>}
        {race.issues?.length > 0 && <p className="lab-warning">Неповнота етапу: {race.issues.join(' · ')}</p>}
        <div className="lab-table-wrap"><table className="lab-table"><thead><tr><th>Місце</th><th>Учасник</th><th>Рейтинг</th><th>Очки чемпіонату</th><th>Пояснення</th></tr></thead><tbody>
          {rankedRows.map(row => <tr key={row.forecastId}><td>{row.shownPlace == null ? '—' : `${row.shownPlace}${row.sharedPlace ? ' =' : ''}`}</td><td>{row.player}</td><td>{row.score ?? 'не ранжовано'}</td><td>{row.championshipPoints == null ? '—' : Number(row.championshipPoints.toFixed(2))}</td><td><details><summary>{row.sharedPlace ? (row.tieResolution === 'shared-place' ? 'рівність після критеріїв; спільне місце' : `нерозв’язано: ${row.tieResolution}; технічне середнє`) : row.shownPlace == null ? 'неповні поля; показати відомі компоненти' : 'пояснити бал'}</summary><div className="lab-score-breakdown"><p>Позиції: {row.positionScore ?? 'невідомо'} · швидке коло: {row.fastestLapPoints == null ? 'невідомо' : `+${row.fastestLapPoints}`} · прорив A: {row.breakthroughAPoints == null ? 'невідомо' : `+${row.breakthroughAPoints}`} · прорив B: {row.breakthroughBPoints == null ? 'невідомо' : `+${row.breakthroughBPoints}`}</p><p>{row.positionScoreComplete ? 'Позиційний компонент повний' : 'Позиційний компонент частковий'}{row.issues?.length ? ` · ${row.issues.join(' · ')}` : ''}</p><table><thead><tr><th>Прогноз</th><th>Пілот</th><th>Факт</th><th>Похибка</th><th>Бали</th></tr></thead><tbody>{(row.positionDetails ?? []).map(detail => <tr key={detail.predictedPosition}><td>P{detail.predictedPosition}</td><td>{detail.driver ?? 'пропуск'}</td><td>{detail.actualPosition == null ? (detail.status === 'not-in-actual-top-10' ? 'поза топ-10' : 'невідомо') : `P${detail.actualPosition}`}</td><td>{detail.absoluteError ?? '—'}</td><td>{detail.points == null ? 'невідомо' : detail.points}</td></tr>)}</tbody></table></div></details></td></tr>)}
        </tbody></table></div>
        {raceRanked.length < raceRows.length && <p className="lab-footnote">Рейтинг/чемпіонські очки показано лише для {raceRanked.length} придатних прогнозів; інші заявки залишено в таблиці як «не ранжовано» з відомою деталізацією, без умовних нулів.</p>}
        {!rankedRows.length && <p className="lab-warning">Для цього етапу немає збережених прогнозів.</p>}
      </>}
    </section>

    <section className="lab-section lab-integrity">
      <div className="lab-section-title"><span>04</span><h2>ДЕТАЛІЗАЦІЯ ТА ЕКСПОРТ</h2></div>
      <p>Звіт і дані охоплюють лише поточні збережені поля прогнозів. Наявність scored_input є metadata-позначкою; при його відсутності використовуються доступні saved fields. Відсутність заявки не є невідомим полем у наявній заявці. Sort order 4–5 не синтезували.</p>
      <div className="lab-export-buttons">
        <button onClick={() => void downloadArtifact('races')}>Завантажити результати гонок CSV</button>
        <button onClick={() => void downloadArtifact('season')}>Сезонний залік CSV</button>
        <button onClick={() => void downloadArtifact('ties')}>Аудит нічиїх CSV</button>
        <button onClick={() => void downloadArtifact('issues')}>Проблеми даних CSV</button>
        <button onClick={() => void downloadArtifact('json')}>Повний snapshot + результат JSON</button>
      </div>
      <code>run: {result.runId} · SHA-256: {result.snapshotSha256}</code>
    </section>
    <footer className="lab-footer">ІЗОЛЬОВАНИЙ PREVIEW · БЕЗ ЗАПИСУ В SUPABASE · БЕЗ PRODUCTION-ПЕРЕРАХУНКУ</footer>
  </main>
}

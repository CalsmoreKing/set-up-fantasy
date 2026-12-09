import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { APPROVED_RULE_2027, verifyApprovedRuleRecord } from '../lib/approvedRule2027.js'
import './Vote2027Archive.css'

const TEAM_STATUS_LABEL = { yes: 'ЗА', abstain: 'УТРИМАЛАСЯ', no: 'ПРОТИ' }

export default function Vote2027Page() {
  const [state, setState] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    import('../lib/vote2027Api.js').then(api => api.fetchVoteState()).then(record => {
      if (live) setState(record)
    }).catch(reason => {
      if (live) setError(reason?.message || 'Не вдалося прочитати фінальний запис.')
    })
    return () => { live = false }
  }, [])

  const verification = state ? verifyApprovedRuleRecord(state) : null
  const result = verification?.result
  const counts = result?.counts || {}

  return <main className="decision-archive">
    <header className="decision-archive__top">
      <Link to="/" className="decision-archive__back">← До штабу</Link>
      <span className="decision-archive__season">СЕЗОН 2027</span>
    </header>

    <section className="decision-archive__hero" aria-labelledby="decision-title">
      <p className="decision-archive__eyebrow">АРХІВ РІШЕНЬ · {APPROVED_RULE_2027.candidate_id}</p>
      <h1 id="decision-title">Регламент <em>ухвалено</em></h1>
      <p className="decision-archive__lead">Основні гонки 2027 · десять місць прогнозу та бонус за швидке коло</p>
    </section>

    {error && <section className="decision-archive__state" role="alert">
      <b>Не вдалося звірити серверний архів</b><p>{error}</p><p>Підсумок не підмінено локальною копією.</p>
    </section>}
    {!error && !state && <section className="decision-archive__state" role="status">Звіряємо фінальний запис голосування…</section>}
    {verification?.ok && <>
      <section className="decision-archive__decision" aria-label="Підтверджений підсумок">
        <span className="decision-archive__stamp">ПІДТВЕРДЖЕНО ЗАПИСОМ SUPABASE · 20 ВИБОРЦІВ · 10 КОМАНД</span>
        <strong>{counts.yes} ЗА <i>·</i> {counts.abstain} УТРИМАЛИСЯ <i>·</i> {counts.no} ПРОТИ</strong>
        <p>Потрібно {result.required_yes} голосів команд ЗА · регламент ухвалено для сезону 2027.</p>
        <code>{result.candidate_hash}</code>
      </section>
      <section className="decision-archive__teams" aria-labelledby="decision-teams-title">
        <div className="decision-archive__section-head"><h2 id="decision-teams-title">Підсумок команд</h2><span>Збережений фінальний запис</span></div>
        <ul>{result.teams.map(team => <li key={team.team_name}>
          <span className="decision-archive__team-mark" aria-hidden="true" />
          <b>{team.team_name}</b><strong className={`decision-archive__vote decision-archive__vote--${team.status}`}>{TEAM_STATUS_LABEL[team.status] || team.status}</strong>
        </li>)}</ul>
      </section>
      <section className="decision-archive__scope">
        <h2>Межі рішення</h2>
        <p>Застосовується до основних гонок сезону 2027. Архівні результати, голоси та frozen roster не змінювалися. Результати сезону 2026 не перераховувалися.</p>
        <p>Це архів рішення, а не форма голосування. Розрахунок наступних етапів має використовувати затверджений регламент 2027; будь-яке production-викочування решти інтерфейсу — окрема дія.</p>
      </section>
      <footer className="decision-archive__footer">Час збережено як у фінальному записі: <time dateTime={result.closed_at}>{result.closed_at}</time></footer>
    </>}
    {verification && !verification.ok && <section className="decision-archive__state" role="alert">
      <b>Фінальний запис не збігається з підтвердженим рішенням</b>
      <p>Архів не показує голосування як ухвалене, доки перевірка ID, SHA-256, підсумків команд, порогу та часу не пройде.</p>
      <pre>{Object.entries(verification.checks).filter(([, ok]) => !ok).map(([name]) => name).join(' · ')}</pre>
    </section>}
  </main>
}

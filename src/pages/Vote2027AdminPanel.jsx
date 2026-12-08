import { useCallback, useContext, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AuthContext } from '../contexts/authContext.js'

export default function Vote2027AdminPanel() {
  const { isAdmin } = useContext(AuthContext) || {}
  const [state, setState] = useState(null)
  const [reminders, setReminders] = useState(null)
  const [error, setError] = useState('')
  const [reminderError, setReminderError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(async () => {
    const api = await import('../lib/vote2027Api.js')
    const next = await api.fetchVoteState()
    setState(next)
    setError('')
    if (isAdmin && (next.is_open || next.is_paused)) {
      try {
        setReminders(await api.fetchVoteReminders())
        setReminderError('')
      } catch (reason) {
        setReminderError(reason?.message || 'Не вдалося отримати список участі.')
      }
    } else {
      setReminders(null)
      setReminderError('')
    }
    return next
  }, [isAdmin])

  useEffect(() => {
    let alive = true
    refresh().catch(reason => { if (alive) setError(reason?.message || 'Голосувальна схема ще не застосована.') })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [refresh])

  useEffect(() => {
    if (!isAdmin || (!state?.is_open && !state?.is_paused)) return undefined
    const timer = window.setInterval(() => { if (!document.hidden) refresh().catch(() => {}) }, 10000)
    return () => window.clearInterval(timer)
  }, [isAdmin, state?.is_open, state?.is_paused, refresh])

  async function togglePause() {
    setBusy(true); setNotice('')
    try {
      const api = await import('../lib/vote2027Api.js')
      await (state?.is_paused ? api.resumeVote2027() : api.pauseVote2027())
      setNotice(state?.is_paused ? 'Подання голосів відновлено.' : 'Подання голосів призупинено. Усі збережені голоси залишилися на місці.')
      await refresh()
    } catch (reason) {
      setNotice(reason?.message || 'Не вдалося змінити стан голосування.')
      await refresh().catch(() => {})
    } finally { setBusy(false) }
  }

  async function copyReminders() {
    const text = (reminders?.reminders || []).map(person => `${person.player_name} — ${person.team_name}`).join('\n')
    try {
      await navigator.clipboard.writeText(text)
      setNotice(text ? 'Список неголосувавших скопійовано. Повідомлення не надсилалося.' : 'Неголосувавших немає; список порожній.')
    } catch {
      setNotice('Не вдалося скопіювати список. Перевір дозвіл браузера на буфер обміну.')
    }
  }

  const result = state?.final_result
  return <section className="v27-admin-panel">
    <h2>Голосування за регламент основних гонок 2027</h2>
    {!isAdmin && <p className="v27-warning">Адміністративна панель доступна лише адміністратору.</p>}
    {loading ? <p>Завантажуємо серверний стан…</p> : error ? <p className="v27-warning">Бекенд голосування не готовий / міграцію ще не застосовано: {error}</p> : state?.is_closed ? <>
      <p className={result?.accepted ? 'v27-admin-approved' : 'v27-warning'}>{result?.accepted ? 'Регламент ухвалено — готовий до реалізації/активації для 2027.' : 'Регламент не ухвалено — чинні правила не змінено.'}</p>
      <p>ЗА {result?.counts?.yes ?? 0} · УТРИМАЛИСЯ {result?.counts?.abstain ?? 0} · ПРОТИ {result?.counts?.no ?? 0} · поріг {result?.required_yes}</p>
      <p>SHA-256 кандидата: <code>{result?.candidate_hash}</code></p>
      <p>Після завершення відкрито лише підсумковий голос кожної команди; персональні відповіді не показуються.</p>
    </> : state?.is_open || state?.is_paused ? <>
      <p className={state.is_paused ? 'v27-warning' : ''}>{state.is_paused ? 'Подання призупинено; збережені голоси залишаються.' : 'Голосування відкрите.'} Подано {state.submitted_count ?? reminders?.submitted_count ?? '—'} / {state.elector_count ?? reminders?.elector_count ?? '—'} голосів. Розподіл ЗА/ПРОТИ адміністратору не показується.</p>
      {isAdmin && <>
        <button className="v27-admin-pause" disabled={busy} onClick={() => void togglePause()}>{busy ? 'ОНОВЛЮЄМО…' : state.is_paused ? 'Відновити подання голосів' : 'Аварійно призупинити подання'}</button>
        {reminderError && <p className="v27-warning">Список нагадувань недоступний: {reminderError}</p>}
        {reminders && <>
          <h3>Участь виборців — лише подано / не подано</h3>
          <ul className="v27-admin-participants">{(reminders.participants || []).map(person => <li key={`${person.team_name}:${person.player_name}`}>
            <span>{person.player_name} <small>{person.team_name}</small></span><b>{person.has_voted ? 'Проголосував' : 'Не проголосував'}</b>
          </li>)}</ul>
          <h3>Потрібні нагадування: {reminders.reminders?.length || 0}</h3>
          {(reminders.reminders || []).length > 0 && <ul className="v27-admin-reminders">{reminders.reminders.map(person => <li key={`${person.team_name}:${person.player_name}`}>{person.player_name} — {person.team_name}</li>)}</ul>}
          <button className="v27-secondary" onClick={() => void copyReminders()}>Скопіювати список нагадувань</button>
          <p className="v27-change-note">Список лише копіюється в буфер обміну. Жодні автоматичні повідомлення не надсилаються.</p>
        </>}
      </>}
    </> : <>
      <p>Голосування не відкрите. Поточний players roster: {state?.roster_team_count ?? '—'} команд / {state?.roster_elector_count ?? '—'} профілів.</p>
      {state?.roster_preview?.map(team => <p key={team.team_name}><b>{team.team_name}</b> · {team.player_count}/2 · {team.players?.join(' + ')}</p>)}
      {state?.roster_issues?.map(issue => <p className="v27-warning" key={issue}>{issue}</p>)}
      {state?.season_roster_ambiguous && <p className="v27-warning">У БД немає сезону для поля players.team. До старту адміністратор має підтвердити правильність складу саме для голосування 2027.</p>}
    </>}
    {notice && <p className="v27-notice" role="status">{notice}</p>}
    <Link className="v27-admin-open-link" to="/vote-2027">Відкрити сторінку кандидата та голосування →</Link>
  </section>
}

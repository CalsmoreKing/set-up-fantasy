import { useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { teamStatus, tallyTeamVotes } from '../lib/rules2027.js'
import { AuthContext } from '../contexts/authContext.js'
import './Vote2027.css'

const LAUNCH_ENABLED = import.meta.env.VITE_ENABLE_2027_VOTING === 'true' && import.meta.env.VITE_DEPLOYMENT_ENV !== 'preview'
const TEST_TEAMS = [
  { team: 'Тестова команда А', players: ['Тест-гравець 1', 'Тест-гравець 2'] },
  { team: 'Тестова команда Б', players: ['Тест-гравець 3', 'Тест-гравець 4'] },
]
const TEAM_STATUS_LABEL = { yes: 'ЗА', no: 'ПРОТИ', abstain: 'УТРИМАЛАСЯ', waiting: 'Очікуємо голоси' }
const TEAM_ACCENTS = {
  'Альпін':'#1688d4','Альфа Ромео':'#a3212c','Астон Мартін':'#176b55','Ауді':'#a6a6a6',
  'Макларен':'#ff8700','Мерседес':'#00a19c','Порше':'#b3b3b3','Ред Булл':'#263b73',
  'Ред Булл Рейсінг':'#b31e2d','Феррарі':'#e10600',
}
const RACE_POSITION_POINTS = [25,20,16,13,11,10,9,8,7,6,5,4,3,2,1]

function championshipPointLabel(points) {
  const lastTwoDigits = points % 100
  const lastDigit = points % 10
  if (lastTwoDigits >= 11 && lastTwoDigits <= 14) return 'очок'
  if (lastDigit === 1) return 'очко'
  if (lastDigit >= 2 && lastDigit <= 4) return 'очки'
  return 'очок'
}

function localTestState(choices) {
  const teamRows = TEST_TEAMS.map((team, index) => ({ ...team, votes: choices[index] }))
  return { teamRows, tally: tallyTeamVotes(teamRows), submitted: choices.flat().filter(Boolean).length, total: 4 }
}

function ChoiceLabel({ choice, empty = 'Ще не голосував' }) {
  if (choice === 'yes') return <b className="v27-choice yes">ЗА</b>
  if (choice === 'no') return <b className="v27-choice no">ПРОТИ</b>
  return <span className="v27-muted">{empty}</span>
}

function ParticipationProgress({ state, compact = false }) {
  return <section className={`v27-participation${compact ? ' compact' : ''}`} aria-label="Участь команд">
    {!compact && <div className="v27-progress-total"><span>Усього подано</span><b>{state.submitted_count ?? 0} із {state.elector_count ?? 0}</b></div>}
    <div className="v27-team-grid">
      {(state.team_progress || []).map(team => {
        const count = Number(team.submitted_count || 0)
        const total = Number(team.elector_count || 0)
        const status = count >= total ? 'complete' : count > 0 ? 'partial' : 'empty'
        const voteWord = count === 1 ? 'голос' : count > 1 && count < 5 ? 'голоси' : 'голосів'
        return <article className={`v27-team-banner ${status}`} key={team.team_name} style={{'--team-accent':TEAM_ACCENTS[team.team_name] || '#e10600'}}>
          <span className="v27-team-banner-mark" aria-hidden="true" />
          <b>{team.team_name}</b>
          <span className="v27-team-vote-count">{count} {voteWord}<small>{count}/{total}</small></span>
        </article>
      })}
    </div>
  </section>
}

export default function Vote2027Page({ standalone = false }) {
  const auth = useContext(AuthContext) || {}
  const { user, isAdmin } = auth
  const [state, setState] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [modal, setModal] = useState(null)
  const [progressModal, setProgressModal] = useState(false)
  const [selectedChoice, setSelectedChoice] = useState(null)
  const [confirmRoster, setConfirmRoster] = useState(false)
  const [testChoices, setTestChoices] = useState([['yes', null], [null, null]])
  const [testClosed, setTestClosed] = useState(false)
  const [testDialog, setTestDialog] = useState(null)

  const refresh = useCallback(async () => {
    if (standalone) return
    try {
      const api = await import('../lib/vote2027Api.js')
      const next = await api.fetchVoteState()
      setState(next)
      setLoadError('')
      return next
    } catch (error) {
      setLoadError(error?.message || 'Не вдалося перевірити стан голосування.')
      return null
    }
  }, [standalone])

  useEffect(() => { if (!standalone) void refresh() }, [standalone, refresh])
  useEffect(() => {
    if (standalone || !state || state.is_closed) return undefined
    const timer = window.setInterval(() => { if (!document.hidden) void refresh() }, 5000)
    return () => window.clearInterval(timer)
  }, [standalone, state, refresh])

  const testState = useMemo(() => localTestState(testChoices), [testChoices])
  const currentState = standalone ? null : state

  async function submitChoice(choice, confirmation = null) {
    setBusy(true); setNotice('')
    try {
      const api = await import('../lib/vote2027Api.js')
      const response = await api.castVote(choice, {
        confirmed: Boolean(confirmation),
        confirmedTeammateChoice: confirmation?.teammateChoice ?? null,
      })
      if (response?.needs_confirmation) {
        setState(response.state || state)
        setModal({ choice, teammateChoice: response.teammate_choice ?? null, teammateName: response.teammate_name || state?.teammate_name || 'тімейт' })
        setNotice('Голос тімейта змінився. Перевір оновлене підтвердження перед збереженням.')
      } else {
        setModal(null)
        setSelectedChoice(null)
        setNotice(response?.closed_now ? 'Усі виборці проголосували. Підсумок зафіксовано.' : 'Голос зафіксовано.')
        const updatedState = await refresh() || response?.state
        if (updatedState) setState(updatedState)
        if (!response?.closed_now && updatedState) setProgressModal(true)
      }
    } catch (error) {
      setNotice(error?.message || 'Голос не збережено. Перевір з’єднання й спробуй ще раз.')
      await refresh()
    } finally { setBusy(false) }
  }

  async function startVote() {
    if (!confirmRoster || !window.confirm('Відкрити єдине голосування за кандидата 2027? Буде зафіксовано поточний склад команд і виборців. Перевір, що team у players справді відповідає голосуванню 2027.')) return
    setBusy(true); setNotice('')
    try {
      const api = await import('../lib/vote2027Api.js')
      await api.openVote2027()
      setNotice('Голосування відкрите. Склад команд зафіксовано сервером.')
      setConfirmRoster(false)
      await refresh()
    } catch (error) {
      setNotice(error?.message || 'Не вдалося відкрити голосування.')
    } finally { setBusy(false) }
  }

  function applyTestVote(teamIndex, playerIndex, choice) {
    if (testClosed) return
    const next = testChoices.map((pair, index) => index === teamIndex ? pair.map((value, i) => i === playerIndex ? choice : value) : pair)
    setTestChoices(next)
    if (next.flat().filter(Boolean).length === 4) setTestClosed(true)
  }

  function clickTestVote(teamIndex, playerIndex, choice) {
    if (testClosed) return
    const teammateChoice = testChoices[teamIndex][1 - playerIndex]
    if (teammateChoice && teammateChoice !== choice) {
      setTestDialog({ teamIndex, playerIndex, choice, teammateChoice })
      return
    }
    applyTestVote(teamIndex, playerIndex, choice)
  }

  function confirmTestVote() {
    if (!testDialog) return
    const { teamIndex, playerIndex, choice } = testDialog
    applyTestVote(teamIndex, playerIndex, choice)
    setTestDialog(null)
  }


  return <main className="v27-page">
    <header className="v27-head">
      <Link className="v27-back" to="/">← До головної</Link>
      <h1>Пропозиція зміни регламенту</h1>
    </header>

    <section className="v27-card v27-summary">
      <div className="v27-section-heading"><h2>Бали прогнозу</h2></div>
      <p className="v27-summary-lead">Прогноз містить десять різних пілотів на місця P1–P10 і одного пілота на швидке коло.</p>
      <div className="v27-table-wrap">
        <table className="v27-scoring-table">
          <thead><tr><th>Точність прогнозу</th><th>Рейтингові бали</th></tr></thead>
          <tbody>
            <tr><td>Точно вгадане місце</td><td>+6 балів</td></tr>
            <tr><td>Похибка ±1 позиція</td><td>+3 бали</td></tr>
            <tr><td>Похибка ±2 позиції</td><td>+2 бали</td></tr>
            <tr><td>Похибка ±3 позиції</td><td>+1 бал</td></tr>
            <tr><td>Похибка ±4 позиції і більше</td><td>0 балів</td></tr>
            <tr><td>Пілот поза фактичним топ-10</td><td>0 балів за позицію</td></tr>
            <tr><td>Правильне швидке коло</td><td>+2 бали</td></tr>
          </tbody>
        </table>
      </div>
      <p className="v27-scoring-flow">Сума балів прогнозу формує рейтинговий бал. Рейтинговий бал визначає місце в гонці. За зайняте місце нараховуються очки чемпіонату. Максимум за гонку — 62 бали. Без прориву, провалу та додаткових піків.</p>

      <div className="v27-section-heading v27-points-heading"><h2>Очки чемпіонату</h2><span>Зона нарахування: P1–P15</span></div>
      <div className="v27-points-grid" aria-label="Очки чемпіонату за місце">
        {RACE_POSITION_POINTS.map((points, index) => <div className="v27-points-cell" key={index}>
          <span>P{index + 1}</span><b>{points}<small>{championshipPointLabel(points)}</small></b>
        </div>)}
      </div>
      <p className="v27-shared-place">За спільного місця очки за зайняті позиції усереднюються. Наприклад, двоє на P2 отримують по 18 очок; наступний — P4.</p>

      <div className="v27-section-heading v27-tiebreak-heading"><h2>Як визначається місце за однакових рейтингових балів</h2></div>
      <p className="v27-tiebreak-intro">Якщо рейтингові бали однакові, точність прогнозу порівнюється послідовно:</p>
      <ol className="v27-tiebreak-list">
        <li>Більше точно вгаданих місць.</li>
        <li>Більше пілотів із похибкою ±1 позиція.</li>
        <li>Більше пілотів із похибкою ±2 позиції.</li>
        <li>Більше пілотів із похибкою ±3 позиції.</li>
        <li>Більше правильно вгаданих пілотів із фактичного топ-10.</li>
      </ol>
      <p className="v27-shared-place">Якщо після цього результат однаковий, гравці ділять місце.</p>

      <div className="v27-section-heading v27-tiebreak-heading"><h2>Нічия в сезоні</h2></div>
      <p className="v27-tiebreak-intro">За однакових очок сезону порівнюються: кількість перемог (P1), потім кількість P2, P3 і далі. Якщо рівність повна — гравці ділять місце.</p>
    </section>

    {standalone ? <section className="v27-card v27-test-box">
      <span className="v27-test-pill">ІЗОЛЬОВАНИЙ ТЕСТ · НЕ СПРАВЖНІ ГРАВЦІ · НЕ ЗБЕРІГАЄТЬСЯ</span>
      <h2>Тест взаємодії голосування</h2>
      <p>Локальна симуляція використовує окремі синтетичні тестові записи. Вона не звертається до Supabase і не створює голосування чи голоси.</p>
      <div className="v27-progress"><span>Проголосували {testState.submitted} / {testState.total} тестових виборців</span><span>{testState.tally.counts.yes} ЗА команд</span></div>
      {testClosed && <p className="v27-warning">ТЕСТ ФІНАЛІЗОВАНО · {testState.tally.accepted ? 'тестова більшість ухвалила' : 'тестова більшість не ухвалила'} · поріг {testState.tally.requiredYes} команд ЗА. Подальші тестові зміни заблоковано.</p>}
      {TEST_TEAMS.map((team, ti) => <article key={team.team} className="v27-test-team"><h3>{team.team} <small>{TEAM_STATUS_LABEL[teamStatus(testChoices[ti])] || 'Очікуємо голоси'}</small></h3><div className="v27-test-players">{team.players.map((name, pi) => <div key={name}><b>{name}</b><span><ChoiceLabel choice={testChoices[ti][pi]} /></span><button disabled={busy || testClosed} onClick={() => clickTestVote(ti, pi, 'yes')}>ЗА</button><button disabled={busy || testClosed} onClick={() => clickTestVote(ti, pi, 'no')}>ПРОТИ</button></div>)}</div></article>)}
      <button className="v27-secondary" onClick={() => { setTestChoices([['yes', null], [null, null]]); setTestClosed(false); setTestDialog(null) }}>Скинути тестові дані</button>
      {testDialog && <div className="v27-dialog-backdrop"><section role="dialog" aria-modal="true" className="v27-dialog"><h3>Підтвердження тестового голосу</h3><p>Голос протилежний голосу тімейта. Команда отримає статус «Утрималася».</p><button onClick={() => setTestDialog(null)}>Назад</button><button onClick={confirmTestVote}>Підтвердити мій голос</button></section></div>}
    </section> : <>
      {loadError && <section className="v27-card v27-error" role="status"><strong>Сервер голосування не готовий</strong><p>{loadError}</p><p>Голосування не відкрито. Жоден голос не збережений.</p><button className="v27-secondary" onClick={() => void refresh()}>Спробувати знову</button></section>}
      {!loadError && !currentState && <section className="v27-card v27-loading">Завантажуємо стан голосування…</section>}
      {currentState && <>
        {currentState.phase === 'not-open' && <section className="v27-card">
          <h2>Голосування ще не відкрите</h2>
          {isAdmin && <div className="v27-admin-readiness"><h3>Перевірка складу з бази</h3>
            {currentState.roster_preview?.map(team => <p key={team.team_name}><b>{team.team_name}</b> · {team.player_count}/2 · {team.players?.join(' + ') || '—'}</p>)}
            {currentState.roster_issues?.map(issue => <p className="v27-warning" key={issue}>Проблема: {issue}</p>)}
            <p className="v27-warning">Сезон команди не зберігається окремим полем у таблиці players. Відкривати можна лише після явного підтвердження адміністратором, що цей поточний склад є списком виборців саме голосування 2027.</p>
            <label className="v27-attest"><input type="checkbox" checked={confirmRoster} onChange={event => setConfirmRoster(event.target.checked)} />Підтверджую, що показаний склад команд є списком виборців голосування 2027.</label>
            <button className="v27-danger" disabled={!LAUNCH_ENABLED || !confirmRoster || busy || currentState.roster_issues?.length} onClick={() => void startVote()}>{LAUNCH_ENABLED ? 'Відкрити голосування' : 'Запуск поки заблоковано'}</button>
            {!LAUNCH_ENABLED && <small>Справжній ballot заблоковано в preview. Production запуск вмикається лише після успішних перевірок і підтвердження фактичного складу виборців.</small>}
          </div>}
        </section>}
        {(currentState.is_open || currentState.is_paused) && <section className="v27-card">
          <div className="v27-live-banner">{currentState.is_paused ? 'ПОДАННЯ ГОЛОСІВ ПРИЗУПИНЕНО · ЗБЕРЕЖЕНІ ГОЛОСИ НЕ ВИДАЛЕНО' : 'ГОЛОСУВАННЯ ВІДКРИТЕ · ЗМІНИ ДОЗВОЛЕНІ ДО ФІНАЛІЗАЦІЇ'}</div>
          <p className="v27-change-note">Голосування автоматично завершується, коли проголосують усі 20 гравців.</p>
          {user && currentState.is_elector ? <>
            <h2>{currentState.team_name}</h2>
            <div className="v27-two-col"><p><small>Ваш голос</small><ChoiceLabel choice={currentState.my_choice} empty="Ви ще не голосували" /></p><p><small>{currentState.teammate_name || 'Тімейт'}</small><ChoiceLabel choice={currentState.teammate_choice} /></p></div>
            <p className="v27-team-status">Статус команди: <b>{currentState.team_status_label}</b></p>
            <ParticipationProgress state={currentState} />
            <p className="v27-privacy-copy">Вашу відповідь бачить тімейт. Інші команди до завершення бачать лише кількість поданих голосів. Адміністратор бачить, хто ще не проголосував, для нагадувань. Після завершення відкриється підсумковий голос кожної команди, без персональних відповідей.</p>
            <p className="v27-change-note">Голос можна змінити до завершення голосування. Після закриття зміни неможливі.</p>
            {currentState.is_paused && <p className="v27-warning">Подання і зміна голосів тимчасово заблоковані адміністратором. Поточні голоси збережені.</p>}
            <div className="v27-vote-actions" role="group" aria-label="Оберіть голос">
              <button type="button" className={`v27-choice-button${selectedChoice === 'yes' ? ' selected' : ''}`} aria-pressed={selectedChoice === 'yes'} disabled={busy || currentState.is_paused || !LAUNCH_ENABLED} onClick={() => setSelectedChoice('yes')}>ЗА</button>
              <button type="button" className={`v27-choice-button${selectedChoice === 'no' ? ' selected' : ''}`} aria-pressed={selectedChoice === 'no'} disabled={busy || currentState.is_paused || !LAUNCH_ENABLED} onClick={() => setSelectedChoice('no')}>ПРОТИ</button>
            </div>
            <button type="button" className="v27-confirm-vote" disabled={!selectedChoice || busy || currentState.is_paused || !LAUNCH_ENABLED} onClick={() => void submitChoice(selectedChoice)}>{busy ? 'ЗБЕРЕЖЕННЯ…' : 'Підтвердити голос'}</button>
          </> : <><h2>{currentState.is_elector === false ? 'Цей акаунт не входить до зафіксованого списку виборців' : 'Увійди, щоб побачити свій голос'}</h2><p>До фіналу показуємо лише участь: скільки голосів подано кожною командою. Відповіді інших команд приховані.</p>{user && <><ParticipationProgress state={currentState} /><p className="v27-privacy-copy">Вашу відповідь бачить тімейт. Інші команди до завершення бачать лише кількість поданих голосів. Адміністратор бачить, хто ще не проголосував, для нагадувань. Після завершення відкриється підсумковий голос кожної команди, без персональних відповідей.</p></>}</>}
          {!LAUNCH_ENABLED && <p className="v27-warning">Голосування прочитано, але подання/зміна голосів заблоковані в preview. Production запуск — лише після успішних перевірок і підтвердження roster.</p>}
        </section>}
        {currentState.is_closed && <FinalResult state={currentState} />}
        {currentState.phase === 'not-open' && currentState.public_result && <FinalResult state={currentState.public_result} />}
      </>}
      {notice && <p className="v27-notice" role="status">{notice}</p>}
      {progressModal && currentState && <div className="v27-dialog-backdrop"><section role="dialog" aria-modal="true" aria-labelledby="v27-progress-title" className="v27-dialog v27-progress-dialog">
        <h2 id="v27-progress-title">Участь команд</h2>
        <ParticipationProgress state={currentState} compact />
        <button className="v27-modal-close" onClick={() => setProgressModal(false)}>Готово</button>
      </section></div>}
      {modal && <div className="v27-dialog-backdrop"><section role="dialog" aria-modal="true" aria-labelledby="v27-confirm-title" className="v27-dialog"><h2 id="v27-confirm-title">Підтвердження протилежного голосу</h2><p>Вибір відрізняється від голосу тімейта. За різних відповідей команда отримує статус «УТРИМАЛАСЯ».</p><p>{modal.teammateName}: <ChoiceLabel choice={modal.teammateChoice} /></p><div><button className="v27-secondary" disabled={busy} onClick={() => setModal(null)}>Назад</button><button disabled={busy} onClick={() => void submitChoice(modal.choice, { teammateChoice: modal.teammateChoice })}>{busy ? 'ЗБЕРЕЖЕННЯ…' : 'Підтвердити голос'}</button></div></section></div>}
    </>}
    <section className="v27-vote-model">
      <h2>Підрахунок командних голосів</h2>
      <div className="v27-table-wrap">
        <table className="v27-scoring-table v27-team-rule-table">
          <thead><tr><th>Подані голоси команди</th><th>Командний результат</th></tr></thead>
          <tbody>
            <tr><td>Два голоси ЗА</td><td>ЗА</td></tr>
            <tr><td>Два голоси ПРОТИ</td><td>ПРОТИ</td></tr>
            <tr><td>Різні відповіді</td><td>УТРИМАЛАСЯ</td></tr>
            <tr><td>Подано менше двох голосів</td><td>Очікується</td></tr>
          </tbody>
        </table>
      </div>
      <p className="v27-vote-threshold">Для ухвалення потрібні 6 із 10 команд ЗА.</p>
    </section>
    <footer className="v27-footer">Кандидат не змінює правила чи результати 2026. Результат голосування сам по собі не активує регламент у production.</footer>
  </main>
}

function FinalResult({ state }) {
  const result = state.final_result || state
  const counts = result.counts || {}
  const statusLabel = { yes: 'ЗА', abstain: 'УТРИМАЛАСЯ', no: 'ПРОТИ' }
  return <section className="v27-card v27-final">
    <div className="v27-live-banner">ГОЛОСУВАННЯ ЗАВЕРШЕНО</div>
    <h2>{result.accepted ? 'Зміни ухвалено' : 'Зміни не ухвалено'}</h2>
    <p>ЗА {counts.yes || 0} / УТРИМАЛИСЯ {counts.abstain || 0} / ПРОТИ {counts.no || 0} · потрібно команд ЗА: {result.required_yes}</p>
    <p>Версія кандидата: {result.candidate_hash || state.candidate_hash || '—'}</p>
    <ol>{(result.teams || []).map(team => <li key={team.team_name}><b>{statusLabel[team.status] || team.status}</b> — {team.team_name}</li>)}</ol>
    <button className="v27-secondary" onClick={() => navigator.clipboard?.writeText(JSON.stringify({candidate_id:result.candidate_id,candidate_hash:result.candidate_hash,accepted:result.accepted,counts,required_yes:result.required_yes,teams:result.teams,closed_at:result.closed_at},null,2))}>Скопіювати підсумок для технічного чату</button>
    {result.accepted ? <p><strong>Регламент ухвалено як кандидат для 2027.</strong> Це саме по собі не перераховує сезон 2026 і не активує калькулятор. Production-застосування виконується лише в межах уже погоджених умов: перевірки пройдені, склад виборців підтверджений.</p> : <p>Чинні правила залишаються без змін. Кандидат не активовано; повторне голосування не запускається автоматично.</p>}
  </section>
}

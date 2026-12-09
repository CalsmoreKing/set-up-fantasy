import React, { useEffect } from 'react'

const TOUR_STEPS = [
  {
    label: 'Ласкаво просимо',
    title: 'Почнімо з головного.',
    body: 'Тут зібрані найближчий етап, його дедлайн і поточний стан твоєї демокартки. Це безпечне знайомство з інтерфейсом — бали та профілі не змінюються.',
  },
  {
    label: 'Гонка · прогноз',
    title: 'Збери десятку пілотів.',
    body: 'У прогнозі розставляй пілотів, обирай швидке коло й перевіряй підсумок перед збереженням. Повернутися сюди можна кнопкою «Зібрати прогноз».',
  },
  {
    label: 'Паддок',
    title: 'Знайомся з командами.',
    body: 'У паддоку — картки команд, склад і запрошення. Позначки «демо» важливі: приватність і членство тут поки не серверні.',
  },
  {
    label: 'Чемпіонат',
    title: 'Стеж за сезоном.',
    body: 'Тут видно сезонну таблицю й окремі підсумки. У цьому прототипі всі очки демонстраційні — ми не переносимо їх і нічого не перераховуємо.',
  },
  {
    label: 'Мій гараж',
    title: 'Зроби шолом своїм.',
    body: 'Налаштуй кольори окремих деталей, графіку, емблему, назву команди, ім’я та номер. Це локальний ескіз: його ще не опубліковано й не синхронізовано в базу.',
  },
]

export const TOUR_ROUTE = [
  { section: 'race', stage: 'race' },
  { section: 'race', stage: 'forecast' },
  { section: 'paddock', stage: 'team' },
  { section: 'championship', stage: 'championship' },
  { section: 'garage', stage: 'garage' },
]

export default function SiteTour({ step, onNext, onSkip }) {
  const item = TOUR_STEPS[step]
  useEffect(() => {
    function onKeyDown(event) { if (event.key === 'Escape') onSkip() }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onSkip])
  if (!item) return null
  const last = step === TOUR_STEPS.length - 1
  return <div className="site-tour-backdrop">
    <section className="site-tour-card" role="dialog" aria-modal="true" aria-labelledby="site-tour-title" aria-describedby="site-tour-description">
      <div className="site-tour-top"><span>ПУТІВНИК · {String(step + 1).padStart(2, '0')} / {TOUR_STEPS.length}</span><button type="button" className="site-tour-close" onClick={onSkip} aria-label="Закрити путівник">×</button></div>
      <div className="site-tour-progress" aria-hidden="true">{TOUR_STEPS.map((entry, index) => <i key={entry.label} className={index <= step ? 'is-current' : ''} />)}</div>
      <p className="site-tour-label">{item.label}</p>
      <h2 id="site-tour-title">{item.title}</h2>
      <p id="site-tour-description">{item.body}</p>
      <div className="site-tour-actions"><button type="button" className="site-tour-skip" onClick={onSkip}>Пропустити</button><button type="button" className="button primary" onClick={onNext}>{last ? 'Завершити огляд' : 'Далі'} <span aria-hidden="true">{last ? '✓' : '→'}</span></button></div>
    </section>
  </div>
}

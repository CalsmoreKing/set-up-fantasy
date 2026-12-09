import React, { useEffect } from 'react'

const TOUR_STEPS = [
  { title: 'Прогноз', body: 'Складіть порядок пілотів і збережіть прогноз у розділі «Прогноз».' },
  { title: 'Таблиця', body: 'Перегляньте поточні синтетичні підсумки сезону в таблиці.' },
  { title: 'Команда', body: 'Відкрийте розділ «Команда». Усі склади тут демонстраційні.' },
  { title: 'Профіль і шолом', body: 'У профілі змінюйте ім’я, номер і банер. Кнопка «Дизайн шолома» відкриває конструктор.' },
]

export const TOUR_ROUTE = [
  { section: 'race', stage: 'forecast' },
  { section: 'championship', stage: 'championship' },
  { section: 'paddock', stage: 'team' },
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
  return <div className="site-tour-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onSkip() }}>
    <section className="site-tour-card" role="dialog" aria-modal="true" aria-labelledby="site-tour-title" aria-describedby="site-tour-description">
      <div className="site-tour-top"><span>{step + 1} / {TOUR_STEPS.length}</span><button type="button" className="site-tour-close" onClick={onSkip} aria-label="Закрити ознайомлення">×</button></div>
      <h2 id="site-tour-title">{item.title}</h2>
      <p id="site-tour-description">{item.body}</p>
      <div className="site-tour-actions"><button type="button" className="site-tour-skip" onClick={onSkip}>Пропустити</button><button type="button" className="button primary" onClick={onNext}>{last ? 'Завершити' : 'Далі'}</button></div>
    </section>
  </div>
}

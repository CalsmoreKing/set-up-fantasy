import { useNavigate } from 'react-router-dom'

export default function Season2027Page() {
  const navigate = useNavigate()
  return (
    <main className="season-2027-page">
      <button className="season-2027-back" onClick={() => navigate('/')}>← ЗАЛ СЛАВИ 2026</button>
      <div className="season-2027-mark">SF<span> / 27</span></div>
      <div className="season-2027-rule" />
      <p className="season-2027-kicker">НОВИЙ СЕЗОН · НОВИЙ СТАРТ</p>
      <h1>ЛІГА<br /><span>2027</span></h1>
      <p className="season-2027-copy">Стартова зона вже готова.<br />Тут почнемо створювати наступний сезон.</p>
      <div className="season-2027-status"><i /> ПРОЄКТУЄМО НОВУ ЕРУ</div>
    </main>
  )
}

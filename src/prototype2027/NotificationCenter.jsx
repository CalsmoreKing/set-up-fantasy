import React, { useEffect, useMemo, useState } from 'react'
import './dashboard.css'

import { DEMO_NOTIFICATIONS } from './notificationData.js'
export { DEMO_NOTIFICATIONS } from './notificationData.js'

const CATEGORIES = [
  { id: 'all', label: 'Усі' },
  { id: 'forecast', label: 'Прогнози' },
  { id: 'transfer', label: 'Переходи' },
  { id: 'team', label: 'Команда' },
  { id: 'profile', label: 'Профіль' },
  { id: 'admin', label: 'Службові' },
]

export default function NotificationCenter({ readIds = [], onRead, onReadAll, onClose, onNavigate }) {
  const [category, setCategory] = useState('all')
  const [selectedId, setSelectedId] = useState(DEMO_NOTIFICATIONS[0].id)
  useEffect(() => {
    const closeOnEscape = event => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [onClose])
  const readSet = useMemo(() => new Set(readIds), [readIds])
  const visible = DEMO_NOTIFICATIONS.filter(item => category === 'all' || item.category === category)
  const selected = visible.find(item => item.id === selectedId) || visible[0]
  const unreadCount = DEMO_NOTIFICATIONS.filter(item => !readSet.has(item.id)).length

  function select(item) {
    setSelectedId(item.id)
    if (!readSet.has(item.id)) onRead(item.id)
  }

  return <div className="notice-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="notice-center" role="dialog" aria-modal="true" aria-labelledby="notice-heading">
      <header className="notice-header"><div><span className="command-kicker">ШТАБ · ДЕМОЦЕНТР</span><h2 id="notice-heading">Сповіщення <small>{unreadCount} нових</small></h2></div><button className="notice-close" type="button" aria-label="Закрити сповіщення" onClick={onClose}>×</button></header>
      <div className="notice-safety" role="note"><b>Локальні приклади.</b> Це вигадані повідомлення. Реальних заявок, особистих даних і змін на сервері немає.</div>
      <nav className="notice-filters" aria-label="Категорії сповіщень">{CATEGORIES.map(item => <button key={item.id} className={category === item.id ? 'active' : ''} onClick={() => setCategory(item.id)}>{item.label}</button>)}</nav>
      <div className="notice-layout">
        <div className="notice-list" role="list" aria-label="Список сповіщень">
          {visible.map(item => <button role="listitem" key={item.id} className={`notice-row${item.id === selected?.id ? ' selected' : ''}${readSet.has(item.id) ? ' read' : ''}`} onClick={() => select(item)}>
            <span className="notice-unread-dot" aria-hidden="true" />
            <span className="notice-row-copy"><span>{item.label}<i>{item.time}</i></span><b>{item.title}</b><small>{item.preview}</small></span>
          </button>)}
          {!visible.length && <p className="notice-empty">У цій категорії поки немає повідомлень.</p>}
        </div>
        {selected && <article className="notice-detail" aria-live="polite">
          <span className="notice-detail-category">{selected.label.toUpperCase()} · {selected.time}</span>
          <h3>{selected.title}</h3>
          <p>{selected.detail}</p>
          <button className="button primary" onClick={() => { onClose(); onNavigate(selected.section, selected.stage) }}>{selected.action} <span>↗</span></button>
          {!readSet.has(selected.id) && <button className="notice-mark-read" onClick={() => onRead(selected.id)}>Позначити прочитаним</button>}
        </article>}
      </div>
      <footer className="notice-footer"><span>{DEMO_NOTIFICATIONS.length} синтетичних карток · дублі не створюються в локальному списку</span><button onClick={onReadAll} disabled={!unreadCount}>Позначити всі прочитаними</button></footer>
    </section>
  </div>
}

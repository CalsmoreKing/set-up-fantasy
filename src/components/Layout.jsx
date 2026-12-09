import { Outlet, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { useState } from 'react'
import BulkPanel from './BulkPanel'
import { IS_PREVIEW_DEPLOYMENT } from '../lib/supabase'

export default function Layout() {
  const { player, signOut, isAdmin } = useAuth()
  const nav = useNavigate()
  const loc = useLocation()
  const [bulkOpen, setBulkOpen] = useState(false)

  const isMain   = loc.pathname === '/archive'
  const isTable  = loc.pathname === '/archive/table'
  const isRules  = loc.pathname === '/archive/rules'
  const isProfile = loc.pathname === '/archive/profile'
  const isAdminP = loc.pathname === '/archive/admin'

  return (
    <>
      <div className="f1-stripe" />
      <header className="site-header">
        <div style={{flexShrink:0}}>
          <div className="header-logo">SET-UP FANTASY</div>
          <div className="header-sub">Formula Set-Up | Формула-1 українською 🇺🇦</div>
        </div>
        <div className="header-sep" />
        <div style={{display:'flex',flexDirection:'column',gap:3,flexShrink:0}}>
          <span style={{fontFamily:'Orbitron,sans-serif',fontSize:11,fontWeight:700,letterSpacing:1}}>
            {player?.name || '—'}
          </span>
          {isAdmin && <span className="badge badge-admin" style={{fontSize:8}}>ADMIN</span>}
        </div>

        <nav className="header-nav">
          <button className={`nav-btn${isMain?' active':''}`}  onClick={()=>nav('/archive')}>ПРОГНОЗИ</button>
          <button className={`nav-btn${isTable?' active':''}`} onClick={()=>nav('/archive/table')}>ТАБЛИЦЯ</button>
          <button className={`nav-btn${isRules?' active':''}`}   onClick={()=>nav('/archive/rules')}>ПРАВИЛА</button>
          <button className={`nav-btn${isProfile?' active':''}`} onClick={()=>nav('/archive/profile')}>ПРОФІЛЬ</button>
          {isAdmin && <button className={`nav-btn${isAdminP?' active':''}`} onClick={()=>nav('/archive/admin')}>АДМІН</button>}
          {isAdmin && (
            <button className={`nav-btn${bulkOpen?' active':''}`} onClick={()=>setBulkOpen(true)}>
              ІМПОРТ ▼
            </button>
          )}
          <button className="nav-btn" onClick={signOut}>ВИЙТИ</button>
        </nav>
      </header>

      {IS_PREVIEW_DEPLOYMENT && <div className="preview-safety-banner" role="status"><strong>ПРЕВ’Ю · БЕЗПЕЧНИЙ РЕЖИМ</strong><span>Ця версія читає дані робочої бази, але всі записи в базу заблоковано. Редагування прогнозів тут лише локальне, а перерахунок — сухий прогін без збереження.</span></div>}

      <Outlet />

      {/* Mobile bottom nav */}
      <nav className="bottom-nav">
        <button className={`bottom-nav-btn${isMain?' active':''}`}  onClick={()=>nav('/archive')}>
          <span className="icon">🏁</span>ПРОГНОЗИ
        </button>
        <button className={`bottom-nav-btn${isTable?' active':''}`} onClick={()=>nav('/archive/table')}>
          <span className="icon">🏆</span>ТАБЛИЦЯ
        </button>
        <button className={`bottom-nav-btn${isRules?' active':''}`} onClick={()=>nav('/archive/rules')}>
          <span className="icon">📖</span>ПРАВИЛА
        </button>
        <button className={`bottom-nav-btn${isProfile?' active':''}`} onClick={()=>nav('/archive/profile')}>
          <span className="icon">👤</span>ПРОФІЛЬ
        </button>
        {isAdmin && (
          <button className="bottom-nav-btn" onClick={()=>setBulkOpen(true)}>
            <span className="icon">📋</span>ІМПОРТ
          </button>
        )}
        {isAdmin && (
          <button className={`bottom-nav-btn${isAdminP?' active':''}`} onClick={()=>nav('/archive/admin')}>
            <span className="icon">⚙️</span>АДМІН
          </button>
        )}
        <button className="bottom-nav-btn" onClick={signOut}>
          <span className="icon">🚪</span>ВИЙТИ
        </button>
      </nav>

      {/* Bulk import modal */}
      {isAdmin && bulkOpen && (
        <div
          style={{position:'fixed',inset:0,zIndex:5000,display:'flex',alignItems:'flex-start',
            justifyContent:'center',padding:'70px 16px 16px',background:'rgba(0,0,0,.75)'}}
          onClick={e => { if (e.target === e.currentTarget) setBulkOpen(false) }}
        >
          <BulkPanel open={true} onClose={()=>setBulkOpen(false)} standalone />
        </div>
      )}
    </>
  )
}

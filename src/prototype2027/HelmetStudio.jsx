import React, { useEffect, useId, useMemo, useRef, useState } from 'react'
import { loadHelmetStudio, saveHelmetStudio } from './profileStorage.js'

const DEFAULT_DESIGN = {
  shell: '#e9e7e0',
  visor: '#171a1d',
  accent: '#d6a44f',
  chin: '#272c30',
  pattern: 'racing-stripe',
  badge: '',
  teamName: '',
  riderName: '',
  number: '',
}

function useBlobUrl(blob) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    if (!(blob instanceof Blob)) { setUrl(''); return undefined }
    const next = URL.createObjectURL(blob)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [blob])
  return url
}

export function HelmetDesignPreview({ design, crestUrl = '', className = '' }) {
  const reactId = useId().replace(/:/g, '')
  const clipId = `helmet-shell-${reactId}`
  const name = design.riderName.trim().slice(0, 18) || 'ТВОЄ ІМ’Я'
  const number = design.number.trim().slice(0, 3) || '00'
  return <svg className={`helmet-design-svg ${className}`} viewBox="0 0 620 440" role="img" aria-label="Попередній перегляд персонального шолома">
    <defs>
      <linearGradient id={`shell-shine-${reactId}`} x1=".1" y1=".1" x2=".9" y2=".9">
        <stop offset="0" stopColor="#fff" stopOpacity=".45" />
        <stop offset=".24" stopColor="#fff" stopOpacity=".09" />
        <stop offset=".6" stopColor="#000" stopOpacity=".02" />
        <stop offset="1" stopColor="#000" stopOpacity=".3" />
      </linearGradient>
      <linearGradient id={`visor-shine-${reactId}`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#91aab5" stopOpacity=".7" />
        <stop offset=".23" stopColor={design.visor} stopOpacity=".8" />
        <stop offset="1" stopColor={design.visor} stopOpacity=".98" />
      </linearGradient>
      <filter id={`helmet-shadow-${reactId}`} x="-25%" y="-25%" width="150%" height="160%">
        <feGaussianBlur in="SourceAlpha" stdDeviation="12" />
        <feOffset dy="13" />
        <feComponentTransfer><feFuncA type="linear" slope=".42" /></feComponentTransfer>
        <feMerge><feMergeNode /><feMergeNode in="SourceGraphic" /></feMerge>
      </filter>
      <clipPath id={clipId}>
        <path d="M126 231 C101 190 106 134 141 92 C179 45 247 30 315 41 C387 52 431 91 450 153 L484 216 C495 239 487 258 466 270 L412 295 L391 350 C383 369 366 379 340 380 L207 380 C184 379 167 365 159 344 L136 285 C120 272 115 252 126 231Z" />
      </clipPath>
    </defs>
    <ellipse cx="308" cy="395" rx="205" ry="23" fill="#000" opacity=".38" />
    <g filter={`url(#helmet-shadow-${reactId})`}>
      <path d="M126 231 C101 190 106 134 141 92 C179 45 247 30 315 41 C387 52 431 91 450 153 L484 216 C495 239 487 258 466 270 L412 295 L391 350 C383 369 366 379 340 380 L207 380 C184 379 167 365 159 344 L136 285 C120 272 115 252 126 231Z" fill={design.shell} stroke="#f7f4e9" strokeOpacity=".52" strokeWidth="4" />
      <g clipPath={`url(#${clipId})`}>
        {design.pattern === 'racing-stripe' && <g fill="none" stroke={design.accent} strokeWidth="17" opacity=".96"><path d="M155 43 L207 133 L185 248 L220 382" /><path d="M199 38 L248 133 L226 249 L261 382" /></g>}
        {design.pattern === 'split' && <path d="M328 29 L474 57 L438 176 L397 201 L345 167Z" fill={design.accent} opacity=".94" />}
        {design.pattern === 'chevron' && <g fill="none" stroke={design.accent} strokeWidth="12"><path d="M121 109 L212 167 L132 217" /><path d="M130 139 L200 184 L139 223" /></g>}
        {design.pattern === 'orbit' && <g fill="none" stroke={design.accent} strokeWidth="9"><path d="M104 100 C230 13 386 39 471 124" /><path d="M101 119 C229 35 376 55 460 137" /><path d="M155 44 C112 138 119 219 159 289" /></g>}
        {design.pattern === 'solid' && null}
        <path d="M145 87 C218 35 336 38 408 89" fill="none" stroke={`url(#shell-shine-${reactId})`} strokeWidth="26" opacity=".72" />
      </g>
      <path d="M119 214 C189 192 337 184 469 212 L483 240 C484 252 475 264 458 270 C349 295 235 305 146 281 C128 274 119 257 119 239Z" fill={`url(#visor-shine-${reactId})`} stroke="#a8b7bb" strokeOpacity=".82" strokeWidth="5" />
      <path d="M137 218 C221 199 359 195 467 217" fill="none" stroke="#e7f0ef" strokeOpacity=".62" strokeWidth="4" />
      <path d="M145 282 C244 303 354 290 461 267" fill="none" stroke={design.accent} strokeWidth="6" />
      <path d="M172 321 C236 337 311 339 376 324 L362 370 L211 370Z" fill={design.chin} stroke="#778087" strokeOpacity=".6" strokeWidth="3" />
      <path d="M211 348 L334 348" stroke={design.accent} strokeWidth="4" opacity=".8" />
      <path d="M143 184 C166 176 178 177 191 184" fill="none" stroke="#f3efe3" strokeOpacity=".58" strokeWidth="6" />
      <path d="M406 183 C427 174 442 178 456 190" fill="none" stroke="#f3efe3" strokeOpacity=".42" strokeWidth="6" />
      <path d="M133 285 L157 342 C164 361 182 376 205 379" fill="none" stroke="#aeb2ac" strokeOpacity=".7" strokeWidth="6" />
      {crestUrl ? <image href={crestUrl} x="349" y="106" width="62" height="62" preserveAspectRatio="xMidYMid meet" /> : design.badge.trim() && <g>
        <path d="M350 102 L411 102 L404 151 Q381 171 357 151Z" fill="#111619" stroke={design.accent} strokeWidth="3" />
        <text x="380" y="139" textAnchor="middle" fill="#fff" fontSize="23" fontWeight="900" fontFamily="Manrope, sans-serif">{design.badge.trim().slice(0, 3).toUpperCase()}</text>
      </g>}
      {design.teamName.trim() && <text x="380" y="181" textAnchor="middle" fill="#f5f2e9" fontSize="11" fontWeight="700" letterSpacing="1.2" fontFamily="Manrope, sans-serif">{design.teamName.trim().slice(0, 15).toUpperCase()}</text>}
      <text x="271" y="327" textAnchor="middle" fill="#f7f5ee" fontSize="13" fontWeight="800" letterSpacing="1.1" fontFamily="Manrope, sans-serif">{name.toUpperCase()}</text>
      <text x="427" y="327" textAnchor="middle" fill={design.accent} fontSize="25" fontWeight="900" fontFamily="Manrope, sans-serif">{number}</text>
      <path d="M152 260 C145 239 148 222 153 208" fill="none" stroke="#eef4f2" strokeOpacity=".45" strokeWidth="3" />
    </g>
    <text x="54" y="414" fill="#939b9d" fontSize="10" fontFamily="Manrope, sans-serif" letterSpacing="2">КОНЦЕПТ · ПЕРСОНАЛЬНИЙ ДИЗАЙН</text>
  </svg>
}

function ColorControl({ label, value, onChange }) {
  return <label className="helmet-color-control"><span>{label}</span><span className="helmet-color-input"><input aria-label={label} type="color" value={value} onChange={event => onChange(event.target.value)} /><code>{value.toUpperCase()}</code></span></label>
}

export default function HelmetStudio({ user, update, notify }) {
  const baseDesign = useMemo(() => ({ ...DEFAULT_DESIGN, riderName: user.name || '', number: user.number ? String(user.number) : '' }), [user.name, user.number])
  const [design, setDesign] = useState(() => ({ ...baseDesign, ...(user.helmetDesign || {}) }))
  const [crest, setCrest] = useState(null)
  const [crestError, setCrestError] = useState('')
  const [saving, setSaving] = useState(false)
  const crestUrl = useBlobUrl(crest)
  const crestInputRef = useRef(null)
  const fileId = useId()

  useEffect(() => {
    let active = true
    loadHelmetStudio().then(({ design: storedDesign, crest: storedCrest }) => {
      if (!active) return
      if (storedDesign) setDesign({ ...baseDesign, ...storedDesign })
      if (storedCrest instanceof Blob) setCrest(storedCrest)
    }).catch(() => {})
    return () => { active = false }
  }, [baseDesign])

  function change(key, value) { setDesign(current => ({ ...current, [key]: value })) }

  async function selectCrest(file) {
    setCrestError('')
    if (!file) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 1024 * 1024) {
      setCrestError('Завантажте PNG, JPG або WebP до 1 МБ.')
      return
    }
    try {
      if ('createImageBitmap' in globalThis) {
        const bitmap = await createImageBitmap(file)
        const valid = bitmap.width > 0 && bitmap.height > 0 && bitmap.width <= 6000 && bitmap.height <= 6000
        bitmap.close?.()
        if (!valid) throw new Error('У файлу некоректні розміри.')
      } else {
        const url = URL.createObjectURL(file)
        try {
          const image = new Image()
          image.src = url
          await image.decode()
          if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth > 6000 || image.naturalHeight > 6000) throw new Error('У файлу некоректні розміри.')
        } finally { URL.revokeObjectURL(url) }
      }
      setCrest(file)
    } catch (error) {
      setCrestError(error?.message || 'Не вдалося відкрити емблему. Оберіть інше зображення.')
    }
  }

  async function saveDesign() {
    setSaving(true)
    try {
      await saveHelmetStudio(design, crest)
      update(current => ({ ...current, user: { ...current.user, helmetDesign: design } }))
      notify('Дизайн шолома збережено на цьому пристрої. До спільної бази він не надсилався.')
    } catch (error) {
      setCrestError(error?.message || 'Не вдалося зберегти дизайн у локальному сховищі.')
    } finally {
      setSaving(false)
    }
  }

  function resetDesign() {
    setDesign(baseDesign)
    setCrest(null)
    setCrestError('')
  }

  return <section className="helmet-studio" aria-labelledby="helmet-studio-title">
    <div className="helmet-studio-heading">
      <div><div className="page-eyebrow">МІЙ ГАРАЖ · КОНСТРУКТОР</div><h2 id="helmet-studio-title">Збери свій шолом.</h2><p>Кольори, графіка та підпис — це твій персональний дизайн.</p></div>
      <span className="helmet-studio-badge">ЛОКАЛЬНИЙ КОНЦЕПТ</span>
    </div>
    <div className="helmet-studio-grid">
      <div className="helmet-studio-stage">
        <div className="helmet-studio-glow" aria-hidden="true" />
        <div className="helmet-studio-stage-top"><span>LIVE PREVIEW</span><span>01 — 04 · ДЕТАЛІ</span></div>
        <HelmetDesignPreview design={design} crestUrl={crestUrl} />
        <div className="helmet-stage-caption"><span>ПОПЕРЕДНІЙ ПЕРЕГЛЯД</span><b>{design.riderName || 'ТВОЯ КАРТКА'} <i>·</i> №{design.number || '—'}</b></div>
      </div>
      <div className="helmet-studio-controls">
        <section className="helmet-studio-section">
          <div className="helmet-section-label"><b>01</b><span>ФАРБА І ДЕТАЛІ</span></div>
          <div className="helmet-color-grid">
            <ColorControl label="Корпус" value={design.shell} onChange={value => change('shell', value)} />
            <ColorControl label="Візор" value={design.visor} onChange={value => change('visor', value)} />
            <ColorControl label="Акцент" value={design.accent} onChange={value => change('accent', value)} />
            <ColorControl label="Підборіддя" value={design.chin} onChange={value => change('chin', value)} />
          </div>
        </section>
        <section className="helmet-studio-section">
          <div className="helmet-section-label"><b>02</b><span>ГРАФІКА КОРПУСУ</span></div>
          <div className="helmet-pattern-options" role="group" aria-label="Візерунок шолома">
            {[['solid', 'Чистий'], ['racing-stripe', 'Смуги'], ['split', 'Контраст'], ['chevron', 'Шеврони'], ['orbit', 'Орбіта']].map(([value, label]) => <button key={value} type="button" className={design.pattern === value ? 'is-active' : ''} aria-pressed={design.pattern === value} onClick={() => change('pattern', value)}>{label}</button>)}
          </div>
        </section>
        <section className="helmet-studio-section">
          <div className="helmet-section-label"><b>03</b><span>ЗНАК КОМАНДИ</span></div>
          <div className="helmet-team-inputs">
            <label className="studio-field">Назва команди <input value={design.teamName} maxLength={28} onChange={event => change('teamName', event.target.value)} placeholder="Додай назву вручну" /></label>
            <label className="studio-field">Літери емблеми <input value={design.badge} maxLength={3} onChange={event => change('badge', event.target.value)} placeholder="До 3 символів" /></label>
          </div>
          <label className="helmet-crest-upload" htmlFor={fileId}><span className="helmet-crest-preview">{crestUrl ? <img src={crestUrl} alt="Завантажена емблема команди" /> : <b>+</b>}</span><span><b>{crestUrl ? 'Замінити файл емблеми' : 'Завантажити емблему команди'}</b><small>PNG, JPG або WebP · до 1 МБ</small></span><input ref={crestInputRef} id={fileId} type="file" accept="image/png,image/jpeg,image/webp" onChange={event => selectCrest(event.target.files?.[0])} /></label>
          {crestUrl && <button className="helmet-crest-remove" type="button" onClick={() => { setCrest(null); setCrestError(''); if (crestInputRef.current) crestInputRef.current.value = '' }}>Видалити емблему</button>}
          {crestError && <p className="helmet-studio-error" role="alert">{crestError}</p>}
        </section>
        <section className="helmet-studio-section">
          <div className="helmet-section-label"><b>04</b><span>ОСОБИСТИЙ ПІДПИС</span></div>
          <div className="helmet-team-inputs">
            <label className="studio-field">Ім’я на шоломі <input value={design.riderName} maxLength={24} onChange={event => change('riderName', event.target.value)} placeholder="Твоє ім’я" /></label>
            <label className="studio-field">Номер <input value={design.number} maxLength={3} inputMode="numeric" onChange={event => change('number', event.target.value.replace(/\D/g, '').slice(0, 3))} placeholder="№" /></label>
          </div>
        </section>
        <div className="helmet-studio-actions"><button className="button secondary" type="button" onClick={resetDesign}>Скинути зміни</button><button className="button primary" type="button" disabled={saving} onClick={saveDesign}>{saving ? 'Збереження…' : 'Зберегти дизайн'}</button></div>
        <p className="helmet-studio-note">Зберігається локально в IndexedDB цього браузера. Це візуальний прототип: емблема й дизайн ще не синхронізуються між пристроями та не передаються до Supabase.</p>
      </div>
    </div>
  </section>
}

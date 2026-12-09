import React, { useEffect, useId, useState } from 'react'
import { loadHelmetStudio, saveHelmetStudio } from './profileStorage.js'

// Adapted from AkshobyaRaoSWE/f1-helmets (MIT). The reusable shell silhouette,
// clipping approach, and component structure are credited in assets/helmet-template/.
const TEMPLATE_VERSION = 'f1-shell-mit-v1'
const SHELL_PATH = 'M200 38 C285 38 352 92 360 180 L360 250 C360 282 348 300 322 312 L308 318 L308 332 C308 340 300 344 290 344 L110 344 C100 344 92 340 92 332 L92 318 L78 312 C52 300 40 282 40 250 L40 180 C48 92 115 38 200 38 Z'
const DEFAULT_DESIGN = Object.freeze({
  templateId: 'f1-helmet-svg-mit',
  templateVersion: TEMPLATE_VERSION,
  shell: '#e8e8e5',
  visor: '#283238',
  accent: '#d74b43',
  chin: '#50575a',
  pattern: 'solid',
})
const PATTERNS = [
  { id: 'solid', label: 'Однотонний' },
  { id: 'centerBand', label: 'Смуга' },
  { id: 'diagonal', label: 'Діагональ' },
  { id: 'wave', label: 'Хвиля' },
]
const OLD_PATTERN_MAP = { 'racing-stripe': 'centerBand', split: 'diagonal', chevron: 'wave', orbit: 'wave' }
function normalizeDesign(value = {}) {
  const pattern = PATTERNS.some(item => item.id === value.pattern) ? value.pattern : OLD_PATTERN_MAP[value.pattern] || 'solid'
  return { ...DEFAULT_DESIGN, ...value, pattern, templateId: DEFAULT_DESIGN.templateId, templateVersion: TEMPLATE_VERSION }
}

function useBlobUrl(blob) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    if (!(blob instanceof Blob)) { setUrl(''); return undefined }
    const value = URL.createObjectURL(blob)
    setUrl(value)
    return () => URL.revokeObjectURL(value)
  }, [blob])
  return url
}

export function HelmetDesignPreview({ design = DEFAULT_DESIGN, crestUrl = '', userName = '', number = '', teamName = '', className = '' }) {
  const id = useId().replace(/:/g, '')
  const clipId = `helmet-clip-${id}`
  const shellId = `helmet-shell-gradient-${id}`
  const visorId = `helmet-visor-gradient-${id}`
  const shell = { ...DEFAULT_DESIGN, ...design }
  const safeName = String(userName || '').trim().slice(0, 18)
  const safeTeam = String(teamName || '').trim().slice(0, 18)
  const safeNumber = String(number || '').trim().slice(0, 3)

  return <svg className={`helmet-design-svg ${className}`} viewBox="0 0 400 400" role="img" aria-label={`Персональний шолом${safeName ? ` гравця ${safeName}` : ''}`}>
    <defs>
      <clipPath id={clipId}><path d={SHELL_PATH} /></clipPath>
      <linearGradient id={shellId} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#fff" stopOpacity=".44" />
        <stop offset=".34" stopColor="#fff" stopOpacity=".06" />
        <stop offset="1" stopColor="#111" stopOpacity=".22" />
      </linearGradient>
      <linearGradient id={visorId} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#95a5a8" stopOpacity=".8" />
        <stop offset=".2" stopColor={shell.visor} />
        <stop offset="1" stopColor="#11171b" />
      </linearGradient>
    </defs>
    <ellipse cx="200" cy="357" rx="137" ry="12" fill="#000" opacity=".18" />
    <path d={SHELL_PATH} fill={shell.shell} />
    <g clipPath={`url(#${clipId})`}>
      {shell.pattern === 'centerBand' && <><path d="M0 95H400V131H0Z" fill={shell.accent} /><path d="M0 132H400V140H0Z" fill={shell.chin} /></>}
      {shell.pattern === 'diagonal' && <><path d="M0 0H125L400 254V306L0 52Z" fill={shell.accent} /><path d="M0 52L400 306V321L0 67Z" fill={shell.chin} /></>}
      {shell.pattern === 'wave' && <><path d="M0 91C100 58 236 139 400 93V132C236 175 100 99 0 132Z" fill={shell.accent} /><path d="M0 135C100 105 236 179 400 135V146C236 190 100 117 0 146Z" fill={shell.chin} /></>}
      <path d="M200 43C275 46 329 78 348 132" fill="none" stroke={`url(#${shellId})`} strokeWidth="28" />
      <path d="M70 175C70 165 80 160 95 160H305C320 160 330 165 330 175V220C330 230 320 235 305 235H95C80 235 70 230 70 220Z" fill={`url(#${visorId})`} />
      <path d="M83 169C93 164 155 164 198 166L177 181H83Z" fill="#fff" opacity=".16" />
      <path d="M70 175C70 165 80 160 95 160H305C320 160 330 165 330 175V220C330 230 320 235 305 235H95C80 235 70 230 70 220Z" fill="none" stroke="#11181b" strokeWidth="7" />
      <path d="M93 245H307L299 331Q296 342 284 342H116Q104 342 101 331Z" fill={shell.chin} />
      <path d="M111 253H289" fill="none" stroke={shell.accent} strokeWidth="5" />
      <path d="M119 320H281" fill="none" stroke="#fff" strokeOpacity=".15" strokeWidth="3" />
      <path d="M82 248H96V272H82ZM304 248H318V272H304Z" fill="#242a2d" />
      {crestUrl && <image href={crestUrl} x="178" y="83" width="44" height="44" preserveAspectRatio="xMidYMid meet" />}
      {safeTeam && <text x="200" y="151" textAnchor="middle" fill="#252b2e" fontFamily="Manrope, sans-serif" fontSize="12" fontWeight="800" letterSpacing="1.1">{safeTeam.toLocaleUpperCase('uk-UA')}</text>}
      {safeName && <text x="168" y="294" textAnchor="middle" fill="#fff" fontFamily="Manrope, sans-serif" fontSize="13" fontWeight="800" letterSpacing=".8">{safeName.toLocaleUpperCase('uk-UA')}</text>}
      {safeNumber && <g><circle cx="278" cy="292" r="25" fill="#f4f3ef" /><text x="278" y="300" textAnchor="middle" fill="#252b2e" fontFamily="Manrope, sans-serif" fontSize="22" fontWeight="900">{safeNumber}</text></g>}
      <path d="M200 38C285 38 352 92 360 180L360 250C360 282 348 300 322 312L308 318L308 332C308 340 300 344 290 344L110 344C100 344 92 340 92 332L92 318L78 312C52 300 40 282 40 250L40 180C48 92 115 38 200 38Z" fill={`url(#${shellId})`} />
    </g>
    <path d={SHELL_PATH} fill="none" stroke="#333a3d" strokeOpacity=".56" strokeWidth="3" />
  </svg>
}

function ColorField({ label, value, onChange }) {
  return <label className="hs-color-field"><span>{label}</span><span className="hs-color-input"><input type="color" aria-label={label} value={value} onChange={event => onChange(event.target.value)} /><code>{value.toUpperCase()}</code></span></label>
}

function validateCrest(file) {
  if (!file) return Promise.reject(new Error('Оберіть файл емблеми.'))
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) return Promise.reject(new Error('Емблема має бути у форматі PNG, JPEG або WebP.'))
  if (!file.size || file.size > 1024 * 1024) return Promise.reject(new Error('Максимальний розмір емблеми — 1 МБ.'))
  return ('createImageBitmap' in globalThis
    ? createImageBitmap(file).then(bitmap => { const ok = bitmap.width > 0 && bitmap.height > 0 && bitmap.width <= 4000 && bitmap.height <= 4000; bitmap.close?.(); if (!ok) throw new Error('Некоректні розміри емблеми.') })
    : new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file)
        const image = new Image()
        image.onload = () => { URL.revokeObjectURL(url); image.naturalWidth && image.naturalHeight && image.naturalWidth <= 4000 && image.naturalHeight <= 4000 ? resolve() : reject(new Error('Некоректні розміри емблеми.')) }
        image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Не вдалося декодувати емблему.')) }
        image.src = url
      }))
}

export default function HelmetStudio({ user, teamName = '', update, notify }) {
  const [design, setDesign] = useState(() => normalizeDesign(user.helmetDesign || {}))
  const [crest, setCrest] = useState(null)
  const [tab, setTab] = useState('colors')
  const [past, setPast] = useState([])
  const [future, setFuture] = useState([])
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const crestInputId = useId()
  const crestUrl = useBlobUrl(crest)

  useEffect(() => {
    let active = true
    loadHelmetStudio().then(({ design: savedDesign, crest: savedCrest }) => {
      if (!active) return
      if (savedDesign) setDesign(normalizeDesign(savedDesign))
      if (savedCrest instanceof Blob) setCrest(savedCrest)
    }).catch(storageError => { if (active) setError(storageError?.message || 'Не вдалося завантажити збережений дизайн.') })
    return () => { active = false }
  }, [])

  function recordCurrent() {
    setPast(items => [...items.slice(-29), { design, crest }])
    setFuture([])
  }
  function change(key, value) {
    recordCurrent()
    setDesign(current => ({ ...current, [key]: value, templateId: DEFAULT_DESIGN.templateId, templateVersion: TEMPLATE_VERSION }))
    setError('')
  }
  function undo() {
    if (!past.length) return
    const previous = past[past.length - 1]
    setFuture(items => [{ design, crest }, ...items].slice(0, 30))
    setPast(items => items.slice(0, -1))
    setDesign(previous.design)
    setCrest(previous.crest)
  }
  function redo() {
    if (!future.length) return
    const next = future[0]
    setPast(items => [...items, { design, crest }].slice(-30))
    setFuture(items => items.slice(1))
    setDesign(next.design)
    setCrest(next.crest)
  }
  function reset() {
    if (!window.confirm('Повернути стандартний дизайн шолома?')) return
    recordCurrent()
    setDesign({ ...DEFAULT_DESIGN })
    setCrest(null)
    setError('')
  }
  async function chooseCrest(file) {
    if (!file) return
    try {
      await validateCrest(file)
      recordCurrent()
      setCrest(file)
      setError('')
    } catch (validationError) {
      setError(validationError?.message || 'Не вдалося перевірити емблему.')
    }
  }
  async function save() {
    setSaving(true)
    setError('')
    const versioned = { ...design, templateId: DEFAULT_DESIGN.templateId, templateVersion: TEMPLATE_VERSION }
    try {
      await saveHelmetStudio(versioned, crest)
      setDesign(versioned)
      update(current => ({ ...current, user: { ...current.user, helmetDesign: versioned } }))
      notify('Дизайн збережено на цьому пристрої.')
    } catch (storageError) {
      setError(storageError?.message || 'Не вдалося зберегти дизайн. Спробуйте ще раз.')
    } finally {
      setSaving(false)
    }
  }

  const fields = [['shell', 'Корпус'], ['chin', 'Нижня зона'], ['accent', 'Акцент'], ['visor', 'Візор']]
  return <section className="helmet-studio" aria-labelledby="helmet-studio-title">
    <header className="hs-heading"><div><p className="page-eyebrow">МІЙ ПРОФІЛЬ · ШОЛОМ</p><h2 id="helmet-studio-title">Дизайн шолома</h2><p>Зміни кольори й деталі. Ім’я та номер беруться з профілю.</p></div><div className="hs-history"><button type="button" onClick={undo} disabled={!past.length} aria-label="Скасувати зміну">Скасувати</button><button type="button" onClick={redo} disabled={!future.length} aria-label="Повторити зміну">Повторити</button></div></header>
    <div className="hs-layout">
      <div className="hs-preview" aria-label="Живий перегляд шолома">
        <HelmetDesignPreview design={design} crestUrl={crestUrl} userName={user.name} number={user.number} teamName={teamName} />
        <p>{user.name || 'Ім’я з профілю'}{user.number ? ` · №${user.number}` : ''}{teamName ? ` · ${teamName}` : ''}</p>
      </div>
      <div className="hs-editor">
        <div className="hs-tabs" role="tablist" aria-label="Налаштування шолома">
          {[['colors', 'Кольори'], ['pattern', 'Візерунок'], ['inscriptions', 'Написи']].map(([id, title]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>{title}</button>)}
        </div>
        {tab === 'colors' && <div className="hs-panel" role="tabpanel"><div className="hs-color-grid">{fields.map(([key, title]) => <ColorField key={key} label={title} value={design[key]} onChange={value => change(key, value)} />)}</div></div>}
        {tab === 'pattern' && <div className="hs-panel" role="tabpanel"><div className="hs-patterns" role="group" aria-label="Візерунок шолома">{PATTERNS.map(pattern => <button key={pattern.id} type="button" aria-pressed={design.pattern === pattern.id} className={design.pattern === pattern.id ? 'selected' : ''} onClick={() => change('pattern', pattern.id)}>{pattern.label}</button>)}</div></div>}
        {tab === 'inscriptions' && <div className="hs-panel" role="tabpanel">
          <div className="hs-profile-values"><span><small>Ім’я</small><b>{user.name || 'Не вказане'}</b></span><span><small>Номер</small><b>{user.number ? `№${user.number}` : 'Не вказаний'}</b></span><span><small>Команда</small><b>{teamName || 'Не обрана'}</b></span></div>
          <label className="hs-crest" htmlFor={crestInputId}><span className="hs-crest-thumb">{crestUrl ? <img src={crestUrl} alt="Емблема команди" /> : '＋'}</span><span><b>{crest ? 'Замінити емблему' : 'Додати емблему'}</b><small>Вписується в підготовлену зону на корпусі · до 1 МБ</small></span><input id={crestInputId} type="file" accept="image/png,image/jpeg,image/webp" onChange={event => { chooseCrest(event.target.files?.[0]); event.target.value = '' }} /></label>
          {crest && <button className="hs-remove-crest" type="button" onClick={() => { recordCurrent(); setCrest(null) }}>Видалити емблему</button>}
        </div>}
        {error && <p className="hs-error" role="alert">{error}</p>}
        <div className="hs-actions"><button type="button" className="hs-reset" onClick={reset}>Початковий дизайн</button><button type="button" className="hs-save" onClick={save} disabled={saving}>{saving ? 'Збереження…' : 'Зберегти'}</button></div>
        <details className="hs-local-note"><summary>Про збереження</summary><p>Дизайн, версія шаблону та емблема зберігаються тільки в IndexedDB цього браузера. Вхід і резервування номера демонстраційні; дані до Supabase не надсилаються.</p></details>
      </div>
    </div>
  </section>
}

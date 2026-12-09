import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import '@fontsource-variable/manrope/index.css'
import './profile-flow.css'
import { DEMO_PLAYERS, getTeamById } from './data.js'
import { checkProfileNumber, chooseFreeProfileNumber, getProfileBannerCrop } from './profileModel.js'
import { loadProfileRecord, saveProfileRecord } from './profileStorage.js'
import { HelmetDesignPreview } from './HelmetStudio.jsx'

const LEGACY_PLAYERS = DEMO_PLAYERS.filter(player => !player.isSelf).map(player => ({
  id: player.id,
  name: player.name,
  team: getTeamById(player.teamId).name,
  number: player.number,
}))
const PROFILE_NUMBER_ROSTER = DEMO_PLAYERS.map(player => ({ ...player, team: getTeamById(player.teamId).name }))
const MAX_BANNER_BYTES = 8 * 1024 * 1024
const ALLOWED_BANNER_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const PROFILE_FORM_ID = 'set-up-profile-form'
const HELMET_PHOTO = '/prototype2027/kimi-antonelli-2026.jpg'

function useLocalObjectURL(blob) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    if (!(blob instanceof Blob)) { setUrl(''); return undefined }
    const objectURL = URL.createObjectURL(blob)
    setUrl(objectURL)
    return () => URL.revokeObjectURL(objectURL)
  }, [blob])
  return url
}

function BrandMark() {
  return <span className="pf-brand-mark" aria-label="SF"><span>S</span><span>F</span></span>
}

function LoginScreen({ onLogin }) {
  return <section className="pf-login" aria-labelledby="pf-login-title">
    <BrandMark />
    <div className="pf-login-layout">
      <div className="pf-login-copy">
        <h1 id="pf-login-title">Ліга Прогнозистів</h1>
        <p>Сезон 2027</p>
      </div>
      <div className="pf-login-image">
        <div className="pf-login-gold-haze" aria-hidden="true" />
        <img src={HELMET_PHOTO} alt="Шолом Calsmore на тлі гоночного кокпіта" />
        <span className="pf-login-image-label">ЛІГА ПРОГНОЗИСТІВ <b>·</b> 2027</span>
      </div>
      <div className="pf-login-action">
        <button className="pf-button pf-button-primary pf-login-button" onClick={onLogin}>Увійти через Telegram</button>
        <span className="pf-demo-note">Демонстраційний вхід</span>
      </div>
    </div>
  </section>
}

function BannerCropper({ file, onApply, onCancel, onDelete, existingBanner, onPreviewChange }) {
  const stageRef = useRef(null)
  const imageRef = useRef(null)
  const dragRef = useRef(null)
  const [zoom, setZoom] = useState(1)
  const [imageSize, setImageSize] = useState(null)
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 })
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [cropError, setCropError] = useState('')
  const previewURL = useLocalObjectURL(file)
  useEffect(() => {
    const stage = stageRef.current
    if (!stage || typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(entries => {
      const rect = entries[0]?.contentRect
      if (rect) setStageSize({ width: rect.width, height: rect.height })
    })
    observer.observe(stage)
    return () => observer.disconnect()
  }, [])

  const clampOffset = (next, nextZoom = zoom) => {
    if (!imageSize || !stageSize.width || !stageSize.height) return next
    const scale = Math.max(stageSize.width / imageSize.width, stageSize.height / imageSize.height) * nextZoom
    const maxX = Math.max(0, (imageSize.width * scale - stageSize.width) / 2)
    const maxY = Math.max(0, (imageSize.height * scale - stageSize.height) / 2)
    return { x: Math.max(-maxX, Math.min(maxX, next.x)), y: Math.max(-maxY, Math.min(maxY, next.y)) }
  }

  function beginDrag(event) {
    if (event.button !== undefined && event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture?.(event.pointerId)
    dragRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, offset: { ...offset } }
  }
  function moveDrag(event) {
    if (!dragRef.current || dragRef.current.id !== event.pointerId) return
    setOffset(clampOffset({
      x: dragRef.current.offset.x + event.clientX - dragRef.current.x,
      y: dragRef.current.offset.y + event.clientY - dragRef.current.y,
    }))
  }
  function endDrag(event) {
    if (dragRef.current?.id === event.pointerId) dragRef.current = null
  }

  function applyCrop() {
    const image = imageRef.current
    const stage = stageRef.current
    if (!image || !stage || !image.naturalWidth || !stage.clientWidth || !stage.clientHeight) {
      setCropError('Не вдалося підготувати кадрування. Спробуйте інший файл.')
      return
    }
    try {
      const canvas = document.createElement('canvas')
      canvas.width = 1200
      canvas.height = 675
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Браузер не підтримує canvas.')
      const crop = getProfileBannerCrop({
        imageWidth: image.naturalWidth,
        imageHeight: image.naturalHeight,
        outputWidth: canvas.width,
        outputHeight: canvas.height,
        zoom,
        offsetX: offset.x / stage.clientWidth,
        offsetY: offset.y / stage.clientHeight,
      })
      ctx.drawImage(image, crop.left, crop.top, crop.width, crop.height)
      canvas.toBlob(blob => {
        if (!blob) {
          setCropError('Не вдалося сформувати банер. Спробуйте інше зображення.')
          return
        }
        onApply(blob)
      }, 'image/jpeg', 0.9)
    } catch (error) {
      setCropError(error?.message || 'Не вдалося підготувати кадрування.')
    }
  }

  const imageStyle = useMemo(() => imageSize && stageSize.width && stageSize.height ? {
    width: imageSize.width / imageSize.height >= stageSize.width / stageSize.height ? '100%' : 'auto',
    height: imageSize.width / imageSize.height >= stageSize.width / stageSize.height ? 'auto' : '100%',
    left: `calc(50% + ${offset.x / stageSize.width * 100}%)`,
    top: `calc(50% + ${offset.y / stageSize.height * 100}%)`,
    transform: `translate(-50%, -50%) scale(${zoom})`,
  } : undefined, [imageSize, stageSize, offset, zoom])
  useEffect(() => {
    if (!onPreviewChange) return
    if (!imageStyle) { onPreviewChange(null); return }
    onPreviewChange({ url: previewURL, style: imageStyle })
  }, [imageStyle, onPreviewChange, previewURL])

  return <section className="pf-cropper" aria-label="Обрізання банера">
    <div className="pf-cropper-heading"><h3>Обріжте банер</h3><span>16:9</span></div>
    <div ref={stageRef} className="pf-crop-stage" onPointerDown={beginDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}>
      <img ref={imageRef} src={previewURL} alt="Попередній перегляд банера для обрізання" style={imageStyle} onLoad={event => setImageSize({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })} />
      {!imageSize && <span className="pf-crop-loading">Завантаження зображення…</span>}
    </div>
    <label className="pf-zoom-control">Масштаб
      <input type="range" min="1" max="3" step="0.05" value={zoom} onChange={event => { const nextZoom = Number(event.target.value); setZoom(nextZoom); setOffset(value => clampOffset(value, nextZoom)) }} aria-label="Масштаб банера" />
    </label>
    <p className="pf-help">Пересувайте зображення пальцем або мишею. Це кадрування буде використане в картці профілю.</p>
    {cropError && <p className="pf-error" role="alert">{cropError}</p>}
    <div className="pf-crop-actions">
      <button type="button" className="pf-button pf-button-primary" onClick={applyCrop}>Застосувати</button>
      <button type="button" className="pf-button" onClick={onCancel}>Скасувати</button>
      <button type="button" className="pf-text-button" onClick={onDelete}>{existingBanner ? 'Видалити банер' : 'Видалити вибір'}</button>
    </div>
  </section>
}

function ProfileCard({ name, number, bannerURL, cropPreview = null, helmetDesign = null, compact = false }) {
  const displayBanner = cropPreview?.url || bannerURL
  return <article className={`pf-profile-card${compact ? ' pf-profile-card-compact' : ''}`} aria-label="Попередній перегляд профілю">
    <div className={`pf-card-banner${displayBanner ? ' has-banner' : ''}`}>
      {displayBanner ? <img className={cropPreview ? 'is-crop-preview' : ''} src={displayBanner} alt={cropPreview ? 'Живий попередній перегляд кадрування банера' : 'Банер профілю'} style={cropPreview?.style} /> : <span className="pf-card-banner-empty">Ліга Прогнозистів · 2027</span>}
      <div className="pf-banner-caption"><span>ЛІГА ПРОГНОЗИСТІВ <b>·</b> 2027</span><strong>{name.trim() || 'Ваше ім’я'}</strong><small>{number ? `№${number}` : 'НОМЕР'}</small></div>
    </div>
      <div className="pf-card-body">
      {helmetDesign ? <div className="pf-helmet-design-preview"><HelmetDesignPreview design={helmetDesign} /></div> : <div className="pf-helmet-empty" aria-label="Персонального дизайну шолома ще немає">Зображення шолома<br />буде додано окремо</div>}
      <div className="pf-card-identity">
        <h2>{name.trim() || 'Ваше ім’я'}</h2>
        <p>{number ? `№${number}` : 'Номер'}</p>
      </div>
    </div>
  </article>
}

async function validateBannerFile(file) {
  if (!file) return 'Файл не вибрано.'
  if (!ALLOWED_BANNER_TYPES.has(file.type)) return 'Оберіть JPEG, PNG або WebP.'
  if (file.size > MAX_BANNER_BYTES) return 'Максимальний розмір файлу — 8 МБ.'
  if (file.size === 0) return 'Файл порожній. Оберіть інше зображення.'
  try {
    let image
    if ('createImageBitmap' in globalThis) {
      image = await createImageBitmap(file)
      const valid = image.width > 0 && image.height > 0 && image.width <= 12000 && image.height <= 12000
      image.close?.()
      return valid ? '' : 'Зображення має некоректний або надто великий розмір.'
    }
    const url = URL.createObjectURL(file)
    try {
      const element = new Image()
      element.src = url
      await element.decode()
      return element.naturalWidth > 0 && element.naturalHeight > 0 && element.naturalWidth <= 12000 && element.naturalHeight <= 12000 ? '' : 'Зображення має некоректний або надто великий розмір.'
    } finally {
      URL.revokeObjectURL(url)
    }
  } catch {
    return 'Не вдалося декодувати файл. Перевірте зображення або оберіть інше.'
  }
}

function ProfileEditor({ state, update }) {
  const [name, setName] = useState(state.user.name || '')
  const [number, setNumber] = useState(state.user.number ? String(state.user.number) : '')
  const [banner, setBanner] = useState(null)
  const [cropFile, setCropFile] = useState(null)
  const [cropPreview, setCropPreview] = useState(null)
  const [historyChoice, setHistoryChoice] = useState(state.historyChoice)
  const [legacyPlayerId, setLegacyPlayerId] = useState(state.legacyPlayerId || null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef(null)
  const bannerURL = useLocalObjectURL(banner)
  const onCropPreviewChange = useCallback(preview => setCropPreview(preview), [])
  const numberStatus = checkProfileNumber(number, PROFILE_NUMBER_ROSTER, legacyPlayerId)
  const selectedLegacy = LEGACY_PLAYERS.find(player => player.id === legacyPlayerId)

  useEffect(() => {
    let active = true
    loadProfileRecord().then(({ profile, banner: savedBanner }) => {
      if (!active || !profile) return
      setName(profile.name || '')
      setNumber(profile.number ? String(profile.number) : '')
      setHistoryChoice(profile.historyChoice ?? null)
      setLegacyPlayerId(profile.legacyPlayerId || null)
      if (savedBanner instanceof Blob) setBanner(savedBanner)
      update(current => ({ ...current, user: { ...current.user, name: profile.name || '', number: profile.number || '', bannerImage: '', helmetImage: '' }, historyChoice: profile.historyChoice ?? null, legacyPlayerId: profile.legacyPlayerId || null }))
    }).catch(storageError => {
      if (active) setError(storageError?.message || 'Не вдалося прочитати локальний профіль.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [update])

  async function selectBanner(file) {
    if (!file) return
    setError('')
    const validationMessage = await validateBannerFile(file)
    if (validationMessage) {
      setError(validationMessage)
      if (inputRef.current) inputRef.current.value = ''
      return
    }
    setCropPreview(null)
    setCropFile(file)
  }

  async function save(event) {
    event.preventDefault()
    setError('')
    const cleanName = name.trim()
    const checkedNumber = checkProfileNumber(number, PROFILE_NUMBER_ROSTER, legacyPlayerId)
    if (!cleanName) { setError('Вкажіть ім’я.'); return }
    if (!checkedNumber.valid) { setError(checkedNumber.reason); return }
    if (historyChoice === true && !legacyPlayerId) { setError('Оберіть ім’я зі списку або змініть відповідь на «Ні». Це лише заявка на прив’язку.'); return }
    setSaving(true)
    const profile = {
      name: cleanName,
      number: checkedNumber.normalized,
      historyChoice,
      legacyPlayerId: historyChoice === true ? legacyPlayerId : null,
      teamId: null,
    }
    try {
      await saveProfileRecord(profile, banner)
      update(current => ({
        ...current,
        user: { ...current.user, name: cleanName, number: checkedNumber.normalized, bannerImage: '', helmetImage: '' },
        historyChoice,
        legacyPlayerId: profile.legacyPlayerId,
        stage: 'profile-ready',
        section: 'race',
      }))
    } catch (storageError) {
      setError(storageError?.message || 'Не вдалося зберегти профіль. Дані не підтверджені — спробуйте ще раз.')
    } finally {
      setSaving(false)
    }
  }

  if (loading && !error) return <div className="pf-loading" role="status">Завантаження профілю…</div>

  return <section className="pf-editor" aria-labelledby="pf-editor-title">
    <header className="pf-page-heading"><BrandMark /><div><p>Сезон 2027</p><h1 id="pf-editor-title">Створення профілю</h1></div></header>
    <div className="pf-editor-layout">
      <form className="pf-form" id={PROFILE_FORM_ID} onSubmit={save} noValidate>
        <label className="pf-field">Ім’я
          <input value={name} maxLength={48} autoComplete="nickname" onChange={event => { setName(event.target.value); setError('') }} placeholder="Ваше ім’я" aria-required="true" />
        </label>
        <div className="pf-number-row">
          <label className="pf-field pf-number-field">Номер
            <input type="text" inputMode="numeric" pattern="[0-9]*" value={number} onChange={event => { setNumber(event.target.value); setError('') }} placeholder="2–99" aria-invalid={Boolean(number) && !numberStatus.valid} aria-describedby="pf-number-note" />
          </label>
          <button type="button" className="pf-button pf-random-button" onClick={() => {
            const candidate = chooseFreeProfileNumber(PROFILE_NUMBER_ROSTER, legacyPlayerId)
            if (candidate === null) { setError('Вільних номерів у цій демонстрації не залишилося.'); return }
            setNumber(String(candidate)); setError('')
          }}>Випадковий</button>
        </div>
        <p id="pf-number-note" className={`pf-help pf-number-status${number ? (numberStatus.valid ? ' is-valid' : ' is-invalid') : ''}`} aria-live="polite">
          {number ? numberStatus.reason : 'Тимчасове правило демо: 2–99, крім 17. Доступність перевіряється лише за синтетичним списком.'}
        </p>

        <div className="pf-banner-field">
          <div className="pf-field-title"><span>Банер</span><span>Необов’язково</span></div>
          <input ref={inputRef} className="pf-file-input" type="file" accept="image/jpeg,image/png,image/webp" aria-label="Вибрати JPEG, PNG або WebP банер" onChange={event => selectBanner(event.target.files?.[0])} />
          <button type="button" className="pf-button pf-file-button" onClick={() => inputRef.current?.click()}>{banner ? 'Замінити банер' : 'Додати банер'}</button>
          <p className="pf-help">JPEG, PNG або WebP · до 8 МБ · кадр 16:9</p>
          {cropFile && <BannerCropper file={cropFile} existingBanner={Boolean(banner)} onPreviewChange={onCropPreviewChange} onApply={blob => { setBanner(blob); setCropFile(null); setCropPreview(null); setError('') }} onCancel={() => { setCropFile(null); setCropPreview(null); if (inputRef.current) inputRef.current.value = '' }} onDelete={() => { setBanner(null); setCropFile(null); setCropPreview(null); setError(''); if (inputRef.current) inputRef.current.value = '' }} />}
          {!cropFile && banner && <button type="button" className="pf-text-button" onClick={() => { setBanner(null); setCropPreview(null); setError('') }}>Видалити банер</button>}
        </div>

        <fieldset className="pf-history">
          <legend>Ви вже грали в Лізі Прогнозистів?</legend>
          <div className="pf-choice-row">
            <button type="button" className={`pf-choice${historyChoice === true ? ' is-selected' : ''}`} aria-pressed={historyChoice === true} onClick={() => { setHistoryChoice(true); update({ historyChoice: true, legacyPlayerId: null }) }}>Так</button>
            <button type="button" className={`pf-choice${historyChoice === false ? ' is-selected' : ''}`} aria-pressed={historyChoice === false} onClick={() => { setHistoryChoice(false); setLegacyPlayerId(null); update({ historyChoice: false, legacyPlayerId: null }) }}>Ні</button>
          </div>
          {historyChoice === true && <div className="pf-history-list" aria-label="Демо-список попередніх гравців">
            {LEGACY_PLAYERS.map(player => <button type="button" key={player.id} className={`pf-history-player${legacyPlayerId === player.id ? ' is-selected' : ''}`} aria-pressed={legacyPlayerId === player.id} onClick={() => { setLegacyPlayerId(player.id); update({ legacyPlayerId: player.id }) }}>
              <span>{player.name}</span><span>{player.team}</span>
            </button>)}
            <p className="pf-help">Список синтетичний. Вибір лише створює заявку на прив’язку; історію буде під’єднано після підтвердження.</p>
            {selectedLegacy && <p className="pf-link-notice" role="status">Заявка на прив’язку: {selectedLegacy.name} · {selectedLegacy.team}. Історію буде під’єднано після підтвердження.</p>}
          </div>}
        </fieldset>
      </form>

      <aside className="pf-live-preview">
        <h2>Перегляд профілю</h2>
        <ProfileCard name={name} number={number} bannerURL={bannerURL} cropPreview={cropPreview} helmetDesign={state.user.helmetDesign} compact />
      </aside>
      <div className="pf-form-action">
        {error && <p className="pf-error" role="alert">{error}</p>}
        <button type="submit" form={PROFILE_FORM_ID} className="pf-button pf-button-primary pf-save-button" disabled={saving || loading || Boolean(cropFile)}>{saving ? 'Збереження…' : 'Зберегти профіль'}</button>
        <p className="pf-help">Локальна демонстрація: профіль і банер зберігаються лише в цьому браузері. Це не резервує номер для інших людей.</p>
      </div>
    </div>
  </section>
}

function ReadyProfile({ state, onEdit, onEnterLeague }) {
  const [profile, setProfile] = useState({ name: state.user.name || '', number: state.user.number || '' })
  const [banner, setBanner] = useState(null)
  const [error, setError] = useState('')
  const bannerURL = useLocalObjectURL(banner)
  useEffect(() => {
    let active = true
    loadProfileRecord().then(record => {
      if (!active) return
      if (record.profile) setProfile({ name: record.profile.name || '', number: record.profile.number || '' })
      if (record.banner instanceof Blob) setBanner(record.banner)
    }).catch(storageError => { if (active) setError(storageError?.message || 'Не вдалося прочитати збережений профіль.') })
    return () => { active = false }
  }, [])
  const confirmedTeam = state.profileConfirmedTeamId ? getTeamById(state.profileConfirmedTeamId) : null

  return <section className="pf-ready" aria-labelledby="pf-ready-title">
    <header className="pf-page-heading"><BrandMark /><div><p>Сезон 2027</p><h1 id="pf-ready-title">Профіль збережено</h1></div></header>
    {error && <p className="pf-error" role="alert">{error}</p>}
    <ProfileCard name={profile.name} number={profile.number} bannerURL={bannerURL} helmetDesign={state.user.helmetDesign} />
    {confirmedTeam && <p className="pf-confirmed-team">Команда · {confirmedTeam.name}</p>}
    <p className="pf-ready-confirmation" role="status">Дані профілю збережено на цьому пристрої.</p>
    <div className="pf-ready-actions">
      <button className="pf-button" onClick={onEdit}>Редагувати профіль</button>
      <button className="pf-button pf-button-primary" onClick={onEnterLeague}>До ліги</button>
    </div>
  </section>
}

export default function ProfileFlow({ mode, state, update, onLogin, onEdit, onEnterLeague }) {
  return <div className="profile-flow">
    {mode === 'login' && <LoginScreen onLogin={onLogin} />}
    {mode === 'edit' && <ProfileEditor state={state} update={update} />}
    {mode === 'ready' && <ReadyProfile state={state} onEdit={onEdit} onEnterLeague={onEnterLeague} />}
  </div>
}

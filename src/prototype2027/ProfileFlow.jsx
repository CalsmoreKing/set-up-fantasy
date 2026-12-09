import React, { useEffect, useMemo, useRef, useState } from 'react'
import '@fontsource-variable/manrope/index.css'
import './profile-flow.css'
import { DEMO_PLAYERS, getTeamById } from './data.js'
import { checkProfileNumber, chooseFreeProfileNumber, getProfileBannerCrop } from './profileModel.js'
import { profileRepository } from './profileRepository.js'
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
const BANNER_WIDTH = 1200
const BANNER_HEIGHT = 360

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
    <div className="pf-login-content">
      <p>Сезон 2027</p>
      <h1 id="pf-login-title">Ліга Прогнозистів</h1>
      <button className="pf-button pf-button-primary pf-login-button" onClick={onLogin}>Увійти через Telegram</button>
      <small>Демонстраційний вхід</small>
    </div>
  </section>
}

function BannerCropper({ file, onApply, onCancel, onDelete, existingBanner }) {
  const stageRef = useRef(null)
  const imageRef = useRef(null)
  const dragRef = useRef(null)
  const sizeRef = useRef({ width: 0, height: 0 })
  const [zoom, setZoom] = useState(1)
  const [imageSize, setImageSize] = useState(null)
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 })
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [error, setError] = useState('')
  const previewURL = useLocalObjectURL(file)

  useEffect(() => {
    setZoom(1)
    setOffset({ x: 0, y: 0 })
    setImageSize(null)
    setError('')
  }, [file])

  useEffect(() => {
    const stage = stageRef.current
    if (!stage || typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(entries => {
      const rect = entries[0]?.contentRect
      if (!rect || !rect.width || !rect.height) return
      const previous = sizeRef.current
      if (previous.width && previous.height) {
        setOffset(current => ({ x: current.x * rect.width / previous.width, y: current.y * rect.height / previous.height }))
      }
      sizeRef.current = { width: rect.width, height: rect.height }
      setStageSize({ width: rect.width, height: rect.height })
    })
    observer.observe(stage)
    return () => observer.disconnect()
  }, [])

  const clamp = (point, nextZoom = zoom) => {
    if (!imageSize || !stageSize.width || !stageSize.height) return point
    const scale = Math.max(stageSize.width / imageSize.width, stageSize.height / imageSize.height) * nextZoom
    const maxX = Math.max(0, (imageSize.width * scale - stageSize.width) / 2)
    const maxY = Math.max(0, (imageSize.height * scale - stageSize.height) / 2)
    return { x: Math.max(-maxX, Math.min(maxX, point.x)), y: Math.max(-maxY, Math.min(maxY, point.y)) }
  }
  function beginDrag(event) {
    if (event.button !== undefined && event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture?.(event.pointerId)
    dragRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, offset: { ...offset } }
  }
  function moveDrag(event) {
    if (!dragRef.current || dragRef.current.id !== event.pointerId) return
    setOffset(clamp({ x: dragRef.current.offset.x + event.clientX - dragRef.current.x, y: dragRef.current.offset.y + event.clientY - dragRef.current.y }))
  }
  function endDrag(event) { if (dragRef.current?.id === event.pointerId) dragRef.current = null }
  function nudge(event) {
    const delta = event.shiftKey ? 24 : 8
    const directions = { ArrowLeft: [-delta, 0], ArrowRight: [delta, 0], ArrowUp: [0, -delta], ArrowDown: [0, delta] }
    const direction = directions[event.key]
    if (!direction) return
    event.preventDefault()
    setOffset(value => clamp({ x: value.x + direction[0], y: value.y + direction[1] }))
  }
  const imageStyle = useMemo(() => {
    if (!imageSize || !stageSize.width || !stageSize.height) return undefined
    const wide = imageSize.width / imageSize.height >= stageSize.width / stageSize.height
    return {
      width: wide ? '100%' : 'auto',
      height: wide ? 'auto' : '100%',
      left: `calc(50% + ${offset.x}px)`,
      top: `calc(50% + ${offset.y}px)`,
      transform: `translate(-50%, -50%) scale(${zoom})`,
    }
  }, [imageSize, stageSize, offset, zoom])

  function apply() {
    const image = imageRef.current
    const stage = stageRef.current
    if (!image?.naturalWidth || !stage?.clientWidth || !stage?.clientHeight) {
      setError('Зображення ще не готове до обрізання. Спробуйте ще раз.')
      return
    }
    try {
      const canvas = document.createElement('canvas')
      canvas.width = BANNER_WIDTH
      canvas.height = BANNER_HEIGHT
      const context = canvas.getContext('2d')
      if (!context) throw new Error('Браузер не підтримує підготовку банера.')
      const crop = getProfileBannerCrop({
        imageWidth: image.naturalWidth,
        imageHeight: image.naturalHeight,
        outputWidth: BANNER_WIDTH,
        outputHeight: BANNER_HEIGHT,
        zoom,
        offsetX: offset.x / stage.clientWidth,
        offsetY: offset.y / stage.clientHeight,
      })
      context.drawImage(image, crop.left, crop.top, crop.width, crop.height)
      canvas.toBlob(blob => blob ? onApply(blob) : setError('Не вдалося сформувати банер. Спробуйте інший файл.'), 'image/jpeg', .92)
    } catch (cropError) {
      setError(cropError?.message || 'Не вдалося обрізати зображення.')
    }
  }

  return <div className="pf-crop-editor">
    <div ref={stageRef} className="pf-card-banner pf-card-banner-edit" tabIndex={0} role="application" aria-label="Область обрізання банера. Перетягуйте зображення або використовуйте стрілки клавіатури" onKeyDown={nudge} onPointerDown={beginDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}>
      <img ref={imageRef} src={previewURL} alt="Банер у межах остаточної області картки" style={imageStyle} onLoad={event => setImageSize({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })} />
      <span className="pf-crop-outline" aria-hidden="true" />
      {!imageSize && <span className="pf-crop-loading">Завантаження зображення…</span>}
    </div>
    <div className="pf-crop-controls">
      <label className="pf-zoom-control"><span>Масштаб</span><input type="range" min="1" max="3" step="0.05" value={zoom} aria-label="Масштаб банера" onChange={event => { const next = Number(event.target.value); setZoom(next); setOffset(value => clamp(value, next)) }} /></label>
      <div className="pf-crop-actions"><button type="button" className="pf-button pf-button-primary" onClick={apply}>Застосувати</button><button type="button" className="pf-button" onClick={onCancel}>Скасувати</button><button type="button" className="pf-text-button" onClick={onDelete}>{existingBanner ? 'Видалити' : 'Видалити вибір'}</button></div>
      <p className="pf-help">Перетягніть зображення або натискайте ← ↑ → ↓. Пунктир показує межі збереженого банера.</p>
      {error && <p className="pf-error" role="alert">{error}</p>}
    </div>
  </div>
}

function ProfileCard({ name, number, bannerURL, helmetDesign, teamName, cropFile, onApplyCrop, onCancelCrop, onDeleteCrop, onEditBanner }) {
  const hasBanner = Boolean(bannerURL)
  return <article className="pf-profile-card" aria-label="Картка профілю">
    {cropFile ? <BannerCropper key={cropFile.name + cropFile.size + cropFile.lastModified} file={cropFile} existingBanner={hasBanner} onApply={onApplyCrop} onCancel={onCancelCrop} onDelete={onDeleteCrop} /> : <div className={`pf-card-banner${hasBanner ? ' has-banner' : ' is-empty'}`}>
      {hasBanner && <img src={bannerURL} alt="Збережений банер профілю" />}
      {!hasBanner && <span className="pf-empty-banner">Банер не додано</span>}
      {onEditBanner && <button className="pf-banner-edit" type="button" onClick={onEditBanner}>{hasBanner ? 'Змінити банер' : 'Додати банер'}</button>}
    </div>}
    <div className="pf-card-body">
      <div className="pf-card-helmet">
        {helmetDesign ? <HelmetDesignPreview design={helmetDesign} userName={name} number={number} teamName={teamName} /> : <span>Шолом ще не налаштовано</span>}
      </div>
      <div className="pf-card-identity"><h2>{name.trim() || 'Ім’я'}</h2><p>{number ? `№${number}` : 'Номер'}</p>{teamName && <small>{teamName}</small>}</div>
    </div>
  </article>
}

async function validateBannerFile(file) {
  if (!file) return 'Файл не вибрано.'
  if (!ALLOWED_BANNER_TYPES.has(file.type)) return 'Оберіть JPEG, PNG або WebP.'
  if (!file.size) return 'Файл порожній.'
  if (file.size > MAX_BANNER_BYTES) return 'Максимальний розмір файлу — 8 МБ.'
  try {
    let width
    let height
    if ('createImageBitmap' in globalThis) {
      const bitmap = await createImageBitmap(file)
      width = bitmap.width
      height = bitmap.height
      bitmap.close?.()
    } else {
      const url = URL.createObjectURL(file)
      try {
        const image = new Image()
        image.src = url
        await image.decode()
        width = image.naturalWidth
        height = image.naturalHeight
      } finally { URL.revokeObjectURL(url) }
    }
    if (!width || !height || width > 12000 || height > 12000) return 'Зображення має некоректний або надто великий розмір.'
    return ''
  } catch {
    return 'Не вдалося декодувати файл. Перевірте його або оберіть інше зображення.'
  }
}

function teamNameFor(user, state) {
  if (!user.seasonTeamId) return ''
  if (user.seasonTeamId === 'local-team') return state.localTeam?.name || ''
  return getTeamById(user.seasonTeamId)?.name || ''
}

function ProfileEditor({ state, update, teamName, onBack }) {
  const [name, setName] = useState(state.user.name || '')
  const [number, setNumber] = useState(state.user.number ? String(state.user.number) : '')
  const [banner, setBanner] = useState(null)
  const [cropFile, setCropFile] = useState(null)
  const [historyChoice, setHistoryChoice] = useState(null)
  const [legacyPlayerId, setLegacyPlayerId] = useState(null)
  const [legacyLinkStatus, setLegacyLinkStatus] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef(null)
  const bannerURL = useLocalObjectURL(banner)
  const numberStatus = checkProfileNumber(number, PROFILE_NUMBER_ROSTER)
  const selectedLegacy = LEGACY_PLAYERS.find(player => player.id === legacyPlayerId)

  useEffect(() => {
    let active = true
    profileRepository.loadProfile().then(({ profile, banner: savedBanner }) => {
      if (!active) return
      if (profile) {
        setName(profile.name || '')
        setNumber(profile.number ? String(profile.number) : '')
        setHistoryChoice(profile.historyChoice ?? null)
        setLegacyPlayerId(profile.legacyPlayerId || null)
        setLegacyLinkStatus(profile.legacyLinkStatus || '')
        update(current => ({ ...current, user: { ...current.user, name: profile.name || '', number: profile.number || '', seasonTeamId: profile.seasonTeamId || current.user.seasonTeamId || null }, historyChoice: profile.historyChoice ?? null, legacyPlayerId: profile.legacyPlayerId || null }))
      }
      if (savedBanner instanceof Blob) setBanner(savedBanner)
    }).catch(storageError => { if (active) setError(storageError?.message || 'Не вдалося прочитати локальний профіль.') }).finally(() => { if (active) setLoading(false) })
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
    setCropFile(file)
  }
  async function requestLink() {
    if (!selectedLegacy) return
    try {
      const request = await profileRepository.requestLegacyLink({ playerId: selectedLegacy.id, playerName: selectedLegacy.name })
      setLegacyLinkStatus(request.status)
      setError('')
    } catch (requestError) { setError(requestError?.message || 'Не вдалося підготувати заявку.') }
  }
  async function save(event) {
    event.preventDefault()
    setError('')
    const cleanName = name.trim()
    const checkedNumber = checkProfileNumber(number, PROFILE_NUMBER_ROSTER)
    if (!cleanName) { setError('Вкажіть ім’я.'); return }
    if (!checkedNumber.valid) { setError(checkedNumber.reason); return }
    if (historyChoice === true && !legacyPlayerId) { setError('Оберіть профіль, якщо потрібна заявка на перевірку.'); return }
    if (historyChoice === true && legacyPlayerId && legacyLinkStatus !== 'pending-local-only') { setError('Спершу сформуйте локальну заявку на підтвердження.'); return }
    setSaving(true)
    const profile = {
      name: cleanName,
      number: checkedNumber.normalized,
      historyChoice,
      legacyPlayerId: historyChoice === true ? legacyPlayerId : null,
      legacyLinkStatus: historyChoice === true ? legacyLinkStatus : '',
      seasonTeamId: state.user.seasonTeamId || null,
      bannerCrop: banner ? { width: BANNER_WIDTH, height: BANNER_HEIGHT, mimeType: banner.type, ratio: `${BANNER_WIDTH}:${BANNER_HEIGHT}` } : null,
      schemaVersion: 1,
    }
    try {
      await profileRepository.saveProfile(profile, banner)
      update(current => ({ ...current, user: { ...current.user, name: cleanName, number: checkedNumber.normalized }, historyChoice, legacyPlayerId: profile.legacyPlayerId, stage: state.profileReturnStage === 'league-profile' ? 'league-profile' : 'profile-ready', section: state.profileReturnStage === 'league-profile' ? 'profile' : 'race' }))
    } catch (storageError) { setError(storageError?.message || 'Не вдалося зберегти профіль. Попередні дані залишилися без змін.') }
    finally { setSaving(false) }
  }

  if (loading && !error) return <div className="pf-loading" role="status">Завантаження профілю…</div>
  return <section className="pf-editor" aria-labelledby="pf-editor-title">
    <header className="pf-page-heading"><BrandMark /><div><p>Сезон 2027</p><h1 id="pf-editor-title">Створення профілю</h1></div>{onBack && <button type="button" className="pf-back-link" onClick={onBack}>← Назад</button>}</header>
    <div className="pf-editor-layout">
      <form className="pf-form" id={PROFILE_FORM_ID} onSubmit={save} noValidate>
        <label className="pf-field">Ім’я<input value={name} maxLength={48} autoComplete="nickname" onChange={event => { setName(event.target.value); setError('') }} placeholder="Ваше ім’я" aria-required="true" /></label>
        <div className="pf-number-row"><label className="pf-field pf-number-field">Номер<input type="text" inputMode="numeric" pattern="[0-9]*" value={number} onChange={event => { setNumber(event.target.value); setError('') }} placeholder="Номер" aria-invalid={Boolean(number) && !numberStatus.valid} aria-describedby="pf-number-note" /></label><button type="button" className="pf-button pf-random-button" onClick={() => { const candidate = chooseFreeProfileNumber(PROFILE_NUMBER_ROSTER); if (candidate === null) setError('Вільних номерів у демо не залишилося.'); else { setNumber(String(candidate)); setError('') } }}>Випадковий</button></div>
        <p id="pf-number-note" className={`pf-help pf-number-status${number ? (numberStatus.valid ? ' is-valid' : ' is-invalid') : ''}`} aria-live="polite">{number ? numberStatus.reason : 'Тимчасове правило демо: №2–99, крім 17. Номер не резервується для інших людей.'}</p>
        <div className="pf-banner-field"><div className="pf-field-title"><span>Банер</span><span>Необов’язково</span></div><input ref={inputRef} className="pf-file-input" type="file" accept="image/jpeg,image/png,image/webp" aria-label="Вибрати JPEG, PNG або WebP банер" onChange={event => { const file = event.target.files?.[0]; selectBanner(file); event.target.value = '' }} /><button type="button" className="pf-button pf-file-button" onClick={() => inputRef.current?.click()}>{banner ? 'Замінити банер' : 'Додати банер'}</button><p className="pf-help">JPEG, PNG або WebP · до 8 МБ.</p></div>
        <fieldset className="pf-history"><legend>Ви вже грали в Лізі Прогнозистів?</legend><div className="pf-choice-row"><button type="button" className={`pf-choice${historyChoice === true ? ' is-selected' : ''}`} aria-pressed={historyChoice === true} onClick={() => { setHistoryChoice(true); setLegacyLinkStatus('') }}>Так</button><button type="button" className={`pf-choice${historyChoice === false ? ' is-selected' : ''}`} aria-pressed={historyChoice === false} onClick={() => { setHistoryChoice(false); setLegacyPlayerId(null); setLegacyLinkStatus('') }}>Ні</button></div>
          {historyChoice === true && <div className="pf-history-list"><p className="pf-help">Список демонстраційний. Вибір лише готує заявку; він не відкриває й не прив’язує чужий акаунт.</p>{LEGACY_PLAYERS.map(player => <button type="button" key={player.id} className={`pf-history-player${legacyPlayerId === player.id ? ' is-selected' : ''}`} aria-pressed={legacyPlayerId === player.id} onClick={() => { setLegacyPlayerId(player.id); setLegacyLinkStatus('') }}><span>{player.name}</span><span>{player.team}</span></button>)}{selectedLegacy && <><button type="button" className="pf-button" onClick={requestLink}>Сформувати заявку на перевірку</button>{legacyLinkStatus && <p className="pf-link-notice" role="status">Заявку збережено лише локально. Профіль не прив’язаний, серверної перевірки немає.</p>}</>}</div>}
        </fieldset>
        <details className="pf-local-note"><summary>Про демонстраційний режим</summary><p>Вхід і перевірка номера не є серверними функціями. Профіль та банер зберігаються локально у цьому браузері; production і бали не змінюються.</p></details>
      </form>
      <aside className="pf-live-preview"><h2>Попередній перегляд</h2><ProfileCard name={name} number={number} bannerURL={bannerURL} helmetDesign={state.user.helmetDesign} teamName={teamName} cropFile={cropFile} onApplyCrop={blob => { setBanner(blob); setCropFile(null); setError('') }} onCancelCrop={() => setCropFile(null)} onDeleteCrop={() => { setBanner(null); setCropFile(null); setError('') }} onEditBanner={() => inputRef.current?.click()} />{banner && !cropFile && <button className="pf-text-button pf-delete-banner" type="button" onClick={() => setBanner(null)}>Видалити банер</button>}</aside>
      <div className="pf-form-action">{error && <p className="pf-error" role="alert">{error}</p>}<button type="submit" form={PROFILE_FORM_ID} className="pf-button pf-button-primary pf-save-button" disabled={saving || loading || Boolean(cropFile)}>{saving ? 'Збереження…' : 'Зберегти профіль'}</button></div>
    </div>
  </section>
}

function ReadyProfile({ state, onEdit, onEnterLeague, onCustomize, teamName }) {
  const [profile, setProfile] = useState({ name: state.user.name || '', number: state.user.number || '', seasonTeamId: state.user.seasonTeamId || null })
  const [banner, setBanner] = useState(null)
  const [error, setError] = useState('')
  const bannerURL = useLocalObjectURL(banner)
  useEffect(() => {
    let active = true
    profileRepository.loadProfile().then(record => {
      if (!active) return
      if (record.profile) setProfile({ name: record.profile.name || '', number: record.profile.number || '', seasonTeamId: record.profile.seasonTeamId || state.user.seasonTeamId || null })
      if (record.banner instanceof Blob) setBanner(record.banner)
    }).catch(storageError => { if (active) setError(storageError?.message || 'Не вдалося прочитати збережений профіль.') })
    return () => { active = false }
  }, [])
  return <section className="pf-ready" aria-labelledby="pf-ready-title">
    <header className="pf-page-heading"><BrandMark /><div><p>Сезон 2027</p><h1 id="pf-ready-title">Профіль</h1></div></header>
    {error && <p className="pf-error" role="alert">{error}</p>}
    <ProfileCard name={profile.name} number={profile.number} bannerURL={bannerURL} helmetDesign={state.user.helmetDesign} teamName={teamName} />
    <div className="pf-ready-actions"><button className="pf-button" onClick={onEdit}>Редагувати профіль</button>{onCustomize && <button className="pf-button" onClick={onCustomize}>Дизайн шолома</button>}<button className="pf-button pf-button-primary" onClick={onEnterLeague}>До прогнозу</button></div>
  </section>
}

export default function ProfileFlow({ mode, state, update, onLogin, onEdit, onBack, onEnterLeague, onCustomize }) {
  const teamName = teamNameFor(state.user, state)
  return <div className="profile-flow">
    {mode === 'login' && <LoginScreen onLogin={onLogin} />}
    {mode === 'edit' && <ProfileEditor state={state} update={update} teamName={teamName} onBack={onBack} />}
    {mode === 'ready' && <ReadyProfile state={state} onEdit={onEdit} onEnterLeague={onEnterLeague} onCustomize={onCustomize} teamName={teamName} />}
  </div>
}

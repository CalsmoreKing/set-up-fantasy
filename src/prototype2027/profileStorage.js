const DATABASE_NAME = 'set-up-fantasy-profile-demo'
const DATABASE_VERSION = 1
const PROFILE_KEY = 'current-profile'
const BANNER_KEY = 'profile-banner'
const HELMET_DESIGN_KEY = 'helmet-design'
const HELMET_CREST_KEY = 'helmet-crest'

function openDatabase() {
  if (!globalThis.indexedDB) return Promise.reject(new Error('У цьому браузері недоступне локальне сховище IndexedDB.'))
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION)
    request.onupgradeneeded = () => {
      const database = request.result
      if (!database.objectStoreNames.contains('profiles')) database.createObjectStore('profiles', { keyPath: 'id' })
      if (!database.objectStoreNames.contains('assets')) database.createObjectStore('assets', { keyPath: 'id' })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error || new Error('Не вдалося відкрити IndexedDB.'))
  })
}

export async function loadProfileRecord() {
  const database = await openDatabase()
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(['profiles', 'assets'], 'readonly')
      const profileRequest = transaction.objectStore('profiles').get(PROFILE_KEY)
      const bannerRequest = transaction.objectStore('assets').get(BANNER_KEY)
      transaction.oncomplete = () => resolve({ profile: profileRequest.result?.profile || null, banner: bannerRequest.result?.blob || null })
      transaction.onerror = () => reject(transaction.error || new Error('Не вдалося прочитати профіль.'))
      transaction.onabort = () => reject(transaction.error || new Error('Читання профілю перервано.'))
    })
  } finally {
    database.close()
  }
}

export async function saveProfileRecord(profile, banner) {
  const database = await openDatabase()
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(['profiles', 'assets'], 'readwrite')
      transaction.objectStore('profiles').put({ id: PROFILE_KEY, profile, updatedAt: new Date().toISOString() })
      const assets = transaction.objectStore('assets')
      if (banner instanceof Blob) assets.put({ id: BANNER_KEY, blob: banner, type: banner.type })
      else assets.delete(BANNER_KEY)
      transaction.oncomplete = resolve
      transaction.onerror = () => reject(transaction.error || new Error('Не вдалося зберегти профіль.'))
      transaction.onabort = () => reject(transaction.error || new Error('Збереження профілю перервано.'))
    })
  } finally {
    database.close()
  }
}

export async function clearProfileRecord() {
  const database = await openDatabase()
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(['profiles', 'assets'], 'readwrite')
      transaction.objectStore('profiles').delete(PROFILE_KEY)
      const assets = transaction.objectStore('assets')
      assets.delete(BANNER_KEY)
      assets.delete(HELMET_DESIGN_KEY)
      assets.delete(HELMET_CREST_KEY)
      transaction.oncomplete = resolve
      transaction.onerror = () => reject(transaction.error || new Error('Не вдалося очистити локальний профіль.'))
      transaction.onabort = () => reject(transaction.error || new Error('Очищення профілю перервано.'))
    })
  } finally {
    database.close()
  }
}

export async function loadHelmetStudio() {
  const database = await openDatabase()
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction('assets', 'readonly')
      const assets = transaction.objectStore('assets')
      const designRequest = assets.get(HELMET_DESIGN_KEY)
      const crestRequest = assets.get(HELMET_CREST_KEY)
      transaction.oncomplete = () => resolve({ design: designRequest.result?.design || null, crest: crestRequest.result?.blob || null })
      transaction.onerror = () => reject(transaction.error || new Error('Не вдалося прочитати локальний дизайн шолома.'))
      transaction.onabort = () => reject(transaction.error || new Error('Читання дизайну шолома перервано.'))
    })
  } finally {
    database.close()
  }
}

export async function saveHelmetStudio(design, crest) {
  const database = await openDatabase()
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction('assets', 'readwrite')
      const assets = transaction.objectStore('assets')
      assets.put({ id: HELMET_DESIGN_KEY, design, updatedAt: new Date().toISOString() })
      if (crest instanceof Blob) assets.put({ id: HELMET_CREST_KEY, blob: crest, type: crest.type })
      else assets.delete(HELMET_CREST_KEY)
      transaction.oncomplete = resolve
      transaction.onerror = () => reject(transaction.error || new Error('Не вдалося зберегти дизайн шолома.'))
      transaction.onabort = () => reject(transaction.error || new Error('Збереження дизайну шолома перервано.'))
    })
  } finally {
    database.close()
  }
}

import { loadProfileRecord, saveProfileRecord, loadHelmetStudio, saveHelmetStudio } from './profileStorage.js'

/**
 * Boundary for future server adapters.
 * Profile: { name, number, historyChoice, legacyPlayerId, legacyLinkStatus,
 *            seasonTeamId, bannerCrop, schemaVersion }
 * Banner: private blob/object key plus validated MIME, dimensions and crop metadata.
 * Helmet: { templateId, templateVersion, parameters } plus optional crest asset reference.
 * Seasonal team: an explicit season-scoped membership identifier; never inferred from scores.
 * A future adapter must bind requests to authenticated player IDs and must not touch points,
 * forecasts, historical results, or private roster fields.
 */
export const PROFILE_DATA_CONTRACT = Object.freeze({
  version: 1,
  profile: ['name', 'number', 'historyChoice', 'legacyPlayerId', 'legacyLinkStatus', 'seasonTeamId', 'bannerCrop', 'schemaVersion'],
  banner: ['blobOrPrivateObjectKey', 'mimeType', 'width', 'height', 'crop'],
  helmet: ['templateId', 'templateVersion', 'parameters', 'crestBlobOrPrivateObjectKey'],
  seasonTeam: ['seasonId', 'teamId', 'membershipStatus'],
  writeBoundary: 'profile-only; never scores, forecasts, ballots, private roster data, or historical results',
})

export function createLocalProfileRepository(storage = {}) {
  const load = storage.loadProfileRecord || loadProfileRecord
  const save = storage.saveProfileRecord || saveProfileRecord
  const loadHelmet = storage.loadHelmetStudio || loadHelmetStudio
  const saveHelmet = storage.saveHelmetStudio || saveHelmetStudio
  return Object.freeze({
    kind: 'local-indexeddb',
    async loadProfile() { return load() },
    async saveProfile(profile, banner) { return save({ ...profile, schemaVersion: 1 }, banner) },
    async loadHelmet() { return loadHelmet() },
    async saveHelmet(design, crest) { return saveHelmet(design, crest) },
    async requestLegacyLink({ playerId, playerName }) {
      if (!playerId) throw new TypeError('Для заявки потрібен вибраний історичний профіль.')
      return { status: 'pending-local-only', playerId, playerName, submittedAt: new Date().toISOString(), serverVerified: false }
    },
  })
}

export const profileRepository = createLocalProfileRepository()

import test from 'node:test'
import assert from 'node:assert/strict'
import { createLocalProfileRepository, PROFILE_DATA_CONTRACT } from './profileRepository.js'

test('local profile repository exposes the forward contract without calling a server', async () => {
  const calls = []
  const repository = createLocalProfileRepository({
    loadProfileRecord: async () => ({ profile: { name: 'Тест', number: '22' }, banner: null }),
    saveProfileRecord: async (profile, banner) => calls.push({ profile, banner }),
    loadHelmetStudio: async () => ({ design: { templateVersion: 'f1-shell-mit-v1' }, crest: null }),
    saveHelmetStudio: async (design, crest) => calls.push({ design, crest }),
  })

  assert.equal(repository.kind, 'local-indexeddb')
  assert.deepEqual(await repository.loadProfile(), { profile: { name: 'Тест', number: '22' }, banner: null })
  await repository.saveProfile({ name: 'Тест', number: '22' }, null)
  await repository.saveHelmet({ templateId: 'f1-helmet-svg-mit', templateVersion: 'f1-shell-mit-v1' }, null)
  const request = await repository.requestLegacyLink({ playerId: 'legacy-1', playerName: 'Історичний профіль' })

  assert.equal(calls[0].profile.schemaVersion, 1)
  assert.equal(request.status, 'pending-local-only')
  assert.equal(request.serverVerified, false)
  assert.match(PROFILE_DATA_CONTRACT.writeBoundary, /never scores/)
})

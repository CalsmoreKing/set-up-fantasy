import test from 'node:test'
import assert from 'node:assert/strict'
import { DEMO_NOTIFICATIONS } from './notificationData.js'

const EXPECTED_CATEGORIES = ['admin', 'forecast', 'profile', 'team', 'transfer']

test('notification examples cover requested categories without duplicate IDs or real recipient identities', () => {
  assert.deepEqual([...new Set(DEMO_NOTIFICATIONS.map(item => item.category))].sort(), EXPECTED_CATEGORIES)
  assert.equal(new Set(DEMO_NOTIFICATIONS.map(item => item.id)).size, DEMO_NOTIFICATIONS.length)
  assert.ok(DEMO_NOTIFICATIONS.every(item => item.time === 'ПРИКЛАД'))
  assert.ok(DEMO_NOTIFICATIONS.every(item => !('recipient' in item) && !('email' in item) && !('playerId' in item)))
})

test('notification CTA routes are local demo destinations and do not carry an action payload', () => {
  assert.ok(DEMO_NOTIFICATIONS.every(item => typeof item.section === 'string' && typeof item.stage === 'string'))
  assert.ok(DEMO_NOTIFICATIONS.every(item => !('mutation' in item) && !('requestId' in item) && !('actionPayload' in item)))
})

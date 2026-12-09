import test from 'node:test'
import assert from 'node:assert/strict'
import { checkProfileNumber, chooseFreeProfileNumber, getProfileBannerCrop } from './profileModel.js'

const roster = [
  { id: 'self', name: 'Ви', number: 27, isSelf: true },
  { id: 'old-33', name: 'Северин Лін', number: 33, team: 'Orion Works' },
  { id: 'old-41', name: 'Яр Тереш', number: 41, team: 'Honda' },
]

test('profile numbers accept the temporary 2–99 range except 17', () => {
  for (const value of ['2', '8', '99']) assert.equal(checkProfileNumber(value, roster).valid, true)
  for (const value of ['', '0', '1', '17', '100', '-2', '2.5', '3e1', 'abc', '+2', '02']) assert.equal(checkProfileNumber(value, roster).valid, false, String(value))
})

test('occupied numbers show the exact demo owner and can be excluded for a link request', () => {
  const occupied = checkProfileNumber('33', roster)
  assert.equal(occupied.valid, false)
  assert.equal(occupied.reason, '№33 зайнятий — Северин Лін, Orion Works.')
  assert.equal(checkProfileNumber('33', roster, 'old-33').valid, true)
})

test('randomizer only returns free valid numbers and safely reports no free choices', () => {
  const chosen = chooseFreeProfileNumber(roster, null, () => 0)
  assert.equal(chosen, 2)
  assert.equal(checkProfileNumber(chosen, roster).valid, true)
  const allTaken = Array.from({ length: 97 }, (_, index) => {
    const number = index + 2 + (index >= 15 ? 1 : 0)
    return { id: `player-${number}`, name: `Player ${number}`, number }
  })
  assert.equal(chooseFreeProfileNumber(allTaken), null)
})

test('banner crop uses fixed 16:9 cover, supports zoom and bounded normalized pan inputs', () => {
  const crop = getProfileBannerCrop({ imageWidth: 1000, imageHeight: 1000, outputWidth: 1200, outputHeight: 675 })
  assert.equal(crop.width, 1200)
  assert.equal(crop.height, 1200)
  assert.equal(crop.top, -262.5)
  const zoomed = getProfileBannerCrop({ imageWidth: 1600, imageHeight: 900, zoom: 2, offsetX: .1 })
  assert.equal(zoomed.width, 2400)
  assert.equal(zoomed.height, 1350)
  assert.equal(zoomed.left, -480)
  assert.throws(() => getProfileBannerCrop({ imageWidth: 0, imageHeight: 10 }), TypeError)
})

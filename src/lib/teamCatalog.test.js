import test from 'node:test'
import assert from 'node:assert/strict'
import { TEAM_BRAND_CATALOG, findCatalogAliasCollisions, normalizeCatalogName, resolveCatalogName } from './teamCatalog.js'

test('catalog matches known aliases independent of case and diacritics', () => {
  assert.equal(resolveCatalogName('réD bUll RACING').entry.id, 'red-bull-racing')
  assert.equal(resolveCatalogName('Honda Racing F1 Team').entry.canonical_brand_id, 'honda')
  assert.equal(resolveCatalogName('Lotus F1 Team').entry.canonical_brand_id, 'lotus')
})

test('Red Bull and Red Bull Racing stay distinct, and an ambiguous lineage alias is never guessed', () => {
  assert.equal(resolveCatalogName('Red Bull').entry.id, 'red-bull-brand')
  assert.equal(resolveCatalogName('Red Bull Racing').entry.id, 'red-bull-racing')
  assert.equal(resolveCatalogName('Renault F1 Team').status, 'ambiguous')
  assert.equal(resolveCatalogName('Imaginary Racing').status, 'not-found')
})

test('catalog aliases contain no invisible duplicate spellings within one canonical brand', () => {
  assert.ok(TEAM_BRAND_CATALOG.entries.every(entry => [entry.name, ...entry.aliases].every(name => normalizeCatalogName(name))))
  const collisions = findCatalogAliasCollisions()
  assert.deepEqual(collisions.map(row => row.normalized), ['renault f1 team'])
})

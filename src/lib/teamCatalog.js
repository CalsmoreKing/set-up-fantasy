import catalog from '../data/team-catalog-2027.json' with { type: 'json' }

export const TEAM_BRAND_CATALOG = catalog

export function normalizeCatalogName(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('uk')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ')
}

export function resolveCatalogName(value) {
  const normalized = normalizeCatalogName(value)
  if (!normalized) return { status: 'not-found', matches: [] }
  const matches = catalog.entries.filter(entry =>
    [entry.name, ...entry.aliases].some(name => normalizeCatalogName(name) === normalized),
  )
  const canonicalBrands = new Set(matches.map(entry => entry.canonical_brand_id))
  if (!matches.length) return { status: 'not-found', matches }
  if (canonicalBrands.size > 1) return { status: 'ambiguous', matches }
  return { status: 'matched', entry: matches[0], matches }
}

export function findCatalogAliasCollisions(entries = catalog.entries) {
  const aliases = new Map()
  for (const entry of entries) {
    for (const alias of [entry.name, ...entry.aliases]) {
      const key = normalizeCatalogName(alias)
      const matches = aliases.get(key) || []
      matches.push(entry)
      aliases.set(key, matches)
    }
  }
  return [...aliases.entries()]
    .filter(([, matches]) => new Set(matches.map(entry => entry.canonical_brand_id)).size > 1)
    .map(([normalized, matches]) => ({ normalized, matches }))
}

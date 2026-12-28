export type Located = { state: string; city: string; area?: string | null }
export type LocationFilter = { state: string; city: string; area: string }

/** Admin-typed places vary in case and spacing; compare them as one value. */
const norm = (s?: string | null) => (s ?? '').trim().replace(/\s+/g, ' ').toLowerCase()

/** True when the item is in every place the filter names. Blank filters match all. */
export function matchesLocation(item: Located, f: LocationFilter): boolean {
  return (['state', 'city', 'area'] as const).every((k) => !norm(f[k]) || norm(item[k]) === norm(f[k]))
}

function distinct(values: (string | null | undefined)[]): string[] {
  const seen = new Map<string, string>()
  for (const v of values) {
    const key = norm(v)
    if (key && !seen.has(key)) seen.set(key, v!.trim().replace(/\s+/g, ' '))
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b))
}

/** Dropdown options: cities narrow to the chosen state, areas to the state and city. */
export function locationOptions(items: Located[], f: LocationFilter) {
  return {
    states: distinct(items.map((i) => i.state)),
    cities: distinct(items.filter((i) => matchesLocation(i, { state: f.state, city: '', area: '' })).map((i) => i.city)),
    areas: distinct(items.filter((i) => matchesLocation(i, { state: f.state, city: f.city, area: '' })).map((i) => i.area)),
  }
}

/** Applies a change and clears any narrower choice that no longer exists under it. */
export function changeLocation(items: Located[], f: LocationFilter, patch: Partial<LocationFilter>): LocationFilter {
  const next = { ...f, ...patch }
  const has = (list: string[], v: string) => list.some((x) => norm(x) === norm(v))
  if (next.city && !has(locationOptions(items, next).cities, next.city)) next.city = ''
  if (next.area && !has(locationOptions(items, next).areas, next.area)) next.area = ''
  return next
}

/** Words people wrap around a place name: "universities in Punjab". */
const FILLER = new Set(['university', 'universities', 'college', 'colleges', 'institute', 'institutes', 'in', 'of', 'at', 'near', 'the', 'state', 'city'])

/** The meaningful words of a search. Falls back to every word when all are filler. */
export function searchTokens(q: string): string[] {
  const words = norm(q).split(/[\s,]+/).filter(Boolean)
  const kept = words.filter((w) => !FILLER.has(w))
  return kept.length ? kept : words
}

/** Every meaningful word appears in some field, so "Mohali Punjab" matches city + state. */
export function matchesSearch(fields: (string | null | undefined)[], q: string): boolean {
  const values = fields.map(norm)
  return searchTokens(q).every((w) => values.some((v) => v.includes(w)))
}

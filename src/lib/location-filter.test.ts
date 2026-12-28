import { describe, expect, it } from 'vitest'
import { changeLocation, locationOptions, matchesLocation } from './location-filter'

const items = [
  { state: 'Punjab', city: 'Mohali', area: 'Sector 70' },
  { state: 'punjab ', city: 'Ludhiana', area: null },
  { state: 'Haryana', city: 'Karnal', area: 'Model Town' },
  { state: '', city: 'Pune', area: '' },
]
const none = { state: '', city: '', area: '' }

describe('location filter', () => {
  it('merges spelling variants and drops blanks', () => {
    expect(locationOptions(items, none).states).toEqual(['Haryana', 'Punjab'])
    expect(locationOptions(items, none).areas).toEqual(['Model Town', 'Sector 70'])
  })
  it('narrows cities by state and areas by city', () => {
    const o = locationOptions(items, { ...none, state: 'Punjab', city: 'Ludhiana' })
    expect(o.cities).toEqual(['Ludhiana', 'Mohali'])
    expect(o.areas).toEqual([])
  })
  it('matches on every chosen level', () => {
    expect(items.filter((i) => matchesLocation(i, { ...none, state: 'Punjab' }))).toHaveLength(2)
    expect(items.filter((i) => matchesLocation(i, { state: 'Punjab', city: 'Mohali', area: 'sector 70' }))).toHaveLength(1)
    expect(items.filter((i) => matchesLocation(i, none))).toHaveLength(4)
  })
  it('clears a city and area that are not in the newly chosen state', () => {
    const f = { state: 'Punjab', city: 'Mohali', area: 'Sector 70' }
    expect(changeLocation(items, f, { state: 'Haryana' })).toEqual({ state: 'Haryana', city: '', area: '' })
    expect(changeLocation(items, { ...f, state: '' }, { state: 'Punjab' })).toEqual(f)
  })
})

import { describe, it, expect } from 'vitest'
import { safeNext } from '@/lib/safe-next'
import { requiredMarks } from '@/lib/test-marks'
import { upcomingIntakes, parseIntake } from '@/lib/intakes'
import { isPastDate, parseIST } from '@/lib/utils'

describe('safeNext', () => {
  it('keeps paths on this site', () => expect(safeNext('/apply/bba?x=1')).toBe('/apply/bba?x=1'))
  it.each(['https://evil.example', '//evil.example', '/\\evil.example', 'javascript:alert(1)', '/\t/evil.example', '', null])(
    'rejects %j',
    (next) => expect(new URL(safeNext(next) ?? '/', 'https://site.test').host).toBe('site.test'),
  )
})

describe('requiredMarks', () => {
  it('never asks for more marks than the questions carry', () => {
    expect(requiredMarks({ totalMarks: 100, passMarks: 40 }, 5)).toBeLessThanOrEqual(5)
    expect(requiredMarks({ totalMarks: 10, passMarks: 4 }, 10)).toBe(4)
  })
})

describe('intakes', () => {
  it('offers only intakes still ahead, rolling into the next year', () => {
    expect(upcomingIntakes(new Date(2026, 11, 28)).map((i) => i.value)).toEqual([
      'January 2027', 'April 2027', 'July 2027', 'October 2027',
    ])
    expect(upcomingIntakes(new Date(2026, 6, 5))[0].value).toBe('July 2026')
  })
  it('reads stored values back', () => {
    expect(parseIntake('July 2026')).toMatchObject({ key: 'jul', year: 2026 })
    expect(parseIntake('whenever')).toBeNull()
  })
})

describe('dates', () => {
  it.each(['2003-02-31', '2999-01-01', 'abc', '0001-01-01'])('refuses %s as a birth date', (d) =>
    expect(isPastDate(d)).toBe(false),
  )
  it('accepts a real one', () => expect(isPastDate('2003-02-28')).toBe(true))
  it('reads a typed class time as Indian time', () => {
    expect(parseIST('2026-12-30T18:00').toISOString()).toBe('2026-12-30T12:30:00.000Z')
    expect(parseIST('2026-12-30T18:00:00.000Z').toISOString()).toBe('2026-12-30T18:00:00.000Z')
  })
})

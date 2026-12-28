import { describe, it, expect, beforeEach, afterAll } from 'vitest'
import { prisma } from '@/lib/prisma'
import { searchAll } from '@/lib/search'
import { resetDb } from './setup/db'

beforeEach(async () => {
  await resetDb()
  const uni = (slug: string, name: string, city: string, state: string, partnerStatus = 'ACTIVE', area?: string) => ({
    slug, name, shortName: slug, about: '.', estYear: 2000, approvals: [], city, state, partnerStatus, area,
  })
  await prisma.university.createMany({
    data: [
      ...Array.from({ length: 15 }, (_, i) => uni(`p${i}`, `Institute ${i}`, i < 5 ? 'Mohali' : 'Ludhiana', 'Punjab')),
      uni('hidden', 'Hidden Institute', 'Mohali', 'Punjab', 'PROSPECT'),
      uni('named', 'Punjab Heritage', 'Shimla', 'Himachal Pradesh'),
      uni('nm', 'Harbour Institute', 'Navi Mumbai', 'Maharashtra', 'ACTIVE', 'Nerul'),
    ],
  })
})
afterAll(async () => {
  await resetDb()
  await prisma.$disconnect()
})

const slugs = async (q: string) => (await searchAll(q)).universities.map((u) => u.slug)

describe('searching universities by place', () => {
  it('lists every public university in a state, past the typeahead cap', async () => {
    const found = await slugs('punjab')
    expect(found.filter((s) => /^p\d+$/.test(s))).toHaveLength(15)
    expect(found).not.toContain('hidden')
  })
  it('understands cities, areas, partial names and natural phrasing', async () => {
    expect(await slugs('Mohali')).toHaveLength(5)
    expect(await slugs('universities in Mohali, Punjab')).toHaveLength(5)
    expect(await slugs('mumbai')).toEqual(['nm'])
    expect(await slugs('nerul')).toEqual(['nm'])
    expect((await searchAll('punj')).placeMatch).toBe(true)
  })
  it('keeps name searches short and not flagged as a place', async () => {
    const r = await searchAll('Institute')
    expect(r.universities).toHaveLength(3)
    expect(r.placeMatch).toBe(false)
  })
})

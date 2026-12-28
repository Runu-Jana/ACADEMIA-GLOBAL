import { describe, it, expect, beforeEach, afterAll } from 'vitest'
import { prisma } from '@/lib/prisma'
import { getHomeSlides } from '@/lib/home-slides'
import { markListingPaid, refundListing } from '@/lib/top-listing'
import { resetDb, makeScenario } from './setup/db'

beforeEach(resetDb)
afterAll(async () => {
  await resetDb()
  await prisma.$disconnect()
})

/** A university with a name we can recognise in the carousel. */
async function university(name: string, rating: number) {
  const { partner, student } = await makeScenario()
  await prisma.university.update({ where: { id: partner.id }, data: { name, rating } })
  return { id: partner.id, userId: student.id }
}
async function buy(u: { id: string; userId: string }, rank: number) {
  const b = await prisma.listingBooking.create({ data: { universityId: u.id, userId: u.userId, rank, amount: 1, days: 30 } })
  await markListingPaid(b.id)
  return b.id
}
const names = async () => (await getHomeSlides()).map((s) => s.name + (s.sponsored ? '*' : ''))

describe('home page carousel', () => {
  it('puts paid positions first in rank order, then the best rated', async () => {
    await university('Best', 5)
    await university('Good', 4)
    const second = await university('Second', 1)
    const first = await university('First', 2)
    await buy(second, 2)
    const booking = await buy(first, 1)
    expect(await names()).toEqual(['First*', 'Second*', 'Best', 'Good'])

    await refundListing(booking)
    expect(await names()).toEqual(['Second*', 'Best', 'Good', 'First'])
  })

  it('stops topping up once five positions are sold, and shows every paid one', async () => {
    await university('Unpaid', 5)
    for (let rank = 1; rank <= 6; rank++) await buy(await university(`P${rank}`, 1), rank)
    expect(await names()).toEqual(['P1*', 'P2*', 'P3*', 'P4*', 'P5*', 'P6*'])
  })

  it('shows artwork only for a paid position, and hides a university that is off the site', async () => {
    const u = await university('Art', 1)
    await prisma.listingBanner.create({ data: { universityId: u.id, status: 'APPROVED', image: new Uint8Array([1]) } })
    expect((await getHomeSlides())[0].bannerUrl).toBeNull()
    await buy(u, 1)
    expect((await getHomeSlides())[0].bannerUrl).toMatch(/^\/api\/listing-banners\//)
    await prisma.university.update({ where: { id: u.id }, data: { partnerStatus: 'IN_TALKS', listed: false } })
    expect(await names()).toEqual([])
  })
})

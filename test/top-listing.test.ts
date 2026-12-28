import { describe, it, expect, beforeEach, afterAll } from 'vitest'
import { prisma } from '@/lib/prisma'
import { bookingBlocker, getSlotBoard, getSponsoredRanks, markListingPaid, refundListing } from '@/lib/top-listing'
import { resetDb, makeScenario } from './setup/db'

beforeEach(resetDb)
afterAll(async () => {
  await resetDb()
  await prisma.$disconnect()
})

const DAY = 86_400_000
const book = (universityId: string, userId: string, rank = 1) =>
  prisma.listingBooking.create({ data: { universityId, userId, rank, amount: 50000, days: 30 } })

describe('paid top positions', () => {
  it('offers the default prices until an admin sets their own', async () => {
    expect((await getSlotBoard()).map((s) => s.price)).toEqual([50000, 30000, 20000])
    await prisma.listingSlot.create({ data: { rank: 1, price: 90000, days: 7 } })
    expect(await getSlotBoard()).toMatchObject([{ rank: 1, price: 90000, days: 7, availableFrom: null }])
  })

  it('shows nothing until payment is confirmed, and confirming twice changes nothing', async () => {
    const { student, partner } = await makeScenario()
    const b = await book(partner.id, student.id)
    expect((await getSponsoredRanks()).size).toBe(0)
    const first = await markListingPaid(b.id, 'pay_1')
    const second = await markListingPaid(b.id, 'pay_1')
    expect(second.endsAt).toEqual(first.endsAt)
    expect((await getSponsoredRanks()).get(partner.id)).toBe(1)
  })

  it('queues simultaneous payments for one position back to back', async () => {
    const a = await makeScenario()
    const b = await makeScenario()
    const x = await book(a.partner.id, a.student.id)
    const y = await book(b.partner.id, b.student.id)
    const [p, q] = (await Promise.all([markListingPaid(x.id), markListingPaid(y.id)])).sort(
      (m, n) => +m.startsAt! - +n.startsAt!,
    )
    expect(q.startsAt).toEqual(p.endsAt)
    expect(+q.endsAt! - +q.startsAt!).toBe(30 * DAY)
    expect((await getSponsoredRanks()).size).toBe(1)
  })

  it('blocks a second position, a second renewal and hidden universities', async () => {
    const { student, partner } = await makeScenario()
    expect(await bookingBlocker(partner.id, 1)).toBeNull()
    await markListingPaid((await book(partner.id, student.id)).id)
    expect(await bookingBlocker(partner.id, 2)).toMatch(/already have position 1/)
    expect(await bookingBlocker(partner.id, 1)).toBeNull()
    await markListingPaid((await book(partner.id, student.id)).id)
    expect(await bookingBlocker(partner.id, 1)).toMatch(/upcoming/)
    const hidden = await makeScenario({ partnerStatus: 'IN_TALKS' })
    expect(await bookingBlocker(hidden.partner.id, 2)).toMatch(/not live/)
  })

  it('takes a banner down when it is refunded or its term ends', async () => {
    const { student, partner } = await makeScenario()
    const b = await book(partner.id, student.id)
    await markListingPaid(b.id)
    await refundListing(b.id)
    await markListingPaid(b.id) // a late webhook must not revive it
    expect((await getSponsoredRanks()).size).toBe(0)
    const old = await book(partner.id, student.id)
    await markListingPaid(old.id)
    await prisma.listingBooking.update({ where: { id: old.id }, data: { endsAt: new Date(Date.now() - 1) } })
    expect((await getSponsoredRanks()).size).toBe(0)
  })
})

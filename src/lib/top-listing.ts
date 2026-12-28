import { prisma } from './prisma'
import { listedUniversityWhere } from './visibility'
import { notify } from './notifications'
import { formatDate } from './utils'

/**
 * Paid top positions: the home page carousel and the top of /universities.
 *
 * A partner buys a rank for a fixed number of days. Each rank shows one
 * university at a time: buying a rank that is taken queues the new booking to
 * start when the current one ends, so two owners paying at the same moment both
 * get their full term and nobody needs a refund. Money is in PAISE.
 */

export const MAX_SLOTS = 10
const DAY = 86_400_000

export interface Slot {
  rank: number
  price: number
  days: number
  active: boolean
}

/** Starting prices, used until an admin saves their own. */
const DEFAULT_SLOTS: Slot[] = [
  { rank: 1, price: 50000, days: 30, active: true },
  { rank: 2, price: 30000, days: 30, active: true },
  { rank: 3, price: 20000, days: 30, active: true },
]

/** Every configured slot, including switched-off ones (for the admin form). */
export async function getSlots(): Promise<Slot[]> {
  const rows = await prisma.listingSlot.findMany({
    orderBy: { rank: 'asc' },
    select: { rank: true, price: true, days: true, active: true },
  })
  return rows.length ? rows : DEFAULT_SLOTS
}

/** Slots on sale now, with the date a new booking would start (null = right away). */
export async function getSlotBoard() {
  const now = new Date()
  const [slots, booked] = await Promise.all([
    getSlots(),
    prisma.listingBooking.groupBy({
      by: ['rank'],
      where: { status: 'PAID', endsAt: { gt: now } },
      _max: { endsAt: true },
    }),
  ])
  const until = new Map(booked.map((b) => [b.rank, b._max.endsAt]))
  return slots.filter((s) => s.active).map((s) => ({ ...s, availableFrom: until.get(s.rank) ?? null }))
}

/** universityId → rank for the bookings showing right now. */
export async function getSponsoredRanks(): Promise<Map<string, number>> {
  const now = new Date()
  const rows = await prisma.listingBooking.findMany({
    where: { status: 'PAID', startsAt: { lte: now }, endsAt: { gt: now } },
    orderBy: [{ rank: 'asc' }, { startsAt: 'asc' }],
    select: { universityId: true, rank: true },
  })
  const ranks = new Map<string, number>()
  for (const r of rows) if (!ranks.has(r.universityId)) ranks.set(r.universityId, r.rank)
  return ranks
}

/**
 * Why this university can't buy this rank right now, or null when it can.
 * Renewing the same rank once ahead of time is fine; holding two ranks isn't,
 * because a university is only ever shown once.
 */
export async function bookingBlocker(universityId: string, rank: number): Promise<string | null> {
  const visible = await prisma.university.findFirst({
    where: { AND: [{ id: universityId }, listedUniversityWhere] },
    select: { id: true },
  })
  if (!visible) return 'Your university is not live on the site yet, so it cannot be promoted.'

  const now = new Date()
  const current = await prisma.listingBooking.findMany({
    where: { universityId, status: 'PAID', endsAt: { gt: now } },
    select: { rank: true, startsAt: true },
  })
  const other = current.find((b) => b.rank !== rank)
  if (other) return `You already have position ${other.rank} booked. You can choose another position once it ends.`
  if (current.some((b) => b.startsAt! > now)) return 'You already have an upcoming booking for this position.'
  return null
}

/**
 * Confirms a paid booking and fixes its dates. Idempotent: the browser's verify
 * call and the webhook can both report the same payment. The per-rank lock
 * stops two payments landing together from being given overlapping dates.
 */
export async function markListingPaid(bookingId: string, gatewayPaymentId?: string) {
  const { booking, confirmed } = await prisma.$transaction(async (tx) => {
    const found = await tx.listingBooking.findUniqueOrThrow({ where: { id: bookingId }, select: { rank: true } })
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(7301, ${found.rank}::int)`

    const row = await tx.listingBooking.findUniqueOrThrow({ where: { id: bookingId } })
    if (row.status !== 'PENDING') return { booking: row, confirmed: false }

    const now = new Date()
    const last = await tx.listingBooking.findFirst({
      where: { rank: row.rank, status: 'PAID', endsAt: { gt: now } },
      orderBy: { endsAt: 'desc' },
      select: { endsAt: true },
    })
    const startsAt = last?.endsAt ?? now
    const updated = await tx.listingBooking.update({
      where: { id: bookingId },
      data: {
        status: 'PAID',
        paidAt: now,
        startsAt,
        endsAt: new Date(startsAt.getTime() + row.days * DAY),
        gatewayPaymentId: gatewayPaymentId ?? null,
      },
    })
    return { booking: updated, confirmed: true }
  })

  if (confirmed) {
    await notify(
      booking.userId,
      {
        type: 'GENERAL',
        title: `Top position ${booking.rank} is booked`,
        body: `Your university is shown from ${formatDate(booking.startsAt!)} to ${formatDate(booking.endsAt!)}.`,
        url: '/partner/promote',
      },
      { email: false },
    )
  }
  return booking
}

/** Payment refunded — the banner comes down straight away. */
export async function refundListing(bookingId: string) {
  await prisma.listingBooking.update({ where: { id: bookingId }, data: { status: 'REFUNDED' } })
}

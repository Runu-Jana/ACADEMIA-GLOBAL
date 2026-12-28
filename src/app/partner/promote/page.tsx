import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { CheckCircle2, Trophy } from 'lucide-react'
import { prisma } from '@/lib/prisma'
import { requirePartner } from '@/lib/auth'
import { bookingBlocker, getSlotBoard } from '@/lib/top-listing'
import { getUniversityBanners } from '@/lib/listing-banner'
import { toRupees } from '@/lib/commission'
import { Badge } from '@/components/ui/badge'
import { PromoteButton } from '@/components/partner/promote-button'
import { BannerManager } from '@/components/partner/banner-manager'
import { formatDate, formatINR } from '@/lib/utils'

export const metadata: Metadata = { title: 'Top Listing' }
export const dynamic = 'force-dynamic'

export default async function PartnerPromotePage({ searchParams }: { searchParams: Promise<{ booked?: string }> }) {
  const user = await requirePartner('/partner/promote')
  if (!user.universityId) redirect('/partner')
  const universityId = user.universityId
  const { booked } = await searchParams

  const [board, bookings, banners] = await Promise.all([
    getSlotBoard(),
    prisma.listingBooking.findMany({
      where: { universityId, status: { in: ['PAID', 'REFUNDED'] } },
      orderBy: { paidAt: 'desc' },
      take: 20,
    }),
    getUniversityBanners(universityId),
  ])
  const blockers = await Promise.all(board.map((s) => bookingBlocker(universityId, s.rank)))
  const now = new Date()
  const state = (b: (typeof bookings)[number]) =>
    b.status === 'REFUNDED' ? ({ label: 'Refunded', tone: 'danger' } as const)
    : b.startsAt! > now ? ({ label: 'Upcoming', tone: 'warning' } as const)
    : b.endsAt! > now ? ({ label: 'Showing now', tone: 'success' } as const)
    : ({ label: 'Ended', tone: 'default' } as const)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-[28px]">Top listing</h1>
        <p className="mt-1 max-w-2xl text-[13.5px] text-muted-foreground">
          Show your university in the home page carousel and at the top of the Universities page. Position 1
          is the first slide. Pick a position and pay once; it is marked “Sponsored” and ends by itself, with no automatic renewal.
        </p>
      </div>

      {booked && (
        <p role="status" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-[13px] font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          Payment received. Your dates are listed below.
        </p>
      )}

      {board.length === 0 ? (
        <p className="card-base p-6 text-[13.5px] text-muted-foreground">No positions are on sale right now.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {board.map((s, i) => (
            <li key={s.rank} className="card-base flex flex-col p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-[14px] font-extrabold">
                  <Trophy className="h-4 w-4 text-amber-500" />
                  Position {s.rank}
                </span>
                <Badge tone={s.availableFrom ? 'warning' : 'success'}>{s.availableFrom ? 'Booked' : 'Available'}</Badge>
              </div>
              <p className="mt-3 font-display text-3xl font-extrabold tabular-nums">
                {formatINR(toRupees(s.price))}
                <span className="ml-1.5 text-[13px] font-semibold text-muted-foreground">for {s.days} days</span>
              </p>
              <p className="mb-4 mt-1.5 flex-1 text-[12.5px] text-muted-foreground">
                {s.availableFrom
                  ? `Booked until ${formatDate(s.availableFrom)}. If you book now, yours starts after that.`
                  : 'Starts as soon as you pay.'}
              </p>
              {blockers[i] ? (
                <p className="text-[12.5px] font-semibold text-muted-foreground">{blockers[i]}</p>
              ) : (
                <PromoteButton
                  rank={s.rank}
                  price={s.price}
                  days={s.days}
                  label={s.availableFrom ? `Book from ${formatDate(s.availableFrom)}` : 'Book now'}
                />
              )}
            </li>
          ))}
        </ul>
      )}

      <BannerManager banners={banners} />

      {bookings.length > 0 && (
        <section>
          <h2 className="mb-3 text-[15px] font-extrabold">Your bookings</h2>
          <ul className="card-base divide-y divide-border">
            {bookings.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-[13px]">
                <span className="font-bold">Position {b.rank}</span>
                <span className="text-muted-foreground">{formatDate(b.startsAt!)} – {formatDate(b.endsAt!)}</span>
                <span className="font-semibold tabular-nums">{formatINR(toRupees(b.amount))}</span>
                <Badge tone={state(b).tone}>{state(b).label}</Badge>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

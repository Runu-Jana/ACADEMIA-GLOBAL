import type { Metadata } from 'next'
import { prisma } from '@/lib/prisma'
import { requireAdmin } from '@/lib/auth'
import { getSlots, MAX_SLOTS } from '@/lib/top-listing'
import { getBannersForReview } from '@/lib/listing-banner'
import { toRupees } from '@/lib/commission'
import { PageHeader, TableWrap, DataTable, Thead, Tbody, Th, Td, TableEmpty } from '@/components/admin/admin-ui'
import { ListingSlotsForm } from '@/components/admin/listing-slots-form'
import { BannerReview } from '@/components/admin/banner-review'
import { Badge } from '@/components/ui/badge'
import { formatDate, formatINR } from '@/lib/utils'

export const metadata: Metadata = { title: 'Top Listings' }
export const dynamic = 'force-dynamic'

export default async function AdminTopListingsPage() {
  await requireAdmin()
  const [slots, bookings, collected, banners] = await Promise.all([
    getSlots(),
    prisma.listingBooking.findMany({
      where: { status: { in: ['PAID', 'REFUNDED'] } },
      orderBy: { paidAt: 'desc' },
      take: 100,
      include: { university: { select: { name: true } } },
    }),
    prisma.listingBooking.aggregate({ where: { status: 'PAID' }, _sum: { amount: true } }),
    getBannersForReview(),
  ])
  const now = new Date()

  return (
    <>
      <PageHeader
        title="Top Listings"
        sub={`Paid positions in the home page carousel (position 1 is the first slide) and at the top of the Universities page. Collected so far: ${formatINR(toRupees(collected._sum.amount ?? 0))}.`}
      />
      <BannerReview banners={banners} />
      <ListingSlotsForm
        max={MAX_SLOTS}
        initial={slots.map((s) => ({ price: String(toRupees(s.price)), days: String(s.days), active: s.active }))}
      />
      <div className="card-base overflow-hidden">
        <TableWrap>
          <DataTable>
            <Thead>
              <Th>University</Th>
              <Th>Position</Th>
              <Th>Shown</Th>
              <Th>Paid</Th>
              <Th>Status</Th>
            </Thead>
            <Tbody>
              {bookings.length === 0 && <TableEmpty colSpan={5}>No university has booked a top position yet.</TableEmpty>}
              {bookings.map((b) => (
                <tr key={b.id}>
                  <Td className="font-semibold">{b.university.name}</Td>
                  <Td>{b.rank}</Td>
                  <Td>{formatDate(b.startsAt!)} – {formatDate(b.endsAt!)}</Td>
                  <Td>{formatINR(toRupees(b.amount))}</Td>
                  <Td>
                    {b.status === 'REFUNDED' ? <Badge tone="danger">Refunded</Badge>
                      : b.startsAt! > now ? <Badge tone="warning">Upcoming</Badge>
                      : b.endsAt! > now ? <Badge tone="success">Showing now</Badge>
                      : <Badge>Ended</Badge>}
                  </Td>
                </tr>
              ))}
            </Tbody>
          </DataTable>
        </TableWrap>
      </div>
    </>
  )
}

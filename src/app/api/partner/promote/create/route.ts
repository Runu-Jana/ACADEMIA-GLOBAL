import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { bookingBlocker, getSlots, markListingPaid } from '@/lib/top-listing'
import { createRazorpayOrder, paymentsConfigured, razorpayKeyId } from '@/lib/payments/razorpay'
import { captureError } from '@/lib/observability'
import { requireActivePartnerApi } from '../../_lib/guard'

export const dynamic = 'force-dynamic'

// The price the partner was looking at, so a price change can't surprise them.
const schema = z.object({ rank: z.number().int().min(1), price: z.number().int().min(1), days: z.number().int().min(1) })

/** Opens a PENDING booking and a Razorpay order. Dates are only set once payment is confirmed. */
export async function POST(req: Request) {
  const { user, universityId, response } = await requireActivePartnerApi()
  if (!user) return response

  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  const { rank, price, days } = parsed.data

  const slot = (await getSlots()).find((s) => s.rank === rank && s.active)
  if (!slot) return NextResponse.json({ error: 'That position is no longer on sale.' }, { status: 400 })
  if (slot.price !== price || slot.days !== days) {
    return NextResponse.json(
      { error: 'The price of this position has just changed. Refresh the page to see the new price.' },
      { status: 409 },
    )
  }

  const blocker = await bookingBlocker(universityId, rank)
  if (blocker) return NextResponse.json({ error: blocker }, { status: 409 })

  // Reuse an unpaid checkout only when its terms match: its gateway order is
  // fixed at the old amount and can't be re-priced.
  const terms = { universityId, userId: user.id, rank, amount: slot.price, days: slot.days, status: 'PENDING' }
  const booking =
    (await prisma.listingBooking.findFirst({ where: terms, orderBy: { createdAt: 'desc' } })) ??
    (await prisma.listingBooking.create({ data: terms }))

  if (!paymentsConfigured()) {
    if (process.env.NODE_ENV !== 'production') {
      await markListingPaid(booking.id, 'demo_payment')
      revalidatePath('/universities')
      return NextResponse.json({ ok: true, booked: true })
    }
    return NextResponse.json(
      { error: 'Online payment is not available right now. Please try again later.' },
      { status: 503 },
    )
  }

  let gatewayOrderId = booking.gatewayOrderId
  if (!gatewayOrderId) {
    try {
      const order = await createRazorpayOrder({
        amount: booking.amount,
        currency: booking.currency,
        receipt: booking.id,
        notes: { kind: 'top-listing', rank: String(rank), universityId },
      })
      gatewayOrderId = order.id
      await prisma.listingBooking.update({ where: { id: booking.id }, data: { gatewayOrderId } })
    } catch (err) {
      captureError(err, { scope: 'partner/promote/create' })
      return NextResponse.json({ error: 'Could not start the payment. Please try again.' }, { status: 502 })
    }
  }

  return NextResponse.json({
    ok: true,
    razorpay: {
      keyId: razorpayKeyId(),
      orderId: gatewayOrderId,
      amount: booking.amount,
      currency: booking.currency,
      name: 'Shiksha Sarthi',
      description: `Top position ${rank} for ${booking.days} days`,
      prefill: { name: user.name, email: user.email, contact: user.phone ?? '' },
    },
  })
}

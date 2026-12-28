import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { markListingPaid } from '@/lib/top-listing'
import { verifyCheckoutSignature } from '@/lib/payments/razorpay'
import { requireActivePartnerApi } from '../../_lib/guard'

export const dynamic = 'force-dynamic'

const schema = z.object({
  razorpayOrderId: z.string().trim().min(1),
  razorpayPaymentId: z.string().trim().min(1),
  signature: z.string().trim().min(1),
})

/** Confirms a checkout the browser just completed. The webhook is the backstop. */
export async function POST(req: Request) {
  const { user, universityId, response } = await requireActivePartnerApi()
  if (!user) return response

  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid payment details' }, { status: 400 })
  const { razorpayOrderId, razorpayPaymentId, signature } = parsed.data

  if (!verifyCheckoutSignature(razorpayOrderId, razorpayPaymentId, signature)) {
    return NextResponse.json({ error: 'Payment could not be verified.' }, { status: 400 })
  }

  const booking = await prisma.listingBooking.findUnique({ where: { gatewayOrderId: razorpayOrderId } })
  if (!booking || booking.universityId !== universityId) {
    return NextResponse.json({ error: 'Booking not found' }, { status: 404 })
  }

  await markListingPaid(booking.id, razorpayPaymentId)
  revalidatePath('/universities')
  return NextResponse.json({ ok: true, booked: true })
}

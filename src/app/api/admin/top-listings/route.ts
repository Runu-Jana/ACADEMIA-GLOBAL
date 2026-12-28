import { NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { toPaise } from '@/lib/commission'
import { MAX_SLOTS } from '@/lib/top-listing'
import { badRequest, readJson, requireAdminApi, zodMessage } from '../_lib/guard'

const schema = z.object({
  slots: z
    .array(
      z.object({
        price: z.coerce.number().int('Use whole rupees').min(1, 'Price must be at least ₹1').max(10_000_000, 'That price is too high'),
        days: z.coerce.number().int('Use whole days').min(1, 'Duration must be at least 1 day').max(365, 'Duration can be at most 365 days'),
        active: z.boolean(),
      }),
    )
    .min(1, 'Keep at least one position')
    .max(MAX_SLOTS, `You can have at most ${MAX_SLOTS} positions`),
})

/** Saves the whole price list; ranks follow the order sent. Existing bookings keep their terms. */
export async function PUT(req: Request) {
  const { user, response } = await requireAdminApi()
  if (!user) return response

  const parsed = schema.safeParse(await readJson(req))
  if (!parsed.success) return badRequest(zodMessage(parsed.error))

  await prisma.$transaction([
    prisma.listingSlot.deleteMany(),
    prisma.listingSlot.createMany({
      data: parsed.data.slots.map((s, i) => ({ rank: i + 1, price: toPaise(s.price), days: s.days, active: s.active })),
    }),
  ])
  return NextResponse.json({ ok: true })
}

import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { reviewBanner } from '@/lib/listing-banner'
import { badRequest, notFound, readJson, requireAdminApi, zodMessage } from '../../_lib/guard'

const schema = z.discriminatedUnion('approve', [
  z.object({ approve: z.literal(true) }),
  z.object({
    approve: z.literal(false),
    reason: z.string().trim().min(3, 'Tell the university what to change').max(300, 'Keep the reason under 300 characters'),
  }),
])

/** Approves a banner, or rejects it (also takes down one that is already live). */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, response } = await requireAdminApi()
  if (!user) return response

  const parsed = schema.safeParse(await readJson(req))
  if (!parsed.success) return badRequest(zodMessage(parsed.error))

  const { id } = await params
  if (!(await reviewBanner(id, parsed.data))) {
    return notFound('That banner was replaced or removed. Refresh to see the latest one.')
  }
  revalidatePath('/universities')
  return NextResponse.json({ ok: true })
}

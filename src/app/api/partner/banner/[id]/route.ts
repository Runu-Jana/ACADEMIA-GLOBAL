import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { requireActivePartnerApi } from '../../_lib/guard'

/** Removes one of the partner's own banners. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, universityId, response } = await requireActivePartnerApi()
  if (!user) return response

  const { id } = await params
  const { count } = await prisma.listingBanner.deleteMany({ where: { id, universityId } })
  if (!count) return NextResponse.json({ error: 'That banner no longer exists.' }, { status: 404 })
  revalidatePath('/universities')
  return NextResponse.json({ ok: true })
}

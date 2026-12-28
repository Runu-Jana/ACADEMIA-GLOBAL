import { prisma } from '@/lib/prisma'
import { notFound, requireAdminApi } from '../../../_lib/guard'

export const dynamic = 'force-dynamic'

/** The whole picture behind a banner, for the editor. Banners from before it was kept give the banner itself. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, response } = await requireAdminApi()
  if (!user) return response
  const { id } = await params
  const row = await prisma.homeBanner.findUnique({ where: { id }, select: { source: true, image: true } })
  if (!row) return notFound('That banner no longer exists.')
  return new Response(row.source ?? row.image, {
    headers: { 'Content-Type': 'image/webp', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store' },
  })
}

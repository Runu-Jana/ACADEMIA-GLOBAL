import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'

export const dynamic = 'force-dynamic'

/** Serves a banner image. Unapproved ones are visible only to admins and their owner. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const banner = await prisma.listingBanner.findUnique({
    where: { id },
    select: { status: true, universityId: true, image: true },
  })
  if (!banner) return new Response('Not found', { status: 404 })

  const isPublic = banner.status === 'APPROVED'
  if (!isPublic) {
    const user = await getCurrentUser()
    const allowed = user?.role === 'ADMIN' || (user?.role === 'PARTNER' && user.universityId === banner.universityId)
    if (!allowed) return new Response('Not found', { status: 404 })
  }

  return new Response(banner.image, {
    headers: {
      'Content-Type': 'image/webp',
      'X-Content-Type-Options': 'nosniff',
      // Short enough that a banner taken down by an admin is gone within the hour.
      'Cache-Control': isPublic ? 'public, max-age=3600' : 'private, no-store',
    },
  })
}

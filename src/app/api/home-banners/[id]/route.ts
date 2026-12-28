import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

/** Serves a home page banner's picture. The address is versioned, so it can be cached for good. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const banner = await prisma.homeBanner.findUnique({ where: { id }, select: { image: true } })
  if (!banner) return new Response('Not found', { status: 404 })

  return new Response(banner.image, {
    headers: {
      'Content-Type': 'image/webp',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  })
}

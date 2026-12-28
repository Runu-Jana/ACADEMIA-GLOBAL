import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

/** Serves a course's tile photo. The address changes with every upload, so it can be cached for good. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const image = await prisma.courseImage.findUnique({ where: { id }, select: { data: true } })
  if (!image) return new Response('Not found', { status: 404 })

  return new Response(image.data, {
    headers: {
      'Content-Type': 'image/webp',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  })
}

import { NextResponse } from 'next/server'
import { BANNER, BannerError, processBanner, submitBanner } from '@/lib/listing-banner'
import { requireActivePartnerApi } from '../_lib/guard'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Uploads the partner's banner image. It waits for an admin before going public. */
export async function POST(req: Request) {
  const { user, universityId, response } = await requireActivePartnerApi()
  if (!user) return response

  // Refuse an oversized body before buffering it (with room for form overhead).
  if (Number(req.headers.get('content-length') ?? 0) > BANNER.maxBytes + 100_000) {
    return NextResponse.json({ error: 'That image is too large. The limit is 5 MB.' }, { status: 413 })
  }

  const file = (await req.formData().catch(() => null))?.get('file')
  if (!(file instanceof File)) return NextResponse.json({ error: 'Choose an image to upload.' }, { status: 400 })

  try {
    const image = await processBanner(Buffer.from(await file.arrayBuffer()))
    const banner = await submitBanner(universityId, image)
    return NextResponse.json({ ok: true, id: banner.id }, { status: 201 })
  } catch (err) {
    if (err instanceof BannerError) return NextResponse.json({ error: err.message }, { status: 400 })
    throw err
  }
}

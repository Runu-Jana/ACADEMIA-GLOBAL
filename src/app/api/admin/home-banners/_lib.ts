import { NextResponse } from 'next/server'
import { BANNER } from '@/lib/listing-banner'
import { drawBanner, prepareSource } from '@/lib/home-banner-image'
import type { BannerView } from '@/lib/banner-view'

/** Refuses an oversized upload before it is read (with room for form overhead). */
export function tooLarge(req: Request) {
  return Number(req.headers.get('content-length') ?? 0) > BANNER.maxBytes + 100_000
    ? NextResponse.json({ error: 'That image is too large. The limit is 5 MB.' }, { status: 413 })
    : null
}

/** Stores the whole picture together with the banner drawn from it. */
export async function pictureData(source: Buffer, view: BannerView) {
  return {
    source: new Uint8Array(source),
    image: new Uint8Array(await drawBanner(source, view)),
    view: { ...view },
  }
}
export const readUpload = async (file: File) => prepareSource(Buffer.from(await file.arrayBuffer()))

import { NextResponse } from 'next/server'
import { BANNER, processBanner } from '@/lib/listing-banner'

/** Refuses an oversized upload before it is read (with room for form overhead). */
export function tooLarge(req: Request) {
  return Number(req.headers.get('content-length') ?? 0) > BANNER.maxBytes + 100_000
    ? NextResponse.json({ error: 'That image is too large. The limit is 5 MB.' }, { status: 413 })
    : null
}

export const readImage = async (file: File) =>
  new Uint8Array(await processBanner(Buffer.from(await file.arrayBuffer()), { crop: true }))

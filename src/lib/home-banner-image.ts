import { BannerError, checkBannerImage } from './listing-banner'
import { FRAME, placePicture, type BannerView } from './banner-view'

const DAMAGED = 'That image is damaged and could not be read. Try saving it again.'

/** The whole upload, upright and re-encoded, kept so the banner can be adjusted later. */
export async function prepareSource(input: Buffer): Promise<Buffer> {
  const { sharp, options } = await checkBannerImage(input)
  return sharp(input, options)
    .autoOrient()
    .resize(3200, 3200, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 88 })
    .toBuffer()
    .catch(() => { throw new BannerError(DAMAGED) })
}

/** Draws the banner. Any empty space around the picture is filled with a blurred copy of it. */
export async function drawBanner(source: Buffer, view: BannerView): Promise<Buffer> {
  const sharp = (await import('sharp')).default
  const { width: w, height: h } = await sharp(source).metadata()
  const p = placePicture({ width: w, height: h }, view)

  // The visible part of the picture, first in frame pixels, then in its own.
  const x0 = Math.max(0, Math.round(p.left))
  const y0 = Math.max(0, Math.round(p.top))
  const width = Math.max(1, Math.min(FRAME.width, Math.round(p.left + p.width)) - x0)
  const height = Math.max(1, Math.min(FRAME.height, Math.round(p.top + p.height)) - y0)
  const left = Math.min(w - 1, Math.max(0, Math.round((x0 - p.left) / p.scale)))
  const top = Math.min(h - 1, Math.max(0, Math.round((y0 - p.top) / p.scale)))
  const part = sharp(source)
    .extract({
      left, top,
      width: Math.max(1, Math.min(w - left, Math.round(width / p.scale))),
      height: Math.max(1, Math.min(h - top, Math.round(height / p.scale))),
    })
    .resize(width, height, { fit: 'fill' })

  if (width === FRAME.width && height === FRAME.height) return part.webp({ quality: 82 }).toBuffer()
  return sharp(source)
    .resize(FRAME.width, FRAME.height, { fit: 'cover' })
    .blur(30)
    .composite([{ input: await part.png().toBuffer(), left: x0, top: y0 }])
    .webp({ quality: 82 })
    .toBuffer()
}

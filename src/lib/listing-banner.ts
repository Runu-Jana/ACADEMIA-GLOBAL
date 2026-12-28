import { Prisma } from '@prisma/client'
import { prisma } from './prisma'
import { notify } from './notifications'

/**
 * Partner artwork for sponsored banners. A new image is private until an admin
 * approves it. Lists here never select `image`: it is only read when serving one.
 */

export const BANNER = { width: 1600, height: 400, minWidth: 1200, minHeight: 300, maxBytes: 5 * 1024 * 1024 }

/** A message that is safe to show to the person who uploaded the file. */
export class BannerError extends Error {}

const bannerUrl = (id: string) => `/api/listing-banners/${id}`

/** Refuses anything that is not a photo of a usable size. */
export async function checkBannerImage(input: Buffer) {
  if (!input.length) throw new BannerError('Choose an image to upload.')
  if (input.length > BANNER.maxBytes) throw new BannerError('That image is too large. The limit is 5 MB.')

  // Loaded here so pages that only list banners never pull in the native module.
  const sharp = (await import('sharp')).default
  const options = { limitInputPixels: 40_000_000 }
  const meta = await sharp(input, options).metadata().catch(() => null)
  if (!meta || !['jpeg', 'png', 'webp'].includes(meta.format ?? '')) {
    throw new BannerError('Upload a JPG, PNG or WebP image.')
  }

  const { width, height } = meta.autoOrient
  if (width < BANNER.minWidth || height < BANNER.minHeight) {
    throw new BannerError(`That image is ${width} × ${height} pixels, which is too small. Use ${BANNER.width} × ${BANNER.height}.`)
  }
  return { sharp, options, width, height }
}

/**
 * Validates an upload by decoding it, then re-encodes it to a fixed-size WebP.
 * Re-encoding means nothing but pixels survives: no SVG scripts, no metadata.
 */
export async function processBanner(input: Buffer): Promise<Buffer> {
  const { sharp, options, width, height } = await checkBannerImage(input)
  const ratio = width / height
  if (ratio < 3 || ratio > 5) {
    throw new BannerError(`That image is ${width} × ${height} pixels, which is the wrong shape. Use a wide image, ${BANNER.width} × ${BANNER.height}.`)
  }

  try {
    return await sharp(input, options)
      .autoOrient()
      .resize(BANNER.width, BANNER.height, { fit: 'cover' })
      .webp({ quality: 82 })
      .toBuffer()
  } catch {
    throw new BannerError('That image is damaged and could not be read. Try saving it again.')
  }
}

/** Queues a processed image for review, replacing any earlier one still waiting. */
export async function submitBanner(universityId: string, image: Buffer) {
  try {
    const [, created] = await prisma.$transaction([
      prisma.listingBanner.deleteMany({ where: { universityId, status: { in: ['PENDING', 'REJECTED'] } } }),
      prisma.listingBanner.create({ data: { universityId, image: new Uint8Array(image) }, select: { id: true } }),
    ])
    return created
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new BannerError('Another banner is being uploaded right now. Please try again.')
    }
    throw err
  }
}

/**
 * Approves a waiting banner, or rejects/takes down one with a reason. Returns
 * false when it is gone, e.g. the partner replaced it while the admin looked.
 */
export async function reviewBanner(id: string, decision: { approve: true } | { approve: false; reason: string }) {
  const universityId = await prisma.$transaction(async (tx) => {
    const status = decision.approve ? 'APPROVED' : 'REJECTED'
    const row = await tx.listingBanner.findFirst({
      where: { id, status: { in: decision.approve ? ['PENDING'] : ['PENDING', 'APPROVED'] } },
      select: { universityId: true },
    })
    if (!row) return null
    await tx.listingBanner.deleteMany({ where: { universityId: row.universityId, status } })
    const { count } = await tx.listingBanner.updateMany({
      where: { id },
      data: { status, reviewedAt: new Date(), rejectReason: decision.approve ? null : decision.reason },
    })
    // Throwing rolls back the delete above, so the live banner is never lost.
    if (!count) throw new BannerGone()
    return row.universityId
  }).catch((err) => {
    if (err instanceof BannerGone) return null
    throw err
  })
  if (!universityId) return false

  const partners = await prisma.user.findMany({ where: { universityId, role: 'PARTNER' }, select: { id: true } })
  await Promise.all(
    partners.map((p) =>
      notify(p.id, {
        type: 'GENERAL',
        title: decision.approve ? 'Your banner is approved' : 'Your banner was not accepted',
        body: decision.approve ? 'It is shown whenever you have a top position.' : decision.reason,
        url: '/partner/promote',
      }, { email: false }),
    ),
  )
  return true
}

class BannerGone extends Error {}

/** universityId → image URL, approved banners only. */
export async function getApprovedBannerUrls(universityIds: string[]): Promise<Map<string, string>> {
  if (!universityIds.length) return new Map()
  const rows = await prisma.listingBanner.findMany({
    where: { universityId: { in: universityIds }, status: 'APPROVED' },
    select: { id: true, universityId: true },
  })
  return new Map(rows.map((r) => [r.universityId, bannerUrl(r.id)]))
}

export async function getUniversityBanners(universityId: string) {
  const rows = await prisma.listingBanner.findMany({
    where: { universityId },
    orderBy: { createdAt: 'desc' },
    select: { id: true, status: true, rejectReason: true },
  })
  return rows.map((r) => ({ ...r, url: bannerUrl(r.id) }))
}

/** Waiting banners first (oldest first), then the approved ones. */
export async function getBannersForReview() {
  const rows = await prisma.listingBanner.findMany({
    where: { status: { in: ['PENDING', 'APPROVED'] } },
    orderBy: [{ status: 'desc' }, { createdAt: 'asc' }],
    take: 100,
    select: { id: true, status: true, university: { select: { name: true } } },
  })
  return rows.map((r) => ({ id: r.id, status: r.status, university: r.university.name, url: bannerUrl(r.id) }))
}

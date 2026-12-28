import { describe, it, expect, beforeEach, afterAll } from 'vitest'
import sharp from 'sharp'
import { prisma } from '@/lib/prisma'
import { getApprovedBannerUrls, processBanner, reviewBanner, submitBanner } from '@/lib/listing-banner'
import { resetDb, makeScenario } from './setup/db'

beforeEach(resetDb)
afterAll(async () => {
  await resetDb()
  await prisma.$disconnect()
})

const picture = (width: number, height: number, format: 'png' | 'jpeg' | 'gif' = 'png') =>
  sharp({ create: { width, height, channels: 3, background: '#1d4ed8' } }).toFormat(format).toBuffer()
const shown = async (id: string) => (await getApprovedBannerUrls([id])).get(id)

describe('banner images', () => {
  it('re-encodes a valid image to a fixed-size WebP', async () => {
    const meta = await sharp(await processBanner(await picture(2000, 500, 'jpeg'))).metadata()
    expect(meta).toMatchObject({ format: 'webp', width: 1600, height: 400 })
  })

  it('refuses files that are not photos, are too small, or are the wrong shape', async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="400"><script>alert(1)</script></svg>')
    await expect(processBanner(svg)).rejects.toThrow(/JPG, PNG or WebP/)
    await expect(processBanner(Buffer.from('not an image'))).rejects.toThrow(/JPG, PNG or WebP/)
    await expect(processBanner(await picture(1600, 400, 'gif'))).rejects.toThrow(/JPG, PNG or WebP/)
    await expect(processBanner(await picture(800, 200))).rejects.toThrow(/too small/)
    await expect(processBanner(await picture(1600, 1600))).rejects.toThrow(/wrong shape/)
    await expect(processBanner(Buffer.alloc(5 * 1024 * 1024 + 1))).rejects.toThrow(/too large/)
  })

  it('keeps the live banner up until its replacement is approved', async () => {
    const { partner } = await makeScenario()
    const img = await processBanner(await picture(1600, 400))
    const a = await submitBanner(partner.id, img)
    expect(await shown(partner.id)).toBeUndefined()
    expect(await reviewBanner(a.id, { approve: true })).toBe(true)

    const b = await submitBanner(partner.id, img)
    const c = await submitBanner(partner.id, img) // replaces b while it waits
    expect(await shown(partner.id)).toContain(a.id)
    expect(await reviewBanner(b.id, { approve: true })).toBe(false)
    expect(await shown(partner.id)).toContain(a.id)
    expect(await reviewBanner(c.id, { approve: true })).toBe(true)
    expect(await shown(partner.id)).toContain(c.id)
    expect(await prisma.listingBanner.count()).toBe(1)
  })

  it('takes down a live banner and keeps the reason for the partner', async () => {
    const { partner } = await makeScenario()
    const { id } = await submitBanner(partner.id, await processBanner(await picture(1600, 400)))
    await reviewBanner(id, { approve: true })
    expect(await reviewBanner(id, { approve: false, reason: 'Blurry text' })).toBe(true)
    expect(await shown(partner.id)).toBeUndefined()
    expect(await prisma.listingBanner.findUnique({ where: { id }, select: { status: true, rejectReason: true } }))
      .toEqual({ status: 'REJECTED', rejectReason: 'Blurry text' })
  })
})

import { describe, it, expect, beforeEach, afterAll } from 'vitest'
import sharp from 'sharp'
import { prisma } from '@/lib/prisma'
import { processCoursePhoto, removeCoursePhoto, setCoursePhoto } from '@/lib/course-image'
import { resetDb, makeScenario } from './setup/db'

beforeEach(resetDb)
afterAll(async () => {
  await resetDb()
  await prisma.$disconnect()
})

const picture = (width: number, height: number, format: 'png' | 'jpeg' | 'gif' = 'jpeg') =>
  sharp({ create: { width, height, channels: 3, background: '#0f766e' } }).toFormat(format).toBuffer()
const thumb = async (id: string) => (await prisma.course.findUniqueOrThrow({ where: { id } })).thumbnailUrl

describe('course photos', () => {
  it('shrinks a large photo to a tile-sized WebP and leaves a small one its size', async () => {
    expect(await sharp(await processCoursePhoto(await picture(4000, 3000))).metadata()).toMatchObject({
      format: 'webp', width: 1200, height: 675,
    })
    expect((await sharp(await processCoursePhoto(await picture(700, 400))).metadata()).width).toBeLessThanOrEqual(700)
  })

  it('refuses anything that is not a usable photo', async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="675"><script>alert(1)</script></svg>')
    await expect(processCoursePhoto(svg)).rejects.toThrow(/JPG, PNG or WebP/)
    await expect(processCoursePhoto(await picture(1200, 675, 'gif'))).rejects.toThrow(/JPG, PNG or WebP/)
    await expect(processCoursePhoto(await picture(300, 200))).rejects.toThrow(/too small/)
    await expect(processCoursePhoto(Buffer.alloc(5 * 1024 * 1024 + 1))).rejects.toThrow(/too large/)
  })

  it('keeps one photo per course, gives each upload a new address, and removes it', async () => {
    const { platformCourse: c } = await makeScenario()
    const img = await processCoursePhoto(await picture(1200, 675))
    const first = await setCoursePhoto(c.id, img)
    expect(await thumb(c.id)).toBe(first)

    await Promise.all([1, 2, 3].map(() => setCoursePhoto(c.id, img)))
    expect(await prisma.courseImage.count()).toBe(1)
    expect(await thumb(c.id)).not.toBe(first)
    expect(await thumb(c.id)).toContain((await prisma.courseImage.findFirstOrThrow()).id)

    await removeCoursePhoto(c.id)
    expect(await thumb(c.id)).toBeNull()
    expect(await prisma.courseImage.count()).toBe(0)
  })
})

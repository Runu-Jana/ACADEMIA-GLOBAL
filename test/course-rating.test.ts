import { execSync } from 'node:child_process'
import { describe, it, expect, beforeEach, afterAll, vi } from 'vitest'
import { prisma } from '@/lib/prisma'
import { syncCourseRating } from '@/lib/course-rating'
import { partnerCourseSchema } from '@/app/api/partner/_lib/programme-schema'
import { resetDb, makeScenario } from './setup/db'

vi.mock('@/app/api/admin/_lib/guard', async (real) => ({
  ...(await real<object>()),
  requireAdminApi: async () => ({ user: { id: 'admin' } }),
}))

beforeEach(resetDb)
afterAll(async () => {
  await resetDb()
  await prisma.$disconnect()
})

const shown = (id: string) => prisma.course.findUniqueOrThrow({ where: { id }, select: { rating: true, reviews: true } })
const review = async (courseId: string, rating: number) => {
  const user = await prisma.user.create({ data: { name: 'R', email: `r${Math.random()}@example.com`, passwordHash: 'x' } })
  return prisma.review.create({ data: { courseId, userId: user.id, rating, body: 'A real review.' } })
}

describe('course ratings', () => {
  it('is the average of the real reviews, whatever was stored before', async () => {
    const { platformCourse: c } = await makeScenario()
    await prisma.course.update({ where: { id: c.id }, data: { rating: 4.6, reviews: 12345 } })
    await syncCourseRating(prisma, c.id)
    expect(await shown(c.id)).toEqual({ rating: 0, reviews: 0 })
    for (const n of [5, 4, 4]) await review(c.id, n)
    await syncCourseRating(prisma, c.id)
    expect(await shown(c.id)).toEqual({ rating: 4.33, reviews: 3 })
  })

  it("uses the admin's rating only until a student reviews the course", async () => {
    const { PATCH } = await import('@/app/api/admin/courses/[id]/route')
    const { platformCourse: c } = await makeScenario()
    const set = (adminRating: unknown) =>
      PATCH(new Request('http://x', { method: 'PATCH', body: JSON.stringify({ adminRating }) }), { params: Promise.resolve({ id: c.id }) })
    expect((await set('4.5')).status).toBe(200)
    expect(await shown(c.id)).toEqual({ rating: 4.5, reviews: 0 })
    for (const bad of ['0', '6', 'abc']) expect((await set(bad)).status).toBe(400)

    await review(c.id, 2)
    await set('5')
    expect(await shown(c.id)).toEqual({ rating: 2, reviews: 1 })
    await prisma.review.deleteMany()
    await set('')
    expect(await shown(c.id)).toEqual({ rating: 0, reviews: 0 })
  })

  it('never lets a university set its own rating', () => {
    expect('adminRating' in partnerCourseSchema.shape).toBe(false)
  })

  it('drops a review from the average when an admin deletes it', async () => {
    const { DELETE } = await import('@/app/api/admin/reviews/[id]/route')
    const { platformCourse: c } = await makeScenario()
    const bad = await review(c.id, 1)
    await review(c.id, 5)
    await syncCourseRating(prisma, c.id)
    expect(await shown(c.id)).toEqual({ rating: 3, reviews: 2 })
    const res = await DELETE(new Request('http://x'), { params: Promise.resolve({ id: bad.id }) })
    expect(res.status).toBe(200)
    expect(await shown(c.id)).toEqual({ rating: 5, reviews: 1 })
  })

  it('replaces invented figures when the site starts, and leaves true ones alone', async () => {
    const { platformCourse: a, partnerCourse: b, partner } = await makeScenario()
    const { id: _id, ...copy } = await prisma.course.findUniqueOrThrow({ where: { id: a.id } })
    const own = await prisma.course.create({
      data: { ...copy, slug: `${copy.slug}-own`, universityId: partner.id, adminRating: 4.2, highlights: [], skills: [], recruiters: [] },
    })
    await prisma.course.updateMany({ data: { rating: 4.5, reviews: 9820 } })
    for (const n of [5, 4, 4]) await review(b.id, n)
    const run = () => execSync('npx prisma db execute --schema prisma/schema.prisma --file scripts/sync-course-ratings.sql', { stdio: 'pipe' })
    run()
    expect(await shown(a.id)).toEqual({ rating: 0, reviews: 0 })
    expect(await shown(b.id)).toEqual({ rating: 4.33, reviews: 3 })
    expect(await shown(own.id)).toEqual({ rating: 4.2, reviews: 0 })
  }, 30_000)
})

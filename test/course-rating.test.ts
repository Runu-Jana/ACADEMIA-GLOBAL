import { execSync } from 'node:child_process'
import { describe, it, expect, beforeEach, afterAll, vi } from 'vitest'
import { prisma } from '@/lib/prisma'
import { syncCourseRating } from '@/lib/course-rating'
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
    const { platformCourse: a, partnerCourse: b } = await makeScenario()
    await prisma.course.updateMany({ data: { rating: 4.5, reviews: 9820 } })
    for (const n of [5, 4, 4]) await review(b.id, n)
    const run = () => execSync('npx prisma db execute --schema prisma/schema.prisma --file scripts/sync-course-ratings.sql', { stdio: 'pipe' })
    run()
    expect(await shown(a.id)).toEqual({ rating: 0, reviews: 0 })
    expect(await shown(b.id)).toEqual({ rating: 4.33, reviews: 3 })
  }, 30_000)
})

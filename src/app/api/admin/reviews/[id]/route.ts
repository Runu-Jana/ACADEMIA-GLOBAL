import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { lockCourse, syncCourseRating } from '@/lib/course-rating'
import { requireAdminApi, notFound } from '../../_lib/guard'

export const dynamic = 'force-dynamic'

/** Removes a learner review (moderation). Deleting it takes it off the course page and out of the rating. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, response } = await requireAdminApi()
  if (!user) return response

  const { id } = await params
  const review = await prisma.review.findUnique({ where: { id }, select: { courseId: true } })
  if (!review) return notFound('That review no longer exists.')

  await prisma.$transaction(async (tx) => {
    await lockCourse(tx, review.courseId)
    await tx.review.deleteMany({ where: { id } })
    await syncCourseRating(tx, review.courseId)
  })
  return NextResponse.json({ ok: true })
}

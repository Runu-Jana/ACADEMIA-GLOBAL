import type { Prisma } from '@prisma/client'

/** Holds other review changes on this course until the transaction ends, so each one is counted. */
export async function lockCourse(tx: Prisma.TransactionClient, courseId: string) {
  await tx.$queryRaw`SELECT id FROM "Course" WHERE id = ${courseId} FOR UPDATE`
}

/**
 * Sets a course's stored rating: the average of its student reviews, or the
 * admin's own rating while it has none (0 = not rated). An admin rating never
 * replaces what students said. Call it after any review or admin rating change.
 */
export async function syncCourseRating(tx: Prisma.TransactionClient, courseId: string) {
  const { _avg, _count } = await tx.review.aggregate({ where: { courseId }, _avg: { rating: true }, _count: true })
  const course = await tx.course.findUnique({ where: { id: courseId }, select: { adminRating: true } })
  if (!course) return
  const rating = _avg.rating === null ? (course.adminRating ?? 0) : Math.round(_avg.rating * 100) / 100
  await tx.course.update({ where: { id: courseId }, data: { rating, reviews: _count } })
}

import type { Prisma } from '@prisma/client'

/** Holds other review changes on this course until the transaction ends, so each one is counted. */
export async function lockCourse(tx: Prisma.TransactionClient, courseId: string) {
  await tx.$queryRaw`SELECT id FROM "Course" WHERE id = ${courseId} FOR UPDATE`
}

/**
 * Sets a course's stored rating from its actual reviews. 0 with 0 reviews means
 * "not rated yet". Call it after any review change, in the same transaction.
 */
export async function syncCourseRating(tx: Prisma.TransactionClient, courseId: string) {
  const { _avg, _count } = await tx.review.aggregate({ where: { courseId }, _avg: { rating: true }, _count: true })
  await tx.course.updateMany({
    where: { id: courseId },
    data: { rating: Math.round((_avg.rating ?? 0) * 100) / 100, reviews: _count },
  })
}

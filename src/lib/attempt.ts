import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'

/**
 * Which activity counts towards a student's CURRENT attempt at a course.
 *
 * Lesson completions and test attempts are stored per student, not per
 * enrolment. When someone enrols in a course again, work done during an earlier
 * attempt must not finish the new one, so only activity since the latest
 * enrolment counts. Students with a single enrolment are unaffected.
 */

type Db = Prisma.TransactionClient | typeof prisma

/** courseId → start of the current attempt, only for courses enrolled in more than once. */
export async function attemptStarts(
  userId: string,
  courseIds: string[],
  db: Db = prisma,
): Promise<Map<string, Date>> {
  if (!courseIds.length) return new Map()
  const rows = await db.enrollment.groupBy({
    by: ['courseId'],
    where: { userId, courseId: { in: courseIds } },
    _count: { _all: true },
    _max: { enrolledAt: true },
  })
  return new Map(
    rows.flatMap((r) => (r._count._all > 1 && r._max.enrolledAt ? [[r.courseId, r._max.enrolledAt] as const] : [])),
  )
}

/** Start of the current attempt at one course, or undefined when everything counts. */
export async function attemptStart(userId: string, courseId: string, db: Db = prisma) {
  return (await attemptStarts(userId, [courseId], db)).get(courseId)
}

/** Lesson ids finished in the current attempt at each of these courses. */
export async function completedLessonIds(userId: string, courseIds: string[]): Promise<Set<string>> {
  const [starts, rows] = await Promise.all([
    attemptStarts(userId, courseIds),
    prisma.lessonProgress.findMany({
      where: { userId, lesson: { module: { courseId: { in: courseIds } } } },
      select: { lessonId: true, completedAt: true, lesson: { select: { module: { select: { courseId: true } } } } },
    }),
  ])
  const done = new Set<string>()
  for (const r of rows) {
    const since = starts.get(r.lesson.module.courseId)
    if (!since || r.completedAt >= since) done.add(r.lessonId)
  }
  return done
}

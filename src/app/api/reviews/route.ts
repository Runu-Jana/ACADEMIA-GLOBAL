import { NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import { lockCourse, syncCourseRating } from '@/lib/course-rating'

export const dynamic = 'force-dynamic'

const schema = z.object({
  courseId: z.string().min(1),
  rating: z.coerce.number().int().min(1).max(5),
  body: z.string().trim().min(10).max(1000),
})

/**
 * Create or update the signed-in learner's review for a course.
 *
 * Gated on enrolment — only someone who actually took the course may rate it,
 * and the `@@unique([userId, courseId])` constraint keeps it to one review each.
 *
 * `course.rating` / `course.reviews` are what the cards and catalog read; they
 * are recalculated from the reviews themselves on every change.
 */
export async function POST(req: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'You are not signed in.' }, { status: 401 })

  let raw: unknown
  try {
    raw = await req.json()
  } catch {
    raw = {}
  }
  const parsed = schema.safeParse(raw)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Please choose a star rating and write at least 10 characters.' },
      { status: 400 },
    )
  }
  const { courseId, rating, body } = parsed.data

  const enrolled = await prisma.enrollment.findFirst({
    where: { userId: user.id, courseId },
    orderBy: { enrolledAt: 'desc' },
    select: { id: true },
  })
  if (!enrolled) {
    return NextResponse.json(
      { error: 'Only enrolled learners can review this program.' },
      { status: 403 },
    )
  }

  const prev = await prisma.$transaction(async (tx) => {
    // One review at a time per course, so simultaneous reviews all get counted.
    await lockCourse(tx, courseId)
    const prev = await tx.review.findUnique({
      where: { userId_courseId: { userId: user.id, courseId } },
      select: { rating: true },
    })
    await tx.review.upsert({
      where: { userId_courseId: { userId: user.id, courseId } },
      create: { userId: user.id, courseId, rating, body },
      update: { rating, body },
    })
    await syncCourseRating(tx, courseId)
    return prev
  })

  return NextResponse.json({ ok: true, edited: Boolean(prev) })
}

/** Remove the signed-in learner's own review and roll the aggregate back. */
export async function DELETE(req: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'You are not signed in.' }, { status: 401 })

  const courseId = new URL(req.url).searchParams.get('courseId') ?? ''
  if (!courseId) return NextResponse.json({ error: 'Missing course.' }, { status: 400 })

  await prisma.$transaction(async (tx) => {
    await lockCourse(tx, courseId)
    const existing = await tx.review.findUnique({
      where: { userId_courseId: { userId: user.id, courseId } },
      select: { rating: true },
    })
    if (!existing) return
    await tx.review.delete({ where: { userId_courseId: { userId: user.id, courseId } } })
    await syncCourseRating(tx, courseId)
  })

  return NextResponse.json({ ok: true })
}

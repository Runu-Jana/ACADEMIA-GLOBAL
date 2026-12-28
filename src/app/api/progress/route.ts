import { NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/auth'
import { notify } from '@/lib/notifications'
import { attemptStart } from '@/lib/attempt'
import { issueCertificateIfEarned } from '@/lib/certificates'
import { getStreakSnapshot, hadActivityToday, STREAK_MILESTONES } from '@/lib/gamification'
import { pct } from '@/lib/utils'

const schema = z.object({
  lessonId: z.string().trim().min(1, 'Lesson is required'),
  completed: z.boolean().default(true),
})

/**
 * Marks a lesson complete (or clears it), recalculates the enrolment
 * percentage, and issues a certificate once the course is finished AND every
 * test is passed. Returns the fresh numbers so the player can update without a
 * reload.
 */
export async function POST(req: Request) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Please sign in to continue' }, { status: 401 })
  }

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  }

  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0]?.message ?? 'Invalid details' },
      { status: 400 },
    )
  }

  const { lessonId, completed } = parsed.data
  const userId = session.userId

  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    select: {
      id: true,
      module: { select: { courseId: true } },
    },
  })
  if (!lesson) {
    return NextResponse.json({ error: 'Lesson not found' }, { status: 404 })
  }

  const courseId = lesson.module.courseId

  // Ownership check — you can only record progress on your own enrolment.
  const enrollment = await prisma.enrollment.findFirst({
    where: { userId, courseId },
    orderBy: { enrolledAt: 'desc' },
  })
  if (!enrollment) {
    return NextResponse.json({ error: 'You are not enrolled in this course' }, { status: 403 })
  }

  // Track whether this is the student's first recorded activity today, so a
  // streak/goal celebration fires at most once per day (and only on a genuinely
  // new completion, not a re-check of an already-done lesson).
  let firstActivityToday = false
  const since = await attemptStart(userId, courseId)
  if (completed) {
    const existing = await prisma.lessonProgress.findUnique({
      where: { userId_lessonId: { userId, lessonId } },
      select: { completedAt: true },
    })
    // A completion from before this attempt started doesn't count towards it.
    const stale = Boolean(existing && since && existing.completedAt < since)
    if (!existing || stale) {
      firstActivityToday = !(await hadActivityToday(userId))
      try {
        if (stale) {
          await prisma.lessonProgress.update({
            where: { userId_lessonId: { userId, lessonId } },
            data: { completedAt: new Date() },
          })
        } else {
          await prisma.lessonProgress.create({ data: { userId, lessonId } })
        }
      } catch {
        // Raced with another tab that got there first — not a fresh completion.
        firstActivityToday = false
      }
    }
  } else {
    await prisma.lessonProgress.deleteMany({ where: { userId, lessonId } })
  }

  // Count and save under a lock on the enrolment, so two lessons finished at the
  // same moment can't leave the older, lower percentage behind.
  const { totalLessons, completedLessons, progressPct, lessonsDone, status } = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Enrollment" WHERE id = ${enrollment.id} FOR UPDATE`
    const current = await tx.enrollment.findUnique({
      where: { id: enrollment.id },
      select: { status: true, completedAt: true },
    })
    const totalLessons = await tx.lesson.count({ where: { module: { courseId } } })
    const completedLessons = await tx.lessonProgress.count({
      where: { userId, lesson: { module: { courseId } }, ...(since ? { completedAt: { gte: since } } : {}) },
    })
    const progressPct = pct(completedLessons, totalLessons)
    const lessonsDone = totalLessons > 0 && completedLessons >= totalLessons
    // PAUSED is set by an operator; studying must not switch it back on.
    const status = current?.status === 'PAUSED' ? 'PAUSED' : lessonsDone ? 'COMPLETED' : 'ACTIVE'
    await tx.enrollment.updateMany({
      where: { id: enrollment.id },
      data: {
        progressPct,
        status,
        completedAt: lessonsDone ? (current?.completedAt ?? new Date()) : null,
      },
    })
    return { totalLessons, completedLessons, progressPct, lessonsDone, status }
  })

  const { certificate, assessmentPending } = lessonsDone
    ? await issueCertificateIfEarned(userId, courseId)
    : { certificate: null, assessmentPending: false }

  // Best-effort engagement celebration. Gated on the day's first activity so it
  // can fire only once per day, and wrapped so a notification hiccup can never
  // break progress-saving. A streak milestone wins over the weekly-goal nudge.
  if (firstActivityToday) {
    try {
      const snap = await getStreakSnapshot(userId)
      if (STREAK_MILESTONES.includes(snap.current)) {
        await notify(userId, {
          type: 'ACHIEVEMENT',
          title: `${snap.current}-day learning streak! 🔥`,
          body: `You've studied ${snap.current} days in a row. Keep the momentum going.`,
          url: '/dashboard/goals',
        })
      } else if (snap.weeklyGoalMet && snap.weeklyActiveDays === snap.weeklyTarget) {
        await notify(userId, {
          type: 'ACHIEVEMENT',
          title: 'Weekly goal reached! 🎯',
          body: `You hit your goal of ${snap.weeklyTarget} learning days this week. Well done.`,
          url: '/dashboard/goals',
        })
      }
    } catch {
      // A missed celebration is never worth failing the request over.
    }
  }

  return NextResponse.json({
    ok: true,
    lessonId,
    completed,
    progressPct,
    completedLessons,
    totalLessons,
    status,
    certificate,
    // Lessons finished but a test is still unpassed — the player uses this to
    // explain why the certificate hasn't been issued yet.
    assessmentPending,
  })
}

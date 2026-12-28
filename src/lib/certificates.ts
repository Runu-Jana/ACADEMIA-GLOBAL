import { prisma } from '@/lib/prisma'
import { notify } from '@/lib/notifications'
import { attemptStart } from '@/lib/attempt'

/**
 * Certificates: one rule for when they're earned, used by every place that can
 * complete a course. A student may finish with either a lesson or a test, so
 * both endpoints must be able to issue.
 */

/** "Diploma in Digital Marketing" → "DDM" (padded so it's always 3 chars). */
function courseCode(title: string) {
  const letters = title
    .replace(/[^a-zA-Z\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('')
  return `${letters}XXX`.slice(0, 3)
}

/** AG-2026-DDM-004821 — retried until it doesn't collide with an issued serial. */
async function nextSerial(courseTitle: string) {
  const year = new Date().getFullYear()
  const code = courseCode(courseTitle)

  for (let i = 0; i < 8; i++) {
    const n = String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0')
    const serial = `AG-${year}-${code}-${n}`
    const clash = await prisma.certificate.findUnique({ where: { serial }, select: { id: true } })
    if (!clash) return serial
  }
  return `AG-${year}-${code}-${String(Date.now()).slice(-6)}`
}

/** Letter grade from the learner's best result on each test (0–1 each). */
function gradeFor(best: number[]) {
  if (!best.length) return 'A'
  const avg = best.reduce((sum, v) => sum + v, 0) / best.length
  if (avg >= 0.85) return 'A+'
  if (avg >= 0.7) return 'A'
  if (avg >= 0.55) return 'B+'
  return 'B'
}

export type CertificateState = {
  certificate: { serial: string; grade: string } | null
  /** Every lesson is finished but a course test is still unpassed. */
  assessmentPending: boolean
}

/**
 * Issues the certificate for the student's current attempt if it has been
 * earned: every lesson finished AND every test passed. A "Certificate of
 * Completion" anyone can earn by clicking through videos isn't worth showing an
 * employer. Tests that have no questions yet can't be passed, so they don't count.
 * Safe to call repeatedly; it never issues twice for one enrolment.
 */
export async function issueCertificateIfEarned(userId: string, courseId: string): Promise<CertificateState> {
  const none: CertificateState = { certificate: null, assessmentPending: false }

  const enrollment = await prisma.enrollment.findFirst({
    where: { userId, courseId },
    orderBy: { enrolledAt: 'desc' },
    select: {
      id: true,
      status: true,
      certificate: { select: { serial: true, grade: true } },
      course: { select: { title: true } },
    },
  })
  if (!enrollment) return none

  const since = await attemptStart(userId, courseId)
  const [totalLessons, doneLessons, tests, attempts] = await Promise.all([
    prisma.lesson.count({ where: { module: { courseId } } }),
    prisma.lessonProgress.count({
      where: { userId, lesson: { module: { courseId } }, ...(since ? { completedAt: { gte: since } } : {}) },
    }),
    prisma.test.findMany({ where: { module: { courseId }, questions: { some: {} } }, select: { id: true } }),
    prisma.testAttempt.findMany({
      where: { userId, test: { module: { courseId } }, ...(since ? { submittedAt: { gte: since } } : {}) },
      select: { testId: true, score: true, totalMarks: true, passed: true },
    }),
  ])

  if (totalLessons === 0 || doneLessons < totalLessons) return none

  const passed = new Set(attempts.filter((a) => a.passed).map((a) => a.testId))
  if (!tests.every((t) => passed.has(t.id))) return { certificate: null, assessmentPending: true }

  if (enrollment.certificate) return { certificate: enrollment.certificate, assessmentPending: false }
  // On hold by an operator — nothing new is issued until it is resumed.
  if (enrollment.status === 'PAUSED') return none

  const best = new Map<string, number>()
  for (const a of attempts) {
    const ratio = a.totalMarks > 0 ? a.score / a.totalMarks : 0
    best.set(a.testId, Math.max(best.get(a.testId) ?? 0, ratio))
  }

  try {
    const certificate = await prisma.certificate.create({
      data: {
        serial: await nextSerial(enrollment.course.title),
        grade: gradeFor([...best.values()]),
        userId,
        courseId,
        enrollmentId: enrollment.id,
      },
      select: { serial: true, grade: true },
    })
    await notify(userId, {
      type: 'CERTIFICATE',
      title: 'Your certificate is ready',
      body: `You've completed ${enrollment.course.title}. Download or share it any time.`,
      url: '/dashboard/certificates',
    })
    return { certificate, assessmentPending: false }
  } catch {
    // Two requests finishing the course at once — one insert wins, reuse it.
    const certificate = await prisma.certificate.findUnique({
      where: { enrollmentId: enrollment.id },
      select: { serial: true, grade: true },
    })
    return { certificate, assessmentPending: false }
  }
}

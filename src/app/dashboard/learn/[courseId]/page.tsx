import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { prisma } from '@/lib/prisma'
import { requireUser } from '@/lib/auth'
import { attemptStart } from '@/lib/attempt'
import { issueCertificateIfEarned } from '@/lib/certificates'
import { requiredMarks } from '@/lib/test-marks'
import {
  CoursePlayer,
  type PlayerMaterial,
  type PlayerTest,
} from '@/components/dashboard/course-player'

type PageProps = {
  params: Promise<{ courseId: string }>
  searchParams: Promise<{ lesson?: string | string[] }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { courseId } = await params
  const course = await prisma.course.findUnique({
    where: { id: courseId },
    select: { title: true },
  })
  return { title: course?.title ?? 'My Learning' }
}

export default async function LearnCoursePage({ params, searchParams }: PageProps) {
  const { courseId } = await params
  const { lesson } = await searchParams
  const user = await requireUser(`/dashboard/learn/${courseId}`)

  // Guard: only enrolled learners can open the classroom.
  const enrollment = await prisma.enrollment.findFirst({
    where: { userId: user.id, courseId },
    orderBy: { enrolledAt: 'desc' },
    select: {
      id: true,
      progressPct: true,
      status: true,
      certificate: { select: { serial: true } },
    },
  })
  if (!enrollment) notFound()

  const since = await attemptStart(user.id, courseId)
  const [course, progressRows, watchRows, materials, attempts] = await Promise.all([
    prisma.course.findUnique({
      where: { id: courseId },
      select: {
        id: true,
        slug: true,
        title: true,
        university: { select: { name: true } },
        modules: {
          orderBy: { order: 'asc' },
          select: {
            id: true,
            title: true,
            description: true,
            lessons: {
              orderBy: { order: 'asc' },
              select: {
                id: true,
                title: true,
                description: true,
                type: true,
                durationMin: true,
                body: true,
                contentUrl: true,
                transcript: true,
                streamUrl: true,
                downloadUrl: true,
                posterUrl: true,
                videoProvider: true,
              },
            },
            tests: {
              select: {
                id: true,
                title: true,
                type: true,
                totalMarks: true,
                passMarks: true,
                durationMin: true,
                questions: { select: { marks: true } },
              },
            },
          },
        },
      },
    }),
    prisma.lessonProgress.findMany({
      where: { userId: user.id, lesson: { module: { courseId } }, ...(since ? { completedAt: { gte: since } } : {}) },
      select: { lessonId: true },
    }),
    prisma.lessonWatch.findMany({
      where: { userId: user.id, lesson: { module: { courseId } } },
      select: { lessonId: true, positionSec: true, segments: true, watchedPct: true },
    }),
    prisma.material.findMany({
      where: { courseId },
      orderBy: [{ createdAt: 'desc' }],
      select: {
        id: true,
        title: true,
        type: true,
        fileUrl: true,
        fileName: true,
        fileSize: true,
        createdAt: true,
        module: { select: { title: true } },
      },
    }),
    prisma.testAttempt.findMany({
      where: { userId: user.id, test: { module: { courseId } }, ...(since ? { submittedAt: { gte: since } } : {}) },
      select: { testId: true, score: true, totalMarks: true, passed: true },
    }),
  ])

  if (!course) notFound()

  const materialProps: PlayerMaterial[] = materials.map((m) => ({
    id: m.id,
    title: m.title,
    type: m.type,
    fileUrl: m.fileUrl,
    fileName: m.fileName,
    fileSize: m.fileSize,
    createdAt: m.createdAt.toISOString(),
    moduleTitle: m.module?.title ?? null,
  }))

  const testProps: PlayerTest[] = course.modules.flatMap((m) =>
    m.tests.map((t) => {
      const mine = attempts.filter((a) => a.testId === t.id)
      const best = mine.reduce<(typeof mine)[number] | null>(
        (top, a) => (!top || a.score > top.score ? a : top),
        null,
      )
      const marks = t.questions.reduce((n, q) => n + q.marks, 0)
      return {
        id: t.id,
        title: t.title,
        type: t.type,
        totalMarks: marks || t.totalMarks,
        passMarks: requiredMarks(t, marks),
        durationMin: t.durationMin,
        questionCount: t.questions.length,
        moduleTitle: m.title,
        attempts: mine.length,
        bestScore: best?.score ?? null,
        bestTotal: best?.totalMarks ?? null,
        passed: mine.some((a) => a.passed),
      }
    }),
  )

  const watchMap = Object.fromEntries(
    watchRows.map((w) => [
      w.lessonId,
      { positionSec: w.positionSec, segments: w.segments, watchedPct: w.watchedPct },
    ]),
  )

  const initialLessonId = Array.isArray(lesson) ? (lesson[0] ?? null) : (lesson ?? null)

  // All lessons finished, but a course test is still unpassed and no certificate
  // has issued → the player nudges the learner to their assessments.
  const totalLessons = course.modules.reduce((n, m) => n + m.lessons.length, 0)
  const lessonsDone = totalLessons > 0 && progressRows.length >= totalLessons
  const testsPassed = testProps.every((t) => t.passed || t.questionCount === 0)
  const initialAssessmentPending = lessonsDone && !testsPassed && !enrollment.certificate

  // Catches students who had already met every requirement but were never issued
  // their certificate (it used to be issued only when a lesson was ticked last).
  const serial =
    enrollment.certificate?.serial ??
    (lessonsDone && testsPassed
      ? (await issueCertificateIfEarned(user.id, courseId)).certificate?.serial
      : null) ??
    null

  return (
    <CoursePlayer
      courseId={course.id}
      courseTitle={course.title}
      courseSlug={course.slug}
      universityName={course.university.name}
      userName={user.name}
      modules={course.modules.map((m) => ({
        id: m.id,
        title: m.title,
        description: m.description,
        lessons: m.lessons,
      }))}
      materials={materialProps}
      tests={testProps}
      completedLessonIds={progressRows.map((p) => p.lessonId)}
      watch={watchMap}
      initialProgressPct={enrollment.progressPct}
      initialLessonId={initialLessonId}
      certificateSerial={serial}
      initialAssessmentPending={initialAssessmentPending}
    />
  )
}

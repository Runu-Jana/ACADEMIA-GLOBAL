import { describe, it, expect, beforeEach, afterAll } from 'vitest'
import { prisma } from '@/lib/prisma'
import { openOrder, markOrderPaid, refundOrder, enrolWithoutGateway, toPaise } from '@/lib/commission'
import { attemptStart, completedLessonIds } from '@/lib/attempt'
import { issueCertificateIfEarned } from '@/lib/certificates'
import { resetDb, makeScenario } from './setup/db'

beforeEach(resetDb)
afterAll(() => prisma.$disconnect())

const enrolments = (userId: string) => prisma.enrollment.count({ where: { userId } })

describe('paying for a course', () => {
  it('enrols once when several confirmations arrive at the same moment', async () => {
    const { student, partnerCourse } = await makeScenario()
    const order = await openOrder(student.id, partnerCourse.id)
    await Promise.all([1, 2, 3, 4].map(() => markOrderPaid(order.id, 'pay_1')))
    expect(await enrolments(student.id)).toBe(1)
    expect(await prisma.commission.count({ where: { orderId: order.id } })).toBe(1)
  })

  it('opens one order for simultaneous clicks', async () => {
    const { student, partnerCourse } = await makeScenario()
    const orders = await Promise.all([1, 2, 3, 4].map(() => openOrder(student.id, partnerCourse.id)))
    expect(new Set(orders.map((o) => o.id)).size).toBe(1)
  })

  it("charges today's fee, not that of an order opened before a price change", async () => {
    const { student, partnerCourse } = await makeScenario()
    await openOrder(student.id, partnerCourse.id)
    await prisma.course.update({ where: { id: partnerCourse.id }, data: { feePerYear: 60_000 } })
    expect((await openOrder(student.id, partnerCourse.id)).amount).toBe(toPaise(60_000))
  })

  it('ends access on refund, and a late payment event does not restore it', async () => {
    const { student, partnerCourse } = await makeScenario()
    const order = await openOrder(student.id, partnerCourse.id)
    await markOrderPaid(order.id, 'pay_1')
    await refundOrder(order.id)
    expect(await enrolments(student.id)).toBe(0)

    await markOrderPaid(order.id, 'pay_1')
    expect(await enrolments(student.id)).toBe(0)
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe('REFUNDED')
  })
})

describe('enrolling without the gateway', () => {
  it.each([false, true])('a burst of clicks makes one enrolment (reenroll: %s)', async (reenroll) => {
    const { student, platformCourse } = await makeScenario()
    if (reenroll) {
      await prisma.enrollment.create({
        data: { userId: student.id, courseId: platformCourse.id, enrolledAt: new Date(Date.now() - 86_400_000) },
      })
    }
    const before = await enrolments(student.id)
    await Promise.all([1, 2, 3, 4, 5].map(() => enrolWithoutGateway(student.id, platformCourse.id, { reenroll })))
    expect(await enrolments(student.id)).toBe(before + 1)
  })
})

describe('attempts and certificates', () => {
  async function courseWithLesson() {
    const s = await makeScenario()
    const mod = await prisma.module.create({
      data: { courseId: s.platformCourse.id, title: 'M', order: 1, lessons: { create: { title: 'L', order: 1, durationMin: 5 } } },
      include: { lessons: true },
    })
    return { userId: s.student.id, courseId: s.platformCourse.id, moduleId: mod.id, lessonId: mod.lessons[0].id }
  }

  it('waits for the test, then issues exactly one certificate', async () => {
    const { userId, courseId, moduleId, lessonId } = await courseWithLesson()
    await prisma.enrollment.create({ data: { userId, courseId, status: 'COMPLETED' } })
    await prisma.lessonProgress.create({ data: { userId, lessonId } })
    const test = await prisma.test.create({
      data: {
        moduleId, title: 'T', durationMin: 10, totalMarks: 1, passMarks: 1,
        questions: { create: { text: 'Q', options: ['a', 'b'], correctIndex: 0, order: 1 } },
      },
    })
    expect((await issueCertificateIfEarned(userId, courseId)).certificate).toBeNull()

    await prisma.testAttempt.create({ data: { userId, testId: test.id, score: 1, totalMarks: 1, passed: true, answers: {} } })
    await Promise.all([1, 2, 3].map(() => issueCertificateIfEarned(userId, courseId)))
    expect(await prisma.certificate.count()).toBe(1)
  })

  it('starts a re-enrolled student from zero', async () => {
    const { userId, courseId, lessonId } = await courseWithLesson()
    const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000)
    await prisma.enrollment.create({ data: { userId, courseId, enrolledAt: daysAgo(10) } })
    await prisma.lessonProgress.create({ data: { userId, lessonId, completedAt: daysAgo(5) } })
    expect((await completedLessonIds(userId, [courseId])).size).toBe(1)

    await prisma.enrollment.create({ data: { userId, courseId, enrolledAt: daysAgo(1) } })
    expect(await attemptStart(userId, courseId)).toBeTruthy()
    expect((await completedLessonIds(userId, [courseId])).size).toBe(0)
  })
})

import type { Order, Prisma } from '@prisma/client'
import { prisma } from './prisma'
import { sendEmail } from './email'
import { enrolmentEmail } from './emails'
import { notify } from './notifications'
import { resolvePrefs, wants } from './notification-prefs'

/**
 * Marketplace money.
 *
 * A student pays us for a course. If that course belongs to a partner
 * university, the university owes us commission. This module is the only place
 * that decides how much and when — so the rules live in one auditable file
 * rather than scattered through route handlers.
 *
 * UNITS: course fees are stored in RUPEES (`Course.feePerYear`), but orders are
 * stored in PAISE because that's what payment gateways transact in. Every
 * crossing goes through `toPaise` / `toRupees` — never multiply inline.
 */

export const toPaise = (rupees: number) => Math.round(rupees * 100)
export const toRupees = (paise: number) => paise / 100

export type OrderStatus = 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED'
export type CommissionStatus = 'PENDING' | 'CLAIMABLE' | 'INVOICED' | 'PAID' | 'VOID'

type Tx = Prisma.TransactionClient

/**
 * Makes everything that enrols one student in one course take turns, until the
 * surrounding transaction ends. Without it a double-click opens two orders or
 * creates two enrolments.
 */
export async function lockEnrolment(tx: Tx, userId: string, courseId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(7302, hashtext(${`${userId}:${courseId}`}))`
}

/** A second "Enrol again" this soon after the first is a double-click, not a new attempt. */
const REPEAT_CLICK_MS = 60_000

/** The enrolment this request should reuse instead of creating another, if any. */
export async function reusableEnrolment(tx: Tx, userId: string, courseId: string, reenroll?: boolean) {
  const latest = await tx.enrollment.findFirst({
    where: { userId, courseId },
    orderBy: { enrolledAt: 'desc' },
    select: { id: true, enrolledAt: true },
  })
  if (!latest) return null
  return !reenroll || Date.now() - latest.enrolledAt.getTime() < REPEAT_CLICK_MS ? latest : null
}

async function openOrderTx(tx: Tx, userId: string, courseId: string, reenroll?: boolean) {
  const course = await tx.course.findUnique({ where: { id: courseId }, select: { feePerYear: true } })
  if (!course) throw new Error('Course not found')
  const amount = toPaise(course.feePerYear)

  // A deliberate re-enrolment always starts a fresh order (a new attempt); only
  // an ordinary retry reuses the still-open order so double-clicks don't stack.
  // An order opened at an old fee isn't reused: the student pays today's fee.
  if (!reenroll) {
    const pending = await tx.order.findFirst({
      where: { userId, courseId, status: 'PENDING', amount },
      orderBy: { createdAt: 'desc' },
    })
    if (pending) return pending
  }

  return tx.order.create({ data: { userId, courseId, amount, status: 'PENDING' } })
}

/**
 * Opens an order for a course the student intends to buy.
 * Idempotent per (user, course) while an order is still PENDING, so a student
 * hammering "Pay now" doesn't spawn duplicates.
 */
export async function openOrder(userId: string, courseId: string, opts?: { reenroll?: boolean }) {
  return prisma.$transaction(async (tx) => {
    await lockEnrolment(tx, userId, courseId)
    return openOrderTx(tx, userId, courseId, opts?.reenroll)
  })
}

/**
 * Moves an order to PAID, enrols the student and books commission, all or
 * nothing. `fresh` is false when the order was already settled.
 *
 * The status change is the gate: verify, payment.captured and order.paid often
 * arrive within the same moment, and only the one that flips the row continues.
 * A refunded order never becomes paid again, because Razorpay may redeliver an
 * old payment event after the refund.
 */
async function confirmOrderTx(tx: Tx, orderId: string, gatewayPaymentId?: string) {
  const paidAt = new Date()
  const { count } = await tx.order.updateMany({
    where: { id: orderId, status: { notIn: ['PAID', 'REFUNDED'] } },
    data: { status: 'PAID', paidAt, gatewayPaymentId: gatewayPaymentId ?? null },
  })
  const order = await tx.order.findUnique({ where: { id: orderId } })
  if (!order) throw new Error('Order not found')
  if (count === 0) {
    return { fresh: false, order, commission: await tx.commission.findUnique({ where: { orderId } }) }
  }

  const course = await tx.course.findUnique({
    where: { id: order.courseId },
    select: {
      source: true,
      university: { select: { id: true, partnerStatus: true, commissionPct: true, cooloffDays: true } },
    },
  })
  if (!course) throw new Error('Course not found')

  // Enrol on payment — this is the moment access is earned. Each order owns its
  // own enrolment (its attempt) and remembers it.
  let updated = order
  if (!order.enrollmentId) {
    const enrollment = await tx.enrollment.create({
      data: { userId: order.userId, courseId: order.courseId, status: 'ACTIVE' },
      select: { id: true },
    })
    updated = await tx.order.update({ where: { id: orderId }, data: { enrollmentId: enrollment.id } })
  }

  const uni = course.university
  const eligible =
    course.source === 'UNIVERSITY' && uni.partnerStatus === 'ACTIVE' && uni.commissionPct > 0
  if (!eligible) return { fresh: true, order: updated, commission: null }

  const claimableAt = new Date(paidAt)
  claimableAt.setDate(claimableAt.getDate() + uni.cooloffDays)

  const commission = await tx.commission.create({
    data: {
      universityId: uni.id,
      orderId: updated.id,
      // Snapshot both the fee actually paid and the rate. If the partner
      // renegotiates next quarter, already-earned commission must not silently
      // change value.
      courseFee: Math.round(toRupees(order.amount)),
      commissionPct: uni.commissionPct,
      amount: Math.round(order.amount * (uni.commissionPct / 100)),
      status: 'PENDING',
      claimableAt,
    },
  })
  return { fresh: true, order: updated, commission }
}

/** Tells the student they're in. Best-effort, and never part of the payment transaction. */
async function announceEnrolment(order: Order) {
  const course = await prisma.course.findUnique({
    where: { id: order.courseId },
    select: { title: true, university: { select: { name: true } } },
  })
  if (!course) return

  // In-app only here; the richer receipt email below is sent (and preference-gated) separately.
  await notify(
    order.userId,
    {
      type: 'ENROLMENT',
      title: `You're enrolled in ${course.title}`,
      body: `${course.university.name} — pick up from your dashboard whenever you're ready.`,
      url: '/dashboard/learn',
    },
    { email: false },
  )

  // Confirmation + receipt to the student. sendEmail no-ops without
  // RESEND_API_KEY and never throws. Honours the student's "Course & enrolment"
  // email preference.
  const student = await prisma.user.findUnique({
    where: { id: order.userId },
    select: { name: true, email: true, notificationPreference: { select: { channels: true } } },
  })
  if (student && wants(resolvePrefs(student.notificationPreference?.channels), 'ENROLMENT', 'email')) {
    await sendEmail(
      student.email,
      enrolmentEmail({
        name: student.name,
        courseTitle: course.title,
        universityName: course.university.name,
        amountRupees: toRupees(order.amount),
        paymentId: order.gatewayPaymentId ?? undefined,
      }),
    )
  }
}

/**
 * Confirms payment and books the commission we're owed.
 *
 * Called by the payment webhook — NOT by the browser. A client-side "payment
 * succeeded" callback is a claim, not a fact; only the gateway's signed webhook
 * (or a verified checkout signature) may move an order to PAID.
 *
 * Commission is booked only when ALL of these hold:
 *   - the course came from a partner (source = UNIVERSITY)
 *   - that partner is ACTIVE (we don't bill someone still in negotiation)
 *   - a rate has actually been agreed (commissionPct > 0)
 * Our own PLATFORM programmes book nothing — that revenue is already 100% ours.
 *
 * Safe to call any number of times for one order, including at the same moment.
 */
export async function markOrderPaid(orderId: string, gatewayPaymentId?: string) {
  const { fresh, order, commission } = await prisma.$transaction((tx) =>
    confirmOrderTx(tx, orderId, gatewayPaymentId),
  )
  if (fresh) await announceEnrolment(order)
  return { order, commission }
}

/**
 * Enrols without the payment gateway: free courses and the demonstration
 * checkout. Repeated or simultaneous clicks return the same enrolment.
 */
export async function enrolWithoutGateway(
  userId: string,
  courseId: string,
  opts: { reenroll?: boolean; reference?: string } = {},
) {
  const result = await prisma.$transaction(async (tx) => {
    await lockEnrolment(tx, userId, courseId)
    const existing = await reusableEnrolment(tx, userId, courseId, opts.reenroll)
    if (existing) {
      const order = await tx.order.findFirst({ where: { enrollmentId: existing.id } })
      return { created: false, order, commission: null }
    }
    const opened = await openOrderTx(tx, userId, courseId, opts.reenroll)
    const { order, commission } = await confirmOrderTx(tx, opened.id, opts.reference)
    return { created: true, order, commission }
  })
  if (result.created && result.order) await announceEnrolment(result.order)
  return result
}

/**
 * Student refunded in full. Ends the enrolment that payment bought and voids any
 * commission not yet invoiced. Lesson progress is kept, so buying the course
 * again picks up where they left off.
 *
 * If the commission was already invoiced or paid we leave it alone and flag it —
 * clawing money back from a partner mid-invoice is a relationship problem, not
 * something to automate silently.
 */
export async function refundOrder(orderId: string) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.update({
      where: { id: orderId },
      data: { status: 'REFUNDED', refundedAt: new Date() },
    })
    if (order.enrollmentId) await tx.enrollment.deleteMany({ where: { id: order.enrollmentId } })

    const commission = await tx.commission.findUnique({ where: { orderId } })
    if (!commission || commission.status === 'VOID') return { voided: false, needsManualReview: false }

    if (commission.status === 'PENDING' || commission.status === 'CLAIMABLE') {
      await tx.commission.update({ where: { id: commission.id }, data: { status: 'VOID' } })
      return { voided: true, needsManualReview: false }
    }
    return { voided: false, needsManualReview: true }
  })
}

/**
 * Promotes commissions past their cool-off window to CLAIMABLE.
 * Run on a schedule (daily is plenty).
 */
export async function promoteClaimable(now = new Date()) {
  const { count } = await prisma.commission.updateMany({
    where: { status: 'PENDING', claimableAt: { lte: now } },
    data: { status: 'CLAIMABLE' },
  })
  return { promoted: count }
}

/**
 * Batches every claimable commission for one university into a draft invoice.
 * Nothing is sent here — a human reviews the draft before it goes out.
 */
export async function draftPayout(universityId: string, periodStart: Date, periodEnd: Date) {
  const claimable = await prisma.commission.findMany({
    where: {
      universityId,
      status: 'CLAIMABLE',
      payoutId: null,
      createdAt: { gte: periodStart, lte: periodEnd },
    },
    select: { id: true, amount: true },
  })

  if (!claimable.length) return null

  const totalAmount = claimable.reduce((sum, c) => sum + c.amount, 0)

  const payout = await prisma.payout.create({
    data: { universityId, periodStart, periodEnd, totalAmount, status: 'DRAFT' },
  })

  await prisma.commission.updateMany({
    where: { id: { in: claimable.map((c) => c.id) } },
    data: { payoutId: payout.id, status: 'INVOICED' },
  })

  return { payout, count: claimable.length, totalAmount }
}

/** Revenue snapshot for the admin dashboard. */
export async function commissionSummary() {
  const [pending, claimable, invoiced, paid] = await Promise.all(
    (['PENDING', 'CLAIMABLE', 'INVOICED', 'PAID'] as const).map((status) =>
      prisma.commission.aggregate({ where: { status }, _sum: { amount: true }, _count: true }),
    ),
  )

  const box = (a: { _sum: { amount: number | null }; _count: number }) => ({
    amount: a._sum.amount ?? 0,
    count: a._count,
  })

  return {
    pending: box(pending),
    claimable: box(claimable),
    invoiced: box(invoiced),
    paid: box(paid),
    /** Everything booked and not voided — what the business has actually earned. */
    lifetimeEarned:
      (pending._sum.amount ?? 0) +
      (claimable._sum.amount ?? 0) +
      (invoiced._sum.amount ?? 0) +
      (paid._sum.amount ?? 0),
  }
}

// --------------------------------------------------------------- settlements

export interface PartnerLedger {
  universityId: string
  name: string
  shortName: string
  commissionPct: number
  pending: number
  claimable: number
  invoiced: number
  paid: number
  void: number
}

/**
 * Per-partner receivables: how much each university's commissions add up to in
 * each state. Drives the settlement table — pending is accruing, claimable is
 * ready to invoice, invoiced is out the door, paid is collected.
 */
export async function partnerLedgers(): Promise<PartnerLedger[]> {
  const grouped = await prisma.commission.groupBy({
    by: ['universityId', 'status'],
    _sum: { amount: true },
  })
  if (!grouped.length) return []

  const ids = [...new Set(grouped.map((g) => g.universityId))]
  const unis = await prisma.university.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true, shortName: true, commissionPct: true },
  })
  const byId = new Map(unis.map((u) => [u.id, u]))

  const ledgers = new Map<string, PartnerLedger>()
  for (const g of grouped) {
    const uni = byId.get(g.universityId)
    if (!uni) continue
    const led =
      ledgers.get(g.universityId) ??
      ({
        universityId: uni.id,
        name: uni.name,
        shortName: uni.shortName,
        commissionPct: uni.commissionPct,
        pending: 0,
        claimable: 0,
        invoiced: 0,
        paid: 0,
        void: 0,
      } satisfies PartnerLedger)

    const amount = g._sum.amount ?? 0
    if (g.status === 'PENDING') led.pending += amount
    else if (g.status === 'CLAIMABLE') led.claimable += amount
    else if (g.status === 'INVOICED') led.invoiced += amount
    else if (g.status === 'PAID') led.paid += amount
    else if (g.status === 'VOID') led.void += amount

    ledgers.set(g.universityId, led)
  }

  // Biggest outstanding balance first — that's where attention should go.
  return [...ledgers.values()].sort(
    (a, b) => b.claimable + b.invoiced - (a.claimable + a.invoiced),
  )
}

/** How many PENDING commissions have cleared their cool-off and could promote. */
export async function claimableReadyCount(now = new Date()): Promise<number> {
  return prisma.commission.count({
    where: { status: 'PENDING', claimableAt: { lte: now } },
  })
}

/** Marks a payout invoiced. Its commissions are already INVOICED from drafting. */
export async function markPayoutInvoiced(payoutId: string, invoiceNo?: string) {
  return prisma.payout.update({
    where: { id: payoutId },
    data: { status: 'INVOICED', invoiceNo: invoiceNo?.trim() || null },
  })
}

/**
 * Marks a payout collected. Settles its commissions in the same transaction —
 * a paid invoice whose commissions still read INVOICED is a reconciliation bug.
 */
export async function markPayoutPaid(payoutId: string) {
  const payout = await prisma.payout.findUnique({
    where: { id: payoutId },
    select: { id: true, status: true },
  })
  if (!payout) throw new Error('Payout not found')

  const [updated] = await prisma.$transaction([
    prisma.payout.update({
      where: { id: payoutId },
      data: { status: 'PAID', paidAt: new Date() },
    }),
    prisma.commission.updateMany({ where: { payoutId }, data: { status: 'PAID' } }),
  ])
  return updated
}

/** Flags a payout disputed for manual follow-up; leaves its commissions as-is. */
export async function disputePayout(payoutId: string) {
  return prisma.payout.update({ where: { id: payoutId }, data: { status: 'DISPUTED' } })
}

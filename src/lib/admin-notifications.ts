import { prisma } from '@/lib/prisma'

/**
 * The admin bell: everything an operator should act on, newest first.
 *
 * Built from live queues rather than a stored inbox, so an item disappears by
 * itself once the work is done (lead contacted, application reviewed, order
 * shipped). "Unread" is tracked per browser against each item's `at` time —
 * see admin-shell.tsx.
 *
 * Shared by the admin layout (first paint) and /api/admin/notifications (the
 * bell's refresh), so both always agree.
 */
export type AdminNotificationType =
  | 'CALLBACK'
  | 'ENQUIRY'
  | 'APPLICATION'
  | 'PARTNER'
  | 'PROGRAMME_REVIEW'
  | 'BANNER_REVIEW'
  | 'ENROLMENT'
  | 'SHOP_ORDER'

export type AdminNotification = {
  id: string
  type: AdminNotificationType
  title: string
  body: string
  href: string
  /** ISO timestamp of the event, for ordering, "2h ago" and unread state. */
  at: string
}

/** New enrolments are news, not a queue — only show recent ones. */
const ENROLMENT_WINDOW_DAYS = 14
const LIMIT = 25

export async function getAdminNotifications(): Promise<AdminNotification[]> {
  const since = new Date(Date.now() - ENROLMENT_WINDOW_DAYS * 24 * 60 * 60_000)

  const [callbacks, enquiries, applications, partners, programmes, enrolments, orders, banners] =
    await Promise.all([
      prisma.lead.findMany({
        where: { wantsAgent: true, status: { in: ['NEW', 'CONTACTED'] } },
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: {
          id: true,
          name: true,
          phone: true,
          interestedCourseTitle: true,
          agentRequestedAt: true,
          createdAt: true,
        },
      }),
      prisma.lead.findMany({
        where: { wantsAgent: false, status: 'NEW', source: { in: ['directory', 'brochure'] } },
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: {
          id: true,
          name: true,
          interestedCourseTitle: true,
          interestedUniversityName: true,
          createdAt: true,
        },
      }),
      prisma.application.findMany({
        where: { status: { in: ['SUBMITTED', 'UNDER_REVIEW'] } },
        orderBy: { updatedAt: 'desc' },
        take: 10,
        select: {
          id: true,
          status: true,
          updatedAt: true,
          user: { select: { name: true } },
          course: { select: { title: true } },
        },
      }),
      prisma.partnerApplication.findMany({
        where: { status: 'PENDING' },
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: { id: true, universityName: true, contactName: true, createdAt: true },
      }),
      prisma.course.findMany({
        where: { reviewStatus: 'PENDING' },
        orderBy: { submittedAt: 'desc' },
        take: 10,
        select: {
          id: true,
          title: true,
          submittedAt: true,
          updatedAt: true,
          university: { select: { name: true } },
        },
      }),
      prisma.enrollment.findMany({
        where: { enrolledAt: { gte: since } },
        orderBy: { enrolledAt: 'desc' },
        take: 10,
        select: {
          id: true,
          enrolledAt: true,
          user: { select: { name: true } },
          course: { select: { title: true } },
        },
      }),
      prisma.shopOrder.findMany({
        where: { status: 'PAID' },
        orderBy: { paidAt: 'desc' },
        take: 10,
        select: { id: true, orderNumber: true, name: true, total: true, paidAt: true, createdAt: true },
      }),
      prisma.listingBanner.findMany({
        where: { status: 'PENDING' },
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: { id: true, createdAt: true, university: { select: { name: true } } },
      }),
    ])

  const rupees = (paise: number) =>
    `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`

  const items: AdminNotification[] = [
    ...callbacks.map((l) => ({
      id: `callback:${l.id}`,
      type: 'CALLBACK' as const,
      title: `${l.name} wants a callback`,
      body: l.interestedCourseTitle
        ? `Interested in ${l.interestedCourseTitle}`
        : l.phone
          ? `Call ${l.phone}`
          : 'Asked Sarthi for a live counsellor',
      href: '/admin/leads',
      at: (l.agentRequestedAt ?? l.createdAt).toISOString(),
    })),
    ...enquiries.map((l) => ({
      id: `enquiry:${l.id}`,
      type: 'ENQUIRY' as const,
      title: `New enquiry from ${l.name}`,
      body: l.interestedCourseTitle
        ? `${l.interestedCourseTitle}${l.interestedUniversityName ? ` · ${l.interestedUniversityName}` : ''}`
        : l.interestedUniversityName
          ? `Interested in ${l.interestedUniversityName}`
          : 'Asked for admission help on a directory listing',
      href: '/admin/leads?source=directory',
      at: l.createdAt.toISOString(),
    })),
    ...applications.map((a) => ({
      id: `application:${a.id}`,
      type: 'APPLICATION' as const,
      title: `Application from ${a.user.name}`,
      body: `${a.course.title} · ${a.status === 'UNDER_REVIEW' ? 'under review' : 'waiting for review'}`,
      href: `/admin/applications?status=${a.status}`,
      at: a.updatedAt.toISOString(),
    })),
    ...partners.map((p) => ({
      id: `partner:${p.id}`,
      type: 'PARTNER' as const,
      title: `Partner request: ${p.universityName}`,
      body: `From ${p.contactName} · approve or reject`,
      href: '/admin/partners',
      at: p.createdAt.toISOString(),
    })),
    ...programmes.map((c) => ({
      id: `programme:${c.id}`,
      type: 'PROGRAMME_REVIEW' as const,
      title: 'Programme waiting for approval',
      body: `${c.title}${c.university ? ` · ${c.university.name}` : ''}`,
      href: '/admin/reviews',
      at: (c.submittedAt ?? c.updatedAt).toISOString(),
    })),
    ...banners.map((b) => ({
      id: `banner:${b.id}`,
      type: 'BANNER_REVIEW' as const,
      title: 'Banner waiting for approval',
      body: b.university.name,
      href: '/admin/top-listings',
      at: b.createdAt.toISOString(),
    })),
    ...enrolments.map((e) => ({
      id: `enrolment:${e.id}`,
      type: 'ENROLMENT' as const,
      title: `${e.user.name} enrolled`,
      body: e.course.title,
      href: '/admin/enrolments',
      at: e.enrolledAt.toISOString(),
    })),
    ...orders.map((o) => ({
      id: `order:${o.id}`,
      type: 'SHOP_ORDER' as const,
      title: `Shop order ${o.orderNumber} to ship`,
      body: `${o.name} · ${rupees(o.total)} paid`,
      href: '/admin/shop/orders',
      at: (o.paidAt ?? o.createdAt).toISOString(),
    })),
  ]

  return items.sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, LIMIT)
}

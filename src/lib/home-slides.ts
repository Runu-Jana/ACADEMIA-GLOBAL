import type { Prisma } from '@prisma/client'
import { prisma } from './prisma'
import { listedCourseWhere, listedUniversityWhere } from './visibility'
import { getSponsoredRanks } from './top-listing'
import { getApprovedBannerUrls } from './listing-banner'
import { asList } from './utils'

/** The carousel is topped up to this many slides when fewer positions are sold. */
const MIN_SLIDES = 5

const select = {
  id: true, slug: true, name: true, city: true, state: true, rating: true, naacGrade: true, approvals: true,
  _count: { select: { courses: { where: listedCourseWhere } } },
} satisfies Prisma.UniversitySelect

export interface HomeSlide {
  slug: string
  name: string
  place: string
  rating: number
  approvals: string[]
  courseCount: number
  sponsored: boolean
  bannerUrl: string | null
}

/**
 * Universities for the home page carousel: paid positions first, in rank order,
 * then our top universities so the space is never empty. Only paying ones get
 * their own artwork and the Sponsored label.
 */
export async function getHomeSlides(): Promise<HomeSlide[]> {
  const ranks = await getSponsoredRanks()
  const paidIds = [...ranks.keys()]
  const [paid, others, banners] = await Promise.all([
    prisma.university.findMany({ where: { AND: [listedUniversityWhere, { id: { in: paidIds } }] }, select }),
    prisma.university.findMany({
      where: { AND: [listedUniversityWhere, { id: { notIn: paidIds } }] },
      orderBy: [{ featured: 'desc' }, { rating: 'desc' }, { name: 'asc' }],
      take: MIN_SLIDES,
      select,
    }),
    getApprovedBannerUrls(paidIds),
  ])
  paid.sort((a, b) => ranks.get(a.id)! - ranks.get(b.id)!)

  return [...paid, ...others.slice(0, Math.max(0, MIN_SLIDES - paid.length))].map((u) => ({
    slug: u.slug,
    name: u.name,
    place: [u.city, u.state].filter(Boolean).join(', '),
    rating: u.rating,
    approvals: [...(u.naacGrade ? [`NAAC ${u.naacGrade}`] : []), ...asList(u.approvals).filter((a) => !/^NAAC/i.test(a))].slice(0, 3),
    courseCount: u._count.courses,
    sponsored: ranks.has(u.id),
    bannerUrl: banners.get(u.id) ?? null,
  }))
}

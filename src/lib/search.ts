import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { listedCourses, listedUniversities, liveProducts } from '@/lib/visibility'
import { searchTokens } from '@/lib/location-filter'
import { searchExams, type Exam } from '@/lib/exams'
import type { CourseCardData } from '@/components/course/course-card'
import type { ProductCardData } from '@/components/shop/product-card'

/**
 * One universal search across everything a visitor can see: listed courses,
 * listed universities, published shop products and the static exam directory.
 *
 * The single source of truth for both the header typeahead (`/api/search`) and
 * the full `/search` results page, so the two can never drift. Every DB query
 * routes through the visibility gates in `lib/visibility` — an unguarded search
 * would leak a draft product or an unapproved course straight into the results.
 */

/** A university trimmed to what a result row needs — no per-row course count query. */
export type UniversityHit = {
  id: string
  slug: string
  name: string
  shortName: string
  city: string
  state: string
  area: string | null
  rating: number
  reviews: number
}

export type SearchResults = {
  q: string
  courses: CourseCardData[]
  universities: UniversityHit[]
  products: ProductCardData[]
  exams: Exam[]
  /** The query names a state, city or area, so universities should lead the results. */
  placeMatch: boolean
  /** Total hits across every group — drives "no results" and the result count. */
  total: number
}

/** Per-group caps. The typeahead wants a handful; the full page wants a gridful. */
export type SearchLimits = {
  courses?: number
  universities?: number
  products?: number
  exams?: number
}

const TYPEAHEAD_LIMITS: Required<SearchLimits> = {
  courses: 5,
  universities: 3,
  products: 4,
  exams: 4,
}

/** A place search lists every university there; this only guards against a runaway response. */
const PLACE_LIMIT = 200

/** Below two characters a search is all noise — skip the DB round trips. */
export const MIN_QUERY = 2

const courseSelect = {
  id: true, slug: true, title: true, mode: true, stream: true, level: true,
  durationYears: true, feePerYear: true, originalFee: true, discountPct: true,
  rating: true, reviews: true, isUgcEntitled: true, hasPlacement: true, hasLiveClass: true, thumbnailUrl: true,
  university: { select: { name: true, shortName: true, slug: true } },
} satisfies Prisma.CourseSelect

const productSelect = {
  id: true, slug: true, title: true, subtitle: true, kind: true, category: true,
  price: true, mrp: true, stock: true, rating: true, reviews: true,
  author: true, brand: true, imageUrl: true,
} satisfies Prisma.ProductSelect

const universitySelect = {
  id: true, slug: true, name: true, shortName: true, city: true, state: true, area: true,
  rating: true, reviews: true,
} satisfies Prisma.UniversitySelect

function empty(q: string): SearchResults {
  return { q, courses: [], universities: [], products: [], exams: [], placeMatch: false, total: 0 }
}

/** Each word starts a word of the state, city or area ("pun" → Punjab, "mumbai" → Navi Mumbai). */
function placeWhere(tokens: string[]): Prisma.UniversityWhereInput {
  const mode = 'insensitive' as const
  return {
    AND: tokens.map((w) => ({
      OR: (['state', 'city', 'area'] as const).flatMap((field) => [
        { [field]: { startsWith: w, mode } },
        { [field]: { contains: ` ${w}`, mode } },
      ]),
    })),
  }
}

export async function searchAll(rawQ: string, limits: SearchLimits = {}): Promise<SearchResults> {
  const q = rawQ.trim().slice(0, 120)
  if (q.length < MIN_QUERY) return empty(q)

  const take = { ...TYPEAHEAD_LIMITS, ...limits }
  const like = { contains: q, mode: 'insensitive' as const }

  const tokens = searchTokens(q)
  // Two letters ("pu") are too vague to list every matching place for.
  const maybePlace = take.universities > 0 && tokens.some((w) => w.length > 2)

  const [courses, inPlace, named, products] = await Promise.all([
    take.courses > 0
      ? prisma.course.findMany({
          where: listedCourses({
            OR: [
              { title: like },
              { subtitle: like },
              { university: { is: { name: like } } },
            ],
          }),
          select: courseSelect,
          orderBy: [{ featured: 'desc' }, { rating: 'desc' }, { reviews: 'desc' }],
          take: take.courses,
        })
      : [],
    maybePlace
      ? prisma.university.findMany({
          where: listedUniversities(placeWhere(tokens)),
          select: universitySelect,
          orderBy: [{ featured: 'desc' }, { rating: 'desc' }],
          take: PLACE_LIMIT,
        })
      : [],
    take.universities > 0
      ? prisma.university.findMany({
          where: listedUniversities({
            AND: tokens.map((w) => {
              const has = { contains: w, mode: 'insensitive' as const }
              return { OR: [{ name: has }, { shortName: has }, { city: has }, { state: has }, { area: has }] }
            }),
          }),
          select: universitySelect,
          orderBy: [{ featured: 'desc' }, { rating: 'desc' }],
          take: take.universities,
        })
      : [],
    take.products > 0
      ? prisma.product.findMany({
          where: liveProducts({
            OR: [
              { title: like },
              { subtitle: like },
              { author: like },
              { brand: like },
            ],
          }),
          select: productSelect,
          orderBy: [{ featured: 'desc' }, { rating: 'desc' }],
          take: take.products,
        })
      : [],
  ])

  // Everything in the named place, then a few that only match by name.
  const placeIds = new Set(inPlace.map((u) => u.id))
  const universities = [...inPlace, ...named.filter((u) => !placeIds.has(u.id))]

  const exams = take.exams > 0 ? searchExams(q, take.exams) : []

  return {
    q,
    courses,
    universities,
    products,
    exams,
    placeMatch: inPlace.length > 0,
    total: courses.length + universities.length + products.length + exams.length,
  }
}

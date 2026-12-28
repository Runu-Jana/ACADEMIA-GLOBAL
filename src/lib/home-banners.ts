import { z } from 'zod'
import { prisma } from './prisma'
import { FILL_VIEW, MAX_ZOOM } from './banner-view'

/** Banners an admin adds to the home page carousel. Lists never load the pictures. */

export const MAX_HOME_BANNERS = 20
const order = [{ position: 'asc' as const }, { createdAt: 'asc' as const }]

/** Only our own pages or secure addresses, so a banner can never run a script. */
const link = z
  .string()
  .trim()
  .max(500)
  .refine((v) => {
    if (!v) return true
    if (/[\s\\]/.test(v)) return false
    return v.startsWith('/') ? !v.startsWith('//') : /^https:\/\/[^/]+\.[^/]+/i.test(v)
  }, 'Use a page on this site, like /courses, or a full address that starts with https://')
  .transform((v) => v || null)

export const homeBannerSchema = z.object({
  title: z.string().trim().min(3, 'Add a title of at least 3 characters').max(100, 'Keep the title under 100 characters'),
  link: link.default(''),
})

/** How the picture sits in the banner, sent as JSON text. */
export const bannerViewSchema = z.object({
  zoom: z.number().min(0).max(MAX_ZOOM),
  cx: z.number().min(-10).max(10),
  cy: z.number().min(-10).max(10),
})
export function readView(raw: unknown) {
  if (typeof raw !== 'string') return null
  try {
    return bannerViewSchema.safeParse(JSON.parse(raw)).data ?? null
  } catch {
    return null
  }
}

/** The version changes with every edit, so a replaced picture is never served from cache. */
const url = (b: { id: string; updatedAt: Date }) => `/api/home-banners/${b.id}?v=${b.updatedAt.getTime()}`

export async function getHomeBanners({ activeOnly = false } = {}) {
  const rows = await prisma.homeBanner.findMany({
    where: activeOnly ? { active: true } : undefined,
    orderBy: order,
    select: { id: true, title: true, link: true, active: true, updatedAt: true, view: true },
  })
  return rows.map((b) => ({ id: b.id, title: b.title, link: b.link, active: b.active, url: url(b),
    // Whatever picture the editor should open, and how it was last placed.
    sourceUrl: `/api/admin/home-banners/${b.id}/source?v=${b.updatedAt.getTime()}`,
    view: bannerViewSchema.safeParse(b.view).data ?? FILL_VIEW,
  }))
}
export type HomeBannerRow = Awaited<ReturnType<typeof getHomeBanners>>[number]

/** Swaps a banner with its neighbour. Rewrites every position, so gaps and ties can't build up. */
export async function moveHomeBanner(id: string, by: -1 | 1) {
  await prisma.$transaction(async (tx) => {
    // One reorder at a time.
    await tx.$queryRaw`SELECT id FROM "HomeBanner" ORDER BY id FOR UPDATE`
    const ids = (await tx.homeBanner.findMany({ orderBy: order, select: { id: true } })).map((b) => b.id)
    const from = ids.indexOf(id)
    const to = from + by
    if (from < 0 || to < 0 || to >= ids.length) return
    ;[ids[from], ids[to]] = [ids[to], ids[from]]
    for (const [position, bannerId] of ids.entries()) {
      await tx.homeBanner.update({ where: { id: bannerId }, data: { position } })
    }
  })
}

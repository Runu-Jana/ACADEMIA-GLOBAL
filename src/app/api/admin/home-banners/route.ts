import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { BannerError } from '@/lib/listing-banner'
import { getHomeBanners, homeBannerSchema, MAX_HOME_BANNERS, readView } from '@/lib/home-banners'
import { FILL_VIEW } from '@/lib/banner-view'
import { getHomeSlides } from '@/lib/home-slides'
import { badRequest, requireAdminApi, zodMessage } from '../_lib/guard'
import { pictureData, readUpload, tooLarge } from './_lib'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** The admin's banners, and the slides the home page shows right now. */
export async function GET() {
  const { user, response } = await requireAdminApi()
  if (!user) return response
  const [banners, slides] = await Promise.all([getHomeBanners(), getHomeSlides()])
  return NextResponse.json({ banners, slides })
}

/** Adds a banner at the end of the admin's list. */
export async function POST(req: Request) {
  const { user, response } = await requireAdminApi()
  if (!user) return response
  const refused = tooLarge(req)
  if (refused) return refused

  const form = await req.formData().catch(() => null)
  const parsed = homeBannerSchema.safeParse({ title: form?.get('title') ?? '', link: form?.get('link') ?? '' })
  if (!parsed.success) return badRequest(zodMessage(parsed.error))
  const file = form?.get('file')
  if (!(file instanceof File)) return badRequest('Choose a picture for the banner.')
  if ((await prisma.homeBanner.count()) >= MAX_HOME_BANNERS) {
    return badRequest(`You can keep up to ${MAX_HOME_BANNERS} banners. Delete one first.`)
  }

  try {
    const picture = await pictureData(await readUpload(file), readView(form?.get('view')) ?? FILL_VIEW)
    const last = await prisma.homeBanner.aggregate({ _max: { position: true } })
    const banner = await prisma.homeBanner.create({
      data: { ...parsed.data, ...picture, position: (last._max.position ?? -1) + 1 },
      select: { id: true },
    })
    revalidatePath('/')
    return NextResponse.json({ ok: true, id: banner.id }, { status: 201 })
  } catch (err) {
    if (err instanceof BannerError) return badRequest(err.message)
    throw err
  }
}

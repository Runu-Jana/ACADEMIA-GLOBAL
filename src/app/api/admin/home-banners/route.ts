import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { BannerError } from '@/lib/listing-banner'
import { homeBannerSchema, MAX_HOME_BANNERS } from '@/lib/home-banners'
import { badRequest, requireAdminApi, zodMessage } from '../_lib/guard'
import { readImage, tooLarge } from './_lib'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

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
    const image = await readImage(file)
    const last = await prisma.homeBanner.aggregate({ _max: { position: true } })
    const banner = await prisma.homeBanner.create({
      data: { ...parsed.data, image, position: (last._max.position ?? -1) + 1 },
      select: { id: true },
    })
    revalidatePath('/')
    return NextResponse.json({ ok: true, id: banner.id }, { status: 201 })
  } catch (err) {
    if (err instanceof BannerError) return badRequest(err.message)
    throw err
  }
}

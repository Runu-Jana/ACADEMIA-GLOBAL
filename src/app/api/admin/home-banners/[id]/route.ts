import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { BannerError } from '@/lib/listing-banner'
import { homeBannerSchema, moveHomeBanner } from '@/lib/home-banners'
import { badRequest, notFound, requireAdminApi, zodMessage } from '../../_lib/guard'
import { readImage, tooLarge } from '../_lib'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }
const GONE = 'That banner no longer exists.'

/** Changes only what was sent: title, link, file, active (true/false) or move (up/down). */
export async function PATCH(req: Request, { params }: Ctx) {
  const { user, response } = await requireAdminApi()
  if (!user) return response
  const refused = tooLarge(req)
  if (refused) return refused

  const { id } = await params
  if (!(await prisma.homeBanner.findUnique({ where: { id }, select: { id: true } }))) return notFound(GONE)

  const form = await req.formData().catch(() => null)
  if (!form) return badRequest('Nothing to change.')
  const parsed = homeBannerSchema.partial().safeParse({
    title: form.get('title') ?? undefined,
    link: form.get('link') ?? undefined,
  })
  if (!parsed.success) return badRequest(zodMessage(parsed.error))

  const move = form.get('move')
  const active = form.get('active')
  const file = form.get('file')
  try {
    const image = file instanceof File ? await readImage(file) : undefined
    if (move === 'up' || move === 'down') await moveHomeBanner(id, move === 'up' ? -1 : 1)
    const data = {
      ...(form.has('title') && { title: parsed.data.title }),
      ...(form.has('link') && { link: parsed.data.link }),
      ...((active === 'true' || active === 'false') && { active: active === 'true' }),
      ...(image && { image }),
    }
    if (Object.keys(data).length) {
      const { count } = await prisma.homeBanner.updateMany({ where: { id }, data })
      if (!count) return notFound(GONE)
    }
    revalidatePath('/')
    return NextResponse.json({ ok: true })
  } catch (err) {
    if (err instanceof BannerError) return badRequest(err.message)
    throw err
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { user, response } = await requireAdminApi()
  if (!user) return response
  const { id } = await params
  const { count } = await prisma.homeBanner.deleteMany({ where: { id } })
  if (!count) return notFound(GONE)
  revalidatePath('/')
  return NextResponse.json({ ok: true })
}

import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { COURSE_PHOTO } from '@/lib/course-image-rules'
import { CoursePhotoError, processCoursePhoto, removeCoursePhoto, setCoursePhoto } from '@/lib/course-image'
import { badRequest, notFound, requireAdminApi } from '../../../_lib/guard'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }
const courseExists = async (id: string) =>
  Boolean(await prisma.course.findUnique({ where: { id }, select: { id: true } }))

/** Adds or replaces the photo on a course's tile. */
export async function POST(req: Request, { params }: Ctx) {
  const { user, response } = await requireAdminApi()
  if (!user) return response

  // Refuse an oversized body before buffering it (with room for form overhead).
  if (Number(req.headers.get('content-length') ?? 0) > COURSE_PHOTO.maxBytes + 100_000) {
    return NextResponse.json({ error: 'That photo is too large. The limit is 5 MB.' }, { status: 413 })
  }
  const { id } = await params
  if (!(await courseExists(id))) return notFound('That course no longer exists.')

  const file = (await req.formData().catch(() => null))?.get('file')
  if (!(file instanceof File)) return badRequest('Choose a photo to upload.')

  try {
    const url = await setCoursePhoto(id, await processCoursePhoto(Buffer.from(await file.arrayBuffer())))
    revalidatePath('/', 'layout')
    return NextResponse.json({ ok: true, url }, { status: 201 })
  } catch (err) {
    if (err instanceof CoursePhotoError) return badRequest(err.message)
    throw err
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { user, response } = await requireAdminApi()
  if (!user) return response
  const { id } = await params
  if (!(await courseExists(id))) return notFound('That course no longer exists.')
  await removeCoursePhoto(id)
  revalidatePath('/', 'layout')
  return NextResponse.json({ ok: true })
}

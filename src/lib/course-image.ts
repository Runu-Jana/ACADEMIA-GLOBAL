import { prisma } from './prisma'
import { COURSE_PHOTO } from './course-image-rules'

/** A message that is safe to show to the person who uploaded the file. */
export class CoursePhotoError extends Error {}

/**
 * Validates an upload by decoding it, then re-encodes it as a small WebP, so
 * nothing but pixels is kept: no scripts, and no location data from a phone.
 */
export async function processCoursePhoto(input: Buffer): Promise<Buffer> {
  if (!input.length) throw new CoursePhotoError('Choose a photo to upload.')
  if (input.length > COURSE_PHOTO.maxBytes) throw new CoursePhotoError('That photo is too large. The limit is 5 MB.')

  // Loaded here so pages that only show courses never pull in the native module.
  const sharp = (await import('sharp')).default
  const options = { limitInputPixels: 60_000_000 }
  const meta = await sharp(input, options).metadata().catch(() => null)
  if (!meta || !['jpeg', 'png', 'webp'].includes(meta.format ?? '')) {
    throw new CoursePhotoError('Upload a JPG, PNG or WebP photo.')
  }
  const { width, height } = meta.autoOrient
  if (width < COURSE_PHOTO.minWidth || height < COURSE_PHOTO.minHeight) {
    throw new CoursePhotoError(
      `That photo is ${width} × ${height} pixels, which is too small. Use at least ${COURSE_PHOTO.minWidth} × ${COURSE_PHOTO.minHeight}.`,
    )
  }
  try {
    return await sharp(input, options)
      .autoOrient()
      .resize(COURSE_PHOTO.width, COURSE_PHOTO.height, { fit: 'cover', withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer()
  } catch {
    throw new CoursePhotoError('That photo is damaged and could not be read. Try saving it again.')
  }
}

/** Saves or replaces a course's photo. A new id each time gives a new address, so browsers never show the old one. */
export async function setCoursePhoto(courseId: string, data: Buffer): Promise<string> {
  return prisma.$transaction(async (tx) => {
    // Locks the course row, so two uploads at once can't both try to insert.
    await tx.$queryRaw`SELECT id FROM "Course" WHERE id = ${courseId} FOR UPDATE`
    await tx.courseImage.deleteMany({ where: { courseId } })
    const { id } = await tx.courseImage.create({ data: { courseId, data: new Uint8Array(data) }, select: { id: true } })
    const thumbnailUrl = `/api/course-images/${id}`
    await tx.course.update({ where: { id: courseId }, data: { thumbnailUrl } })
    return thumbnailUrl
  })
}

export async function removeCoursePhoto(courseId: string) {
  await prisma.$transaction([
    prisma.courseImage.deleteMany({ where: { courseId } }),
    prisma.course.update({ where: { id: courseId }, data: { thumbnailUrl: null } }),
  ])
}

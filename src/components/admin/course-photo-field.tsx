'use client'

import * as React from 'react'
import { ImagePlus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CourseThumb } from '@/components/course/course-thumb'
import { COURSE_PHOTO } from '@/lib/course-image-rules'

/** What will happen to the photo when the course is saved. */
export type PhotoChange = { kind: 'keep' } | { kind: 'remove' } | { kind: 'new'; file: File; preview: string }

/** Picks a course's tile photo and previews it. Nothing is uploaded until the course is saved. */
export function CoursePhotoField({
  current, change, onChange, stream, title,
}: {
  current: string | null
  change: PhotoChange
  onChange: (change: PhotoChange) => void
  stream: string
  title: string
}) {
  const input = React.useRef<HTMLInputElement>(null)
  const [error, setError] = React.useState('')
  const shown = change.kind === 'new' ? change.preview : change.kind === 'remove' ? null : current

  // Release the previous preview once it is replaced or the form closes.
  const preview = change.kind === 'new' ? change.preview : null
  React.useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // so the same file can be picked again after an error
    if (!file) return
    setError('')
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return setError('Choose a JPG, PNG or WebP photo.')
    if (file.size > COURSE_PHOTO.maxBytes) return setError('That photo is too large. The limit is 5 MB.')

    // Checked here so a small photo is caught before the course is saved.
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.src = url
    const ok = await img.decode().then(() => true, () => false)
    if (!ok || img.naturalWidth < COURSE_PHOTO.minWidth || img.naturalHeight < COURSE_PHOTO.minHeight) {
      URL.revokeObjectURL(url)
      return setError(
        ok
          ? `That photo is ${img.naturalWidth} × ${img.naturalHeight} pixels, which is too small. Use at least ${COURSE_PHOTO.minWidth} × ${COURSE_PHOTO.minHeight}.`
          : 'That photo could not be opened. Try another one.',
      )
    }
    onChange({ kind: 'new', file, preview: url })
  }

  return (
    <section id="photo" className="card-base scroll-mt-20 p-4 sm:p-5">
      <h3 className="text-[15px] font-bold">Course photo</h3>
      <p className="mt-1 text-[12.5px] text-muted-foreground">
        Shown on the course tile. Best size {COURSE_PHOTO.width} × {COURSE_PHOTO.height} pixels, JPG, PNG or WebP, up to 5 MB.
        Without a photo, the tile shows the standard artwork.
      </p>
      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center">
        <CourseThumb stream={stream} title={title || 'Course title'} photo={shown} className="h-36 w-full shrink-0 rounded-xl sm:w-72" />
        <div className="flex flex-wrap gap-2">
          <input
            ref={input} type="file" accept="image/jpeg,image/png,image/webp" onChange={onPick}
            aria-label="Course photo" className="sr-only" tabIndex={-1}
          />
          <Button type="button" variant="outline" onClick={() => input.current?.click()}>
            <ImagePlus aria-hidden className="h-4 w-4" />
            {shown ? 'Change photo' : 'Add photo'}
          </Button>
          {shown && (
            <Button type="button" variant="ghost" onClick={() => onChange(current ? { kind: 'remove' } : { kind: 'keep' })}>
              <Trash2 aria-hidden className="h-4 w-4" />
              Remove
            </Button>
          )}
          {change.kind !== 'keep' && (
            <p role="status" className="w-full text-[12.5px] font-semibold text-muted-foreground">
              {change.kind === 'new' ? 'The photo is added when you save the course.' : 'The photo is removed when you save the course.'}
            </p>
          )}
        </div>
      </div>
      {error && <p role="alert" className="mt-3 text-[12.5px] font-semibold text-red-600 dark:text-red-400">{error}</p>}
    </section>
  )
}

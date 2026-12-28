'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Upload } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

type Banner = { id: string; status: string; rejectReason: string | null; url: string }

const STATE: Record<string, { label: string; tone: 'success' | 'warning' | 'danger' }> = {
  APPROVED: { label: 'Approved', tone: 'success' },
  PENDING: { label: 'Waiting for approval', tone: 'warning' },
  REJECTED: { label: 'Not accepted', tone: 'danger' },
}
const MAX_BYTES = 5 * 1024 * 1024

/** Lets a partner upload, preview and remove the artwork for its sponsored banner. */
export function BannerManager({ banners }: { banners: Banner[] }) {
  const router = useRouter()
  const input = React.useRef<HTMLInputElement>(null)
  const [busy, setBusy] = React.useState<string | null>(null)
  const [error, setError] = React.useState('')

  async function send(key: string, url: string, init: RequestInit) {
    setError('')
    setBusy(key)
    try {
      const res = await fetch(url, init)
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? 'Something went wrong. Please try again.')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(null)
    }
  }

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // so the same file can be picked again after an error
    if (!file) return
    if (file.size > MAX_BYTES) return setError('That image is too large. The limit is 5 MB.')
    const body = new FormData()
    body.set('file', file)
    void send('upload', '/api/partner/banner', { method: 'POST', body })
  }

  return (
    <section className="card-base p-5 sm:p-6">
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-[15px] font-extrabold">Your banner image</h2>
          <p className="mt-1 max-w-xl text-[12.5px] text-muted-foreground">
            Best size 1600 × 400 pixels. JPG, PNG or WebP, up to 5 MB. We check each image before it goes
            live, and it shows while you have a top position. Without one, your name and details are shown.
          </p>
        </div>
        <input
          ref={input} type="file" accept="image/jpeg,image/png,image/webp" onChange={onPick}
          aria-label="Banner image" className="sr-only" tabIndex={-1}
        />
        <Button type="button" variant="outline" className="shrink-0" loading={busy === 'upload'} disabled={busy !== null} onClick={() => input.current?.click()}>
          <Upload aria-hidden className="h-4 w-4" />
          {banners.length ? 'Upload a new image' : 'Upload image'}
        </Button>
      </div>

      {error && <p role="alert" className="mt-3 text-[12.5px] font-semibold text-red-600 dark:text-red-400">{error}</p>}

      {banners.length > 0 && (
        <ul className="mt-5 space-y-5">
          {banners.map((b) => (
            <li key={b.id}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={b.url} alt="Your uploaded banner" width={1600} height={400} className="aspect-[4/1] w-full rounded-xl border border-border object-cover" />
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <Badge tone={STATE[b.status]?.tone}>{STATE[b.status]?.label ?? b.status}</Badge>
                {b.rejectReason && <p className="text-[12.5px] text-muted-foreground">{b.rejectReason}</p>}
                <Button
                  type="button" variant="ghost" size="sm" className="ml-auto" loading={busy === b.id} disabled={busy !== null}
                  onClick={() => {
                    if (window.confirm('Remove this banner image?')) void send(b.id, `/api/partner/banner/${b.id}`, { method: 'DELETE' })
                  }}
                >
                  Remove
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

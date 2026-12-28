'use client'

import * as React from 'react'
import Link from 'next/link'
import { ArrowDown, ArrowUp, Eye, EyeOff, ImagePlus, Pencil, Plus, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/field'
import { FILL_VIEW, type BannerView } from '@/lib/banner-view'
import { BannerCropper } from './banner-cropper'
import type { HomeBannerRow } from '@/lib/home-banners'
import type { HomeSlide } from '@/lib/home-slides'

type Data = { banners: HomeBannerRow[]; slides: HomeSlide[] }
const MAX_BYTES = 5 * 1024 * 1024

async function send(url: string, method: string, body?: FormData): Promise<string | null> {
  try {
    const res = await fetch(url, { method, body })
    if (res.ok) return null
    const data = await res.json().catch(() => ({}))
    return data.error ?? 'Something went wrong. Please try again.'
  } catch {
    return 'Network error. Check your connection and try again.'
  }
}

/** Add, edit, reorder, hide and delete the admin's own home page banners. */
export function HomeBannerManager({ initial }: { initial: Data }) {
  const [{ banners, slides }, setData] = React.useState(initial)
  const [open, setOpen] = React.useState<string | null>(null) // banner id being edited, or "new"
  const [busy, setBusy] = React.useState<string | null>(null)
  const [error, setError] = React.useState('')

  // Fetches the lists itself: with router.refresh() the page sometimes kept
  // showing the old ones until the next click.
  async function reload() {
    try {
      const res = await fetch('/api/admin/home-banners', { cache: 'no-store' })
      if (!res.ok) throw new Error()
      setData(await res.json())
    } catch {
      setError('Your change was saved, but the list could not be updated. Reload this page to see it.')
    }
  }

  async function change(id: string, key: string, method: string, fields: Record<string, string> = {}) {
    setError('')
    setBusy(id + key)
    const body = new FormData()
    for (const [k, v] of Object.entries(fields)) body.set(k, v)
    const problem = await send(`/api/admin/home-banners/${id}`, method, method === 'DELETE' ? undefined : body)
    if (problem) setError(problem)
    else await reload()
    setBusy(null)
  }
  async function done() {
    setError('')
    await reload()
    setOpen(null)
  }

  return (
    <div className="space-y-4">
      <section className="card-base p-4 sm:p-5">
        <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-[15px] font-bold">Your banners</h2>
            <p className="mt-1 text-[12.5px] text-muted-foreground">
              {banners.length ? 'Shown in this order. Use the arrows to change it.' : 'You have not added any banners yet.'}
            </p>
          </div>
          {open !== 'new' && (
            <Button type="button" variant="holo" className="shrink-0" onClick={() => setOpen('new')}>
              <Plus aria-hidden className="h-4 w-4" />
              Add banner
            </Button>
          )}
        </div>

        {error && <p role="alert" className="mt-3 text-[12.5px] font-semibold text-red-600 dark:text-red-400">{error}</p>}
        {open === 'new' && <BannerForm onDone={done} onCancel={() => setOpen(null)} />}

        {banners.length > 0 && (
          <ul className="mt-5 space-y-6">
            {banners.map((b, i) => (
              <li key={b.id}>
                {open === b.id ? (
                  <BannerForm banner={b} onDone={done} onCancel={() => setOpen(null)} />
                ) : (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={b.url} alt="" width={1600} height={400} className={`aspect-[4/1] w-full rounded-xl border border-border object-cover ${b.active ? '' : 'opacity-45'}`} />
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2">
                      <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
                        <p className="flex items-center gap-2 text-[13.5px] font-bold">
                          <span className="truncate">{b.title}</span>
                          <Badge tone={b.active ? 'success' : 'warning'}>{b.active ? 'Showing' : 'Hidden'}</Badge>
                        </p>
                        <p className="truncate text-[12px] text-muted-foreground">{b.link ?? 'No link'}</p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <Button type="button" size="sm" variant="outline" aria-label={`Move ${b.title} up`} disabled={i === 0 || busy !== null} onClick={() => change(b.id, 'up', 'PATCH', { move: 'up' })}>
                          <ArrowUp aria-hidden className="h-4 w-4" />
                        </Button>
                        <Button type="button" size="sm" variant="outline" aria-label={`Move ${b.title} down`} disabled={i === banners.length - 1 || busy !== null} onClick={() => change(b.id, 'down', 'PATCH', { move: 'down' })}>
                          <ArrowDown aria-hidden className="h-4 w-4" />
                        </Button>
                        <Button type="button" size="sm" variant="outline" disabled={busy !== null} onClick={() => setOpen(b.id)}>
                          <Pencil aria-hidden className="h-4 w-4" />
                          Edit
                        </Button>
                        <Button type="button" size="sm" variant="outline" loading={busy === b.id + 'active'} disabled={busy !== null} onClick={() => change(b.id, 'active', 'PATCH', { active: String(!b.active) })}>
                          {b.active ? <EyeOff aria-hidden className="h-4 w-4" /> : <Eye aria-hidden className="h-4 w-4" />}
                          {b.active ? 'Hide' : 'Show'}
                        </Button>
                        <Button
                          type="button" size="sm" variant="ghost" loading={busy === b.id + 'delete'} disabled={busy !== null}
                          onClick={() => { if (window.confirm(`Delete the banner “${b.title}”?`)) void change(b.id, 'delete', 'DELETE') }}
                        >
                          <Trash2 aria-hidden className="h-4 w-4" />
                          Delete
                        </Button>
                      </div>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card-base p-4 sm:p-5">
        <h2 className="text-[15px] font-bold">On the homepage now</h2>
        <p className="mt-1 max-w-2xl text-[12.5px] text-muted-foreground">
          Paid universities come first, then your banners. If there are fewer than 5 in total, top universities fill
          the rest, so adding your own banners replaces them. Paid places are managed in{' '}
          <Link href="/admin/top-listings" className="font-semibold text-primary-600 hover:underline dark:text-primary-300">Top Listings</Link>.
        </p>
        <ol className="mt-4 divide-y divide-border">
          {slides.map((s, i) => (
            <li key={s.id} className="flex items-center gap-3 py-2.5 text-[13px]">
              <span className="w-5 shrink-0 font-bold tabular-nums text-muted-foreground">{i + 1}</span>
              <span className="min-w-0 flex-1 truncate font-semibold">{s.name}</span>
              <Badge tone={s.sponsored ? 'warning' : s.kind === 'custom' ? 'success' : 'primary'}>
                {s.sponsored ? 'Paid place' : s.kind === 'custom' ? 'Your banner' : 'Automatic'}
              </Badge>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}

function BannerForm({ banner, onDone, onCancel }: { banner?: HomeBannerRow; onDone: () => Promise<void>; onCancel: () => void }) {
  const input = React.useRef<HTMLInputElement>(null)
  const [title, setTitle] = React.useState(banner?.title ?? '')
  const [link, setLink] = React.useState(banner?.link ?? '')
  const [picked, setPicked] = React.useState<{ file: File; url: string } | null>(null)
  // Null until the admin moves something, so a new title alone leaves the picture as it is.
  const [view, setView] = React.useState<BannerView | null>(null)
  const [saving, setSaving] = React.useState(false)
  const [error, setError] = React.useState('')
  const shown = picked?.url ?? banner?.sourceUrl

  const url = picked?.url
  React.useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // so the same file can be picked again after an error
    if (!file) return
    setError('')
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return setError('Choose a JPG, PNG or WebP picture.')
    if (file.size > MAX_BYTES) return setError('That image is too large. The limit is 5 MB.')
    setView(null)
    setPicked({ file, url: URL.createObjectURL(file) })
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!shown) return setError('Choose a picture for the banner.')
    setError('')
    setSaving(true)
    const body = new FormData()
    body.set('title', title)
    body.set('link', link)
    if (picked) body.set('file', picked.file)
    if (view) body.set('view', JSON.stringify(view))
    const problem = await send(banner ? `/api/admin/home-banners/${banner.id}` : '/api/admin/home-banners', banner ? 'PATCH' : 'POST', body)
    if (problem) setError(problem)
    else await onDone()
    setSaving(false)
  }

  return (
    <form onSubmit={onSubmit} className="mt-4 space-y-4 rounded-xl border border-border bg-muted/30 p-4">
      <div>
        {shown ? (
          <BannerCropper key={shown} src={shown} view={view ?? (picked ? FILL_VIEW : banner!.view)} onChange={setView} />
        ) : (
          <div className="grid aspect-[4/1] w-full place-items-center rounded-xl border border-dashed border-border text-[12.5px] text-muted-foreground">
            Your picture appears here
          </div>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" onChange={onPick} aria-label="Banner picture" className="sr-only" tabIndex={-1} />
          <Button type="button" variant="outline" onClick={() => input.current?.click()}>
            <ImagePlus aria-hidden className="h-4 w-4" />
            {shown ? 'Change picture' : 'Choose picture'}
          </Button>
          <p className="min-w-0 flex-1 basis-56 text-[12px] text-muted-foreground">
            Best size 1600 × 400 pixels (at least 1200 wide), up to 5 MB. For other shapes, drag and zoom to choose the part to show.
          </p>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        <Field label="Title" required hint="Shown under the picture.">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Admissions open for 2027" minLength={3} maxLength={100} required />
        </Field>
        <Field label="Link" hint="Where the button goes, e.g. /courses. Leave blank for no button.">
          <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="/courses" maxLength={500} />
        </Field>
      </div>
      {error && <p role="alert" className="text-[12.5px] font-semibold text-red-600 dark:text-red-400">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" variant="holo" loading={saving}>{banner ? 'Save banner' : 'Add to homepage'}</Button>
        <Button type="button" variant="ghost" disabled={saving} onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  )
}

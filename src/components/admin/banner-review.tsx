'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

type Banner = { id: string; status: string; university: string; url: string }

/** Approve or reject partners' banner artwork, and take down approved ones. */
export function BannerReview({ banners }: { banners: Banner[] }) {
  if (!banners.length) return null
  return (
    <section className="card-base mb-6 p-5">
      <h2 className="text-[15px] font-extrabold">Banner images</h2>
      <p className="mt-1 text-[12.5px] text-muted-foreground">
        A new image goes live only after you approve it, and only while the university has a top position.
      </p>
      <ul className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-2">
        {banners.map((b) => <BannerRow key={b.id} banner={b} />)}
      </ul>
    </section>
  )
}

function BannerRow({ banner: b }: { banner: Banner }) {
  const router = useRouter()
  const [busy, setBusy] = React.useState(false)
  const [rejecting, setRejecting] = React.useState(false)
  const [reason, setReason] = React.useState('')
  const [error, setError] = React.useState('')
  const pending = b.status === 'PENDING'

  async function review(body: { approve: true } | { approve: false; reason: string }) {
    setError('')
    setBusy(true)
    try {
      const res = await fetch(`/api/admin/listing-banners/${b.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? 'Something went wrong. Please try again.')
      setRejecting(false)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <li>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={b.url} alt={`Banner from ${b.university}`} width={1600} height={400} className="aspect-[4/1] w-full rounded-xl border border-border object-cover" />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <span className="text-[13px] font-bold">{b.university}</span>
        <Badge tone={pending ? 'warning' : 'success'}>{pending ? 'Waiting for approval' : 'Approved'}</Badge>
        {!rejecting && (
          <span className="ml-auto flex gap-2">
            {pending && <Button type="button" size="sm" loading={busy} disabled={busy} onClick={() => review({ approve: true })}>Approve</Button>}
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setRejecting(true)}>
              {pending ? 'Reject' : 'Take down'}
            </Button>
          </span>
        )}
      </div>
      {rejecting && (
        <form
          className="mt-2 flex flex-wrap gap-2"
          onSubmit={(e) => { e.preventDefault(); void review({ approve: false, reason }) }}
        >
          <input
            autoFocus required minLength={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)}
            aria-label="Reason" placeholder="Reason, shown to the university"
            className="h-9 min-w-0 flex-1 basis-52 rounded-lg border border-border bg-background px-3 text-[13px]"
          />
          <Button type="submit" size="sm" loading={busy} disabled={busy}>{pending ? 'Reject' : 'Take down'}</Button>
          <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setRejecting(false)}>Cancel</Button>
        </form>
      )}
      {error && <p role="alert" className="mt-2 text-[12.5px] font-semibold text-red-600 dark:text-red-400">{error}</p>}
    </li>
  )
}

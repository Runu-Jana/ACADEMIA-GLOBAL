'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/field'

type Row = { price: string; days: string; active: boolean }

/** Price list for the paid top positions. Position numbers follow the row order. */
export function ListingSlotsForm({ initial, max }: { initial: Row[]; max: number }) {
  const router = useRouter()
  const [rows, setRows] = React.useState(initial)
  const [busy, setBusy] = React.useState(false)
  const [message, setMessage] = React.useState<{ ok: boolean; text: string } | null>(null)

  const change = (next: Row[]) => {
    setRows(next)
    setMessage(null)
  }
  const patch = (i: number, p: Partial<Row>) => change(rows.map((r, n) => (n === i ? { ...r, ...p } : r)))

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMessage(null)
    try {
      const res = await fetch('/api/admin/top-listings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slots: rows }),
      })
      const data = await res.json().catch(() => ({}))
      setMessage(res.ok ? { ok: true, text: 'Prices saved.' } : { ok: false, text: data.error ?? 'Could not save.' })
      if (res.ok) router.refresh()
    } catch {
      setMessage({ ok: false, text: 'Network error. Check your connection and try again.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="card-base mb-6 p-5">
      <h3 className="text-[15px] font-extrabold">Positions and prices</h3>
      <p className="mt-1 text-[12.5px] text-muted-foreground">
        New prices apply to new bookings only. Untick “On sale” to stop selling a position.
      </p>
      <ul className="mt-4 space-y-3">
        {rows.map((r, i) => (
          <li key={i} className="flex flex-wrap items-end gap-3">
            <span className="flex h-11 w-24 items-center text-[13px] font-bold">Position {i + 1}</span>
            <label className="flex flex-col text-[11px] font-bold text-muted-foreground">
              Price (₹)
              <Input type="number" min="1" step="1" required value={r.price} onChange={(e) => patch(i, { price: e.target.value })} className="mt-1 w-32" />
            </label>
            <label className="flex flex-col text-[11px] font-bold text-muted-foreground">
              Days
              <Input type="number" min="1" max="365" step="1" required value={r.days} onChange={(e) => patch(i, { days: e.target.value })} className="mt-1 w-24" />
            </label>
            <label className="flex h-11 items-center gap-2 text-[13px] font-semibold">
              <input type="checkbox" checked={r.active} onChange={(e) => patch(i, { active: e.target.checked })} className="h-4 w-4 accent-primary-600" />
              On sale
            </label>
            {i === rows.length - 1 && rows.length > 1 && (
              <Button type="button" variant="ghost" size="sm" className="mb-1" onClick={() => change(rows.slice(0, -1))}>
                <Trash2 className="h-3.5 w-3.5" />
                Remove
              </Button>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Button type="submit" loading={busy} disabled={busy}>Save prices</Button>
        {rows.length < max && (
          <Button type="button" variant="outline" onClick={() => change([...rows, { ...rows[rows.length - 1], active: true }])}>
            <Plus className="h-4 w-4" />
            Add position
          </Button>
        )}
        {message && (
          <p role="status" className={message.ok ? 'text-[13px] font-semibold text-emerald-600' : 'text-[13px] font-semibold text-red-600'}>
            {message.text}
          </p>
        )}
      </div>
    </form>
  )
}

'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { openRazorpayCheckout, CHECKOUT_CANCELLED } from '@/lib/payments/checkout'

async function post(url: string, body: unknown) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? 'Something went wrong. Please try again.')
  return data
}

/** Pays for one top position: create → Razorpay checkout → signed verify. */
export function PromoteButton({ rank, price, days, label }: { rank: number; price: number; days: number; label: string }) {
  const router = useRouter()
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState('')

  async function onBook() {
    setError('')
    setBusy(true)
    try {
      const data = await post('/api/partner/promote/create', { rank, price, days })
      if (!data.booked) {
        const paid = await openRazorpayCheckout(data.razorpay)
        await post('/api/partner/promote/verify', {
          razorpayOrderId: paid.razorpay_order_id,
          razorpayPaymentId: paid.razorpay_payment_id,
          signature: paid.razorpay_signature,
        })
      }
      router.push('/partner/promote?booked=1')
      router.refresh()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Your payment could not be completed.'
      setError(message === CHECKOUT_CANCELLED ? 'Payment cancelled. You have not been charged.' : message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <Button type="button" variant={rank === 1 ? 'holo' : 'outline'} className="w-full" loading={busy} disabled={busy} onClick={onBook}>
        {label}
      </Button>
      {error && (
        <p role="alert" className="mt-2 text-[12px] font-semibold text-red-600 dark:text-red-400">{error}</p>
      )}
    </div>
  )
}

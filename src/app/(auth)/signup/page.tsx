import type { Metadata } from 'next'
import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { SignupForm } from './signup-form'

export const metadata: Metadata = { title: 'Sign Up' }

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>
}) {
  // This form only ever creates STUDENT accounts. Someone heading for the
  // partner portal needs the partner application instead — sending them on
  // here would mint a student login the portal then refuses.
  const { next } = await searchParams
  if (next === '/partner' || next?.startsWith('/partner/')) {
    redirect('/for-universities#become-partner')
  }

  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-muted" />}>
      <SignupForm />
    </Suspense>
  )
}

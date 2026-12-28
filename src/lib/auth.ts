import { cache } from 'react'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import bcrypt from 'bcryptjs'
import { prisma } from './prisma'
import { SESSION_COOKIE, SESSION_MAX_AGE } from './constants'
import { signSessionToken, verifySessionToken, type Role, type SessionPayload } from './session'

export type { SessionPayload }

export function hashPassword(password: string) {
  return bcrypt.hash(password, 10)
}

export function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash)
}

export async function createSession(payload: SessionPayload) {
  const token = await signSessionToken(payload)
  const store = await cookies()
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_MAX_AGE,
  })
}

export async function destroySession() {
  const store = await cookies()
  store.delete(SESSION_COOKIE)
}

/**
 * The signed-in session, checked against the database as well as the signature.
 *
 * A signed cookie stays valid for its whole lifetime, so on its own it would
 * keep working after the account is deleted, its role changes, or the password
 * is reset (which people do precisely to lock someone else out).
 */
export const getSession = cache(async (): Promise<SessionPayload | null> => {
  const store = await cookies()
  const token = store.get(SESSION_COOKIE)?.value
  if (!token) return null
  const session = await verifySessionToken(token)
  if (!session) return null

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      role: true,
      name: true,
      email: true,
      passwordResetTokens: {
        where: { usedAt: { not: null } },
        orderBy: { usedAt: 'desc' },
        take: 1,
        select: { usedAt: true },
      },
    },
  })
  if (!user) return null

  const resetAt = user.passwordResetTokens[0]?.usedAt
  if (resetAt && (session.issuedAt ?? 0) < Math.floor(resetAt.getTime() / 1000)) return null

  return { ...session, role: user.role as Role, name: user.name, email: user.email }
})

/** Full user record for the signed-in session, or null. */
export async function getCurrentUser() {
  const session = await getSession()
  if (!session) return null
  return prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      phone: true,
      avatarUrl: true,
      city: true,
      state: true,
      dob: true,
      gender: true,
      createdAt: true,
      // Set only for PARTNER users; null means a partner sign-up still awaiting
      // approval. Student/admin accounts always carry null here.
      universityId: true,
    },
  })
}

export async function requireUser(returnTo = '/dashboard') {
  const user = await getCurrentUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(returnTo)}`)
  return user
}

export async function requireAdmin() {
  const user = await getCurrentUser()
  if (!user) redirect('/login?next=/admin')
  if (user.role !== 'ADMIN') redirect('/dashboard')
  return user
}

/** Home a signed-in user according to their role. Used after login and to bounce
 *  users out of areas that aren't theirs. */
export function homeForRole(role: string): string {
  if (role === 'ADMIN') return '/admin'
  if (role === 'PARTNER') return '/partner'
  return '/dashboard'
}

/**
 * Gate for the partner portal.
 *
 * A PARTNER whose universityId is still null is a pending sign-up — allowed in,
 * but the portal shows them an "under review" state rather than the editor.
 * Non-partners are sent to their own home.
 */
export async function requirePartner(returnTo = '/partner') {
  const user = await getCurrentUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(returnTo)}`)
  // Same reasoning as middleware.ts: a student here needs the partner sign-up.
  if (user.role === 'STUDENT') redirect('/for-universities?from=portal')
  if (user.role !== 'PARTNER') redirect(homeForRole(user.role))
  return user
}

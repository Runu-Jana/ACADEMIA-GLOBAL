import type { Metadata } from 'next'
import { requireAdmin } from '@/lib/auth'
import { getAdminNotifications } from '@/lib/admin-notifications'
import { AdminShell } from '@/components/admin/admin-shell'

export const metadata: Metadata = {
  title: 'Admin Panel',
  robots: { index: false, follow: false },
}

export const dynamic = 'force-dynamic'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // middleware.ts already gates /admin/*; this gives us the typed user record
  // and is the single source of truth for the panel's identity chrome.
  const user = await requireAdmin()

  // First paint of the bell. A layout is not re-rendered on client navigation,
  // so the shell keeps it fresh itself via /api/admin/notifications.
  const notifications = await getAdminNotifications()

  return (
    <AdminShell user={{ name: user.name, email: user.email }} notifications={notifications}>
      {children}
    </AdminShell>
  )
}

import { NextResponse } from 'next/server'
import { requireAdminApi } from '@/app/api/admin/_lib/guard'
import { getAdminNotifications } from '@/lib/admin-notifications'

export const dynamic = 'force-dynamic'

/** The admin bell's refresh. The layout renders once and is not re-run on
 *  client navigation, so the bell polls this to stay current. */
export async function GET() {
  const { response } = await requireAdminApi()
  if (response) return response

  const notifications = await getAdminNotifications()
  return NextResponse.json(
    { notifications },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}

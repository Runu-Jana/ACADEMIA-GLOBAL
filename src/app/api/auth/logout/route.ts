import { destroySession } from '@/lib/auth'

export async function POST() {
  await destroySession()
  // 303 so the browser follows the redirect with GET after the form POST.
  // The path is relative on purpose: behind the hosting proxy req.url is the
  // container's own address (https://localhost:8080), which no browser can open.
  return new Response(null, { status: 303, headers: { Location: '/' } })
}

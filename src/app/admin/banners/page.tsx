import type { Metadata } from 'next'
import Link from 'next/link'
import { requireAdmin } from '@/lib/auth'
import { getHomeBanners } from '@/lib/home-banners'
import { getHomeSlides } from '@/lib/home-slides'
import { PageHeader } from '@/components/admin/admin-ui'
import { HomeBannerManager } from '@/components/admin/home-banner-manager'
import { Badge } from '@/components/ui/badge'

export const metadata: Metadata = { title: 'Homepage Banners' }
export const dynamic = 'force-dynamic'

export default async function HomeBannersPage() {
  await requireAdmin()
  const [banners, slides] = await Promise.all([getHomeBanners(), getHomeSlides()])

  return (
    <>
      <PageHeader title="Homepage Banners" sub="The large sliding banners at the top of the homepage" />
      <div className="space-y-4">
        <HomeBannerManager banners={banners} />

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
    </>
  )
}

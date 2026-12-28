import type { Metadata } from 'next'
import { requireAdmin } from '@/lib/auth'
import { getHomeBanners } from '@/lib/home-banners'
import { getHomeSlides } from '@/lib/home-slides'
import { PageHeader } from '@/components/admin/admin-ui'
import { HomeBannerManager } from '@/components/admin/home-banner-manager'

export const metadata: Metadata = { title: 'Homepage Banners' }
export const dynamic = 'force-dynamic'

export default async function HomeBannersPage() {
  await requireAdmin()
  const [banners, slides] = await Promise.all([getHomeBanners(), getHomeSlides()])

  return (
    <>
      <PageHeader title="Homepage Banners" sub="The large sliding banners at the top of the homepage" />
      <HomeBannerManager initial={{ banners, slides }} />
    </>
  )
}

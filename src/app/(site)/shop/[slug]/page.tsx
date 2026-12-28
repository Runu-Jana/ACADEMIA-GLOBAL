import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import {
  ChevronRight, BookOpen, Package, Truck, ShieldCheck, RefreshCcw, Check, MessageSquare,
} from 'lucide-react'
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth'
import { ProductCard } from '@/components/shop/product-card'
import { ProductGallery } from '@/components/shop/product-gallery'
import { AddToCart } from '@/components/shop/add-to-cart'
import { ProductReviewForm } from '@/components/shop/product-review-form'
import { RecentlyViewed } from '@/components/shop/recently-viewed'
import { Badge } from '@/components/ui/badge'
import { Stars } from '@/components/ui/stars'
import { Reveal } from '@/components/fx/reveal'
import { JsonLd } from '@/components/seo/json-ld'
import { liveProducts, isProductLive } from '@/lib/visibility'
import { breadcrumbLd, productLd } from '@/lib/seo'
import { asList, initials, formatDate } from '@/lib/utils'
import {
  formatPaise, discountPct, stockState, categoryLabel,
  FREE_SHIPPING_OVER,
} from '@/lib/shop'

export const dynamic = 'force-dynamic'

/* ------------------------------------------------------------------ meta */

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const product = await prisma.product.findUnique({
    where: { slug },
    select: {
      title: true, subtitle: true, status: true, kind: true, author: true,
      publisher: true, isbn: true, imageUrl: true, price: true, stock: true,
    },
  })

  if (!product || !isProductLive(product)) {
    return { title: 'Product not found' }
  }

  // Book titles read better in search results with the author appended — it's
  // how buyers actually search ("hc verma physics" style queries).
  const name = product.author ? `${product.title} — ${product.author}` : product.title
  const description = `${product.subtitle} Buy online at ${formatPaise(product.price)}${
    product.stock > 0 ? '' : ' (currently out of stock)'
  }. Free delivery over ${formatPaise(FREE_SHIPPING_OVER)}.`

  return {
    title: name,
    description,
    alternates: { canonical: `/shop/${slug}` },
    openGraph: {
      title: name,
      description,
      url: `/shop/${slug}`,
      type: 'website',
      ...(product.imageUrl ? { images: [{ url: product.imageUrl }] } : {}),
    },
    twitter: {
      card: product.imageUrl ? 'summary_large_image' : 'summary',
      title: name,
      description,
    },
  }
}

/* ------------------------------------------------------------------ page */

/** One row of the bibliographic / specification table. */
function SpecRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[9.5rem_1fr] gap-3 border-b border-border py-2.5 last:border-0 sm:grid-cols-[11rem_1fr]">
      <dt className="text-[12.5px] font-bold text-muted-foreground">{label}</dt>
      <dd className="text-[13.5px] font-medium">{value}</dd>
    </div>
  )
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params

  const product = await prisma.product.findUnique({ where: { slug } })
  if (!product || !isProductLive(product)) notFound()

  const t = await getTranslations('shop')
  const highlights = asList(product.highlights)
  const specs = asList(product.specs)
  const examTags = asList(product.examTags)
  const images = asList(product.images)

  const isBook = product.kind === 'BOOK'
  const off = discountPct(product.price, product.mrp)
  const stock = stockState(product.stock)
  const saving = product.mrp && product.mrp > product.price ? product.mrp - product.price : 0

  // The card-shaped slice the "recently viewed" rail caches and re-renders.
  const cardData = {
    id: product.id, slug: product.slug, title: product.title, subtitle: product.subtitle,
    kind: product.kind, category: product.category, price: product.price, mrp: product.mrp,
    stock: product.stock, rating: product.rating, reviews: product.reviews,
    author: product.author, brand: product.brand, imageUrl: product.imageUrl,
  }

  // Same shelf, excluding this item. Keeps a dead-end page from being a dead end.
  const related = await prisma.product.findMany({
    where: liveProducts({ category: product.category, NOT: { id: product.id } }),
    select: {
      id: true, slug: true, title: true, subtitle: true, kind: true, category: true,
      price: true, mrp: true, stock: true, rating: true, reviews: true,
      author: true, brand: true, imageUrl: true,
    },
    orderBy: [{ featured: 'desc' }, { rating: 'desc' }],
    take: 4,
  })

  // Ratings & reviews. A buyer may review an item they have paid for — one
  // review each, shown pre-filled for editing; both per-user reads are skipped
  // entirely for a signed-out visitor.
  const me = await getCurrentUser()
  const [reviews, purchased, myReview] = await Promise.all([
    prisma.productReview.findMany({
      where: { productId: product.id },
      orderBy: { createdAt: 'desc' },
      take: 8,
      select: {
        id: true, rating: true, body: true, createdAt: true,
        user: { select: { id: true, name: true } },
      },
    }),
    me
      ? prisma.shopOrder.findFirst({
          where: {
            userId: me.id,
            status: { in: ['PAID', 'PACKED', 'SHIPPED', 'DELIVERED'] },
            items: { some: { productId: product.id } },
          },
          select: { id: true },
        })
      : Promise.resolve(null),
    me
      ? prisma.productReview.findUnique({
          where: { userId_productId: { userId: me.id, productId: product.id } },
          select: { rating: true, body: true },
        })
      : Promise.resolve(null),
  ])
  const canReview = Boolean(purchased)

  // Delivery/authenticity promises. Defined once and placed differently per
  // breakpoint — see the two render slots below.
  const promises = (
    <ul className="mt-4 grid gap-2.5 text-[12.5px] text-muted-foreground">
      <li className="flex items-center gap-2">
        <ShieldCheck aria-hidden className="h-4 w-4 shrink-0 text-primary-500" />
        {isBook ? t('detail.promiseGenuineBook') : t('detail.promiseGenuineItem')}
      </li>
      <li className="flex items-center gap-2">
        <Truck aria-hidden className="h-4 w-4 shrink-0 text-primary-500" />
        {t('detail.promiseDelivery', { amount: formatPaise(FREE_SHIPPING_OVER) })}
      </li>
      <li className="flex items-center gap-2">
        <RefreshCcw aria-hidden className="h-4 w-4 shrink-0 text-primary-500" />
        {t('detail.promiseReplacement')}
      </li>
    </ul>
  )

  return (
    <>
      <JsonLd data={productLd(product)} />
      <JsonLd
        data={breadcrumbLd([
          { name: 'Home', path: '/' },
          { name: 'Shop', path: '/shop' },
          { name: categoryLabel(product.category), path: `/shop?category=${product.category}` },
          { name: product.title, path: `/shop/${product.slug}` },
        ])}
      />

      <div className="container py-6 sm:py-8">
        {/* ---------------------------------------------------- breadcrumb */}
        <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-1.5 text-[12.5px] text-muted-foreground">
          <Link href="/" className="hover:text-primary-600">{t('home')}</Link>
          <ChevronRight aria-hidden className="h-3.5 w-3.5" />
          <Link href="/shop" className="hover:text-primary-600">{t('shop')}</Link>
          <ChevronRight aria-hidden className="h-3.5 w-3.5" />
          <Link href={`/shop?category=${product.category}`} className="hover:text-primary-600">
            {t(`category.${product.category}`)}
          </Link>
          <ChevronRight aria-hidden className="h-3.5 w-3.5" />
          <span className="line-clamp-1 font-semibold text-foreground">{product.title}</span>
        </nav>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,22rem)_1fr] lg:gap-10">
          {/* -------------------------------------------------- gallery */}
          <div className="lg:sticky lg:top-24 lg:self-start">
            {/* Carousel + zoom lightbox. Capped and centred on a phone: at full
                width the 3:4 frame came out 357×476, an entire screen before the
                buyer saw a price. Fills the sticky rail again from lg up. */}
            <ProductGallery
              kind={product.kind}
              category={product.category}
              title={product.title}
              author={product.author}
              imageUrl={product.imageUrl}
              images={images}
            />

            {/* On a phone these three lines sat between the cover and the
                title, pushing the price further down; there they render after
                the buy box instead. Rendered in both slots and shown in exactly
                one, so the markup order stays sensible for a screen reader. */}
            <div className="hidden lg:block">{promises}</div>
          </div>

          {/* ----------------------------------------------------- detail */}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="primary">
                {isBook ? <BookOpen className="h-3 w-3" /> : <Package className="h-3 w-3" />}
                {t(`kind.${product.kind}`)}
              </Badge>
              <Link href={`/shop?category=${product.category}`}>
                <Badge tone="default" className="transition-colors hover:border-primary-300">
                  {t(`category.${product.category}`)}
                </Badge>
              </Link>
              {product.featured && <Badge tone="holo">{t('detail.bestseller')}</Badge>}
            </div>

            <h1 className="mt-3 text-balance font-display text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl">
              {product.title}
            </h1>
            <p className="mt-2 text-pretty text-[15px] text-muted-foreground">{product.subtitle}</p>

            {(product.author || product.brand) && (
              <p className="mt-2.5 text-[13.5px]">
                <span className="text-muted-foreground">{isBook ? t('detail.by') : t('detail.brand')}</span>{' '}
                <span className="font-bold">{product.author ?? product.brand}</span>
                {product.publisher && (
                  <span className="text-muted-foreground"> · {product.publisher}</span>
                )}
              </p>
            )}

            {product.reviews > 0 && (
              <div className="mt-3 flex items-center gap-2">
                <Stars rating={product.rating} size={15} showValue={false} />
                <span className="text-[13px] font-bold">{product.rating.toFixed(1)}</span>
                <span className="text-[13px] text-muted-foreground">
                  {t('detail.ratings', { count: product.reviews.toLocaleString('en-IN') })}
                </span>
              </div>
            )}

            {/* ------------------------------------------------- pricing */}
            <div className="mt-5 rounded-2xl border border-border bg-muted/30 p-4">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="text-3xl font-extrabold text-primary-700 dark:text-primary-300">
                  {formatPaise(product.price)}
                </span>
                {product.mrp && product.mrp > product.price && (
                  <>
                    <span className="text-[15px] text-red-600 line-through dark:text-red-400">
                      {formatPaise(product.mrp)}
                    </span>
                    <span className="rounded-md bg-accent-green px-2 py-0.5 text-[12px] font-bold leading-none text-white">
                      {t('detail.off', { off })}
                    </span>
                  </>
                )}
              </div>
              {saving > 0 && (
                <p className="mt-1.5 text-[12.5px] font-semibold text-emerald-600 dark:text-emerald-400">
                  {t('detail.youSave', { amount: formatPaise(saving) })}
                </p>
              )}
              <p className="mt-1 text-[11.5px] text-muted-foreground">{t('detail.taxesIncl')}</p>

              <div className="mt-3 flex items-center gap-2 text-[13px] font-bold">
                {stock === 'OUT' ? (
                  <span className="text-red-600 dark:text-red-400">{t('detail.outOfStock')}</span>
                ) : stock === 'LOW' ? (
                  <span className="text-amber-600 dark:text-amber-400">
                    {t('detail.lowStock', { n: String(product.stock) })}
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                    <Check aria-hidden className="h-4 w-4" />
                    {t('detail.inStock')}
                  </span>
                )}
              </div>

              <div className="mt-4">
                <AddToCart
                  productId={product.id}
                  slug={product.slug}
                  title={product.title}
                  price={product.price}
                  stock={product.stock}
                />
              </div>
            </div>

            <div className="lg:hidden">{promises}</div>

            {/* ---------------------------------------------- highlights */}
            {highlights.length > 0 && (
              <section className="mt-7">
                <h2 className="font-display text-lg font-extrabold tracking-tight">{t('detail.highlights')}</h2>
                <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {highlights.map((h) => (
                    <li key={h} className="flex items-start gap-2 text-[13.5px]">
                      <Check aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-primary-500" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* ------------------------------------------------ exam tags */}
            {examTags.length > 0 && (
              <section className="mt-7">
                <h2 className="font-display text-lg font-extrabold tracking-tight">
                  {t('detail.recommendedFor')}
                </h2>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {examTags.map((tag) => (
                    <Link key={tag} href={`/shop?exam=${encodeURIComponent(tag)}`}>
                      <Badge tone="cyan" className="transition-colors hover:border-primary-300">
                        {tag}
                      </Badge>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {/* ---------------------------------------------- description */}
            <section className="mt-7">
              <h2 className="font-display text-lg font-extrabold tracking-tight">
                {isBook ? t('detail.aboutBook') : t('detail.aboutProduct')}
              </h2>
              <div className="mt-3 space-y-3 text-[14px] leading-relaxed text-muted-foreground">
                {product.description.split('\n').filter(Boolean).map((para, i) => (
                  <p key={i}>{para}</p>
                ))}
              </div>
            </section>

            {/* ---------------------------------------------------- specs */}
            <section className="mt-7">
              <h2 className="font-display text-lg font-extrabold tracking-tight">
                {isBook ? t('detail.bookDetails') : t('detail.specifications')}
              </h2>
              <dl className="mt-3 rounded-2xl border border-border px-4 py-1">
                {isBook ? (
                  <>
                    {product.author && <SpecRow label={t('detail.spec.author')} value={product.author} />}
                    {product.publisher && <SpecRow label={t('detail.spec.publisher')} value={product.publisher} />}
                    {product.edition && <SpecRow label={t('detail.spec.edition')} value={product.edition} />}
                    {product.isbn && (
                      <SpecRow label={t('detail.spec.isbn')} value={<span className="tabular-nums">{product.isbn}</span>} />
                    )}
                    {product.language && <SpecRow label={t('detail.spec.language')} value={product.language} />}
                    {product.pages && <SpecRow label={t('detail.spec.pages')} value={t('detail.spec.pagesValue', { n: String(product.pages) })} />}
                    {product.binding && <SpecRow label={t('detail.spec.binding')} value={product.binding} />}
                    {product.publishedYear && (
                      <SpecRow label={t('detail.spec.published')} value={product.publishedYear} />
                    )}
                  </>
                ) : (
                  <>
                    {product.brand && <SpecRow label={t('detail.spec.brand')} value={product.brand} />}
                    {specs.map((s) => {
                      // Specs are stored as "Label: value" so one column drives both.
                      const idx = s.indexOf(':')
                      const label = idx > 0 ? s.slice(0, idx) : t('detail.spec.detail')
                      const value = idx > 0 ? s.slice(idx + 1).trim() : s
                      return <SpecRow key={s} label={label} value={value} />
                    })}
                  </>
                )}
                {product.sku && <SpecRow label={t('detail.spec.sku')} value={product.sku} />}
                <SpecRow label={t('detail.spec.category')} value={t(`category.${product.category}`)} />
              </dl>
            </section>
          </div>
        </div>

        {/* -------------------------------------------- ratings & reviews */}
        <section className="mt-14">
          <h2 className="mb-4 font-display text-xl font-extrabold tracking-tight">
            {t('reviews.heading')}
          </h2>

          {product.reviews > 0 && (
            <div className="mb-6 flex flex-wrap items-center gap-4 rounded-xl border border-border bg-muted/40 p-4">
              <div className="text-center">
                <span className="block text-3xl font-extrabold leading-none text-primary-700 dark:text-primary-300">
                  {product.rating.toFixed(1)}
                </span>
                <Stars rating={product.rating} showValue={false} className="mt-1.5" />
              </div>
              <div className="text-[13px] text-muted-foreground">
                <p className="font-bold text-foreground">{t('reviews.count', { count: product.reviews })}</p>
                <p>{t('reviews.basedOn')}</p>
              </div>
            </div>
          )}

          {canReview ? (
            <ProductReviewForm productId={product.id} existing={myReview} />
          ) : me ? (
            <p className="mb-5 rounded-xl border border-dashed border-border bg-muted/40 p-4 text-[13px] text-muted-foreground">
              {t('reviews.reviewBuy')}
            </p>
          ) : (
            <p className="mb-5 rounded-xl border border-dashed border-border bg-muted/40 p-4 text-[13px] text-muted-foreground">
              {t.rich('reviews.reviewSignin', {
                link: (chunks) => (
                  <Link
                    href={`/login?next=${encodeURIComponent(`/shop/${product.slug}`)}`}
                    className="font-bold text-primary-600 hover:underline"
                  >
                    {chunks}
                  </Link>
                ),
              })}
            </p>
          )}

          {reviews.length > 0 ? (
            <ul className="space-y-3">
              {reviews.map((r) => (
                <li key={r.id} className="rounded-xl border border-border p-4">
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden
                      className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-holo-sweep text-[11px] font-extrabold text-white"
                    >
                      {initials(r.user.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 truncate text-[13px] font-bold">
                        {r.user.name}
                        {r.user.id === me?.id && (
                          <span className="rounded-full bg-primary-100 px-1.5 py-0.5 text-[10px] font-bold text-primary-700 dark:bg-primary-500/20 dark:text-primary-300">
                            {t('reviews.you')}
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-muted-foreground">{formatDate(r.createdAt)}</p>
                    </div>
                    <Stars rating={r.rating} size={12} showValue={false} />
                  </div>
                  <p className="mt-2.5 text-pretty text-[13px] leading-relaxed text-muted-foreground">
                    {r.body}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex flex-col items-center gap-2 py-8 text-center">
              <MessageSquare aria-hidden className="h-8 w-8 text-muted-foreground/50" />
              <p className="text-[13.5px] font-semibold">{t('reviews.empty')}</p>
            </div>
          )}
        </section>

        {/* ------------------------------------------------------ related */}
        {related.length > 0 && (
          <section className="mt-14">
            <div className="mb-4 flex items-end justify-between gap-3">
              <h2 className="font-display text-xl font-extrabold tracking-tight">
                {t('detail.moreIn', { category: t(`category.${product.category}`) })}
              </h2>
              <Link
                href={`/shop?category=${product.category}`}
                className="text-[13px] font-bold text-primary-600 hover:underline"
              >
                {t('detail.viewAll')}
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-4">
              {related.map((p, i) => (
                <Reveal key={p.id} delay={Math.min(i, 4) * 50}>
                  <ProductCard product={p} />
                </Reveal>
              ))}
            </div>
          </section>
        )}

        {/* -------------------------------------------- recently viewed */}
        <RecentlyViewed current={cardData} />
      </div>
    </>
  )
}

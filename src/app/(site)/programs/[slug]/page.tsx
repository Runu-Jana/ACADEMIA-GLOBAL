import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { ArrowRight, ChevronRight } from 'lucide-react'
import { prisma } from '@/lib/prisma'
import { programs } from '@/lib/programs'
import { liveCourses } from '@/lib/visibility'
import { SectionTitle } from '@/components/ui/card'
import { buttonVariants } from '@/components/ui/button'
import { Aurora } from '@/components/fx/aurora'
import { CourseCard } from '@/components/course/course-card'

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const program = programs.find((p) => p.slug === slug)
  if (!program) return {}
  const t = await getTranslations('home.programs')
  return { title: t(`${program.mkey}.title`), description: t(`${program.mkey}.sub`) }
}

export default async function ProgramPage({ params }: Props) {
  const { slug } = await params
  const program = programs.find((p) => p.slug === slug)
  if (!program) notFound()

  const [t, courses] = await Promise.all([
    getTranslations('home.programs'),
    prisma.course.findMany({
      where: liveCourses({ mode: program.mode }),
      select: {
        id: true, slug: true, title: true, mode: true, stream: true, level: true,
        durationYears: true, feePerYear: true, originalFee: true, discountPct: true,
        rating: true, reviews: true, isUgcEntitled: true, hasPlacement: true, hasLiveClass: true, thumbnailUrl: true,
        university: { select: { name: true, shortName: true, slug: true } },
      },
      orderBy: [{ featured: 'desc' }, { rating: 'desc' }],
      take: 8,
    }),
  ])
  const title = t(`${program.mkey}.title`)

  return (
    <>
      <section className="relative overflow-hidden border-b border-border">
        <Aurora density={3} />
        <div className="container relative py-10 sm:py-14">
          <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-1.5 text-xs text-muted-foreground">
            <Link href="/" className="hover:text-primary-600">{t('details.home')}</Link>
            <ChevronRight className="h-3 w-3" aria-hidden />
            <span aria-current="page" className="font-semibold text-foreground">{title}</span>
          </nav>
          <div className="flex items-center gap-4">
            <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white ${program.ring}`}>
              <program.icon className="h-7 w-7" />
            </span>
            <div className="min-w-0">
              <h1 className="font-display text-3xl font-extrabold sm:text-4xl">{title}</h1>
              <p className="mt-1 text-[15px] text-muted-foreground">{t(`${program.mkey}.sub`)}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="container pt-12">
        <SectionTitle title={t('details.browse')} className="mb-5" />
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {program.links.map((l) => (
            <li key={l.key}>
              <Link
                href={l.href}
                className="card-base group flex h-full items-center justify-between gap-3 p-5 text-sm font-bold transition-shadow hover:shadow-lift"
              >
                {t(`${program.mkey}.${l.key}`)}
                <ArrowRight
                  aria-hidden
                  className={`h-4 w-4 shrink-0 ${program.accent} transition-transform duration-300 group-hover:translate-x-1`}
                />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="container py-12">
        <SectionTitle
          title={t('details.popular')}
          className="mb-5"
          action={
            courses.length > 0 && (
              <Link href={program.ctaHref} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                {t(`${program.mkey}.cta`)}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )
          }
        />
        {courses.length > 0 ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {courses.map((c) => <CourseCard key={c.id} course={c} />)}
          </div>
        ) : (
          <div className="card-base p-8 text-center">
            <p className="text-sm text-muted-foreground">{t('details.empty')}</p>
            <Link href="/courses" className={`${buttonVariants({ variant: 'outline', size: 'sm' })} mt-4`}>
              {t('details.allCourses')}
            </Link>
          </div>
        )}
      </section>
    </>
  )
}

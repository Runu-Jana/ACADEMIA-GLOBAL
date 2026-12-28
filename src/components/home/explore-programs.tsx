'use client'

import * as React from 'react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { Laptop, BookOpen, Building2, Clock, ArrowRight, ChevronDown } from 'lucide-react'
import { SectionTitle } from '@/components/ui/card'
import { TiltCard } from '@/components/fx/tilt-card'
import { Reveal } from '@/components/fx/reveal'
import { cn } from '@/lib/utils'

// Labels/copy live in messages (home.programs.<mkey>.*); icons/hrefs stay here.
const programs = [
  {
    icon: Laptop,
    mkey: 'online',
    accent: 'text-violet-600',
    ring: 'from-violet-500 to-fuchsia-500',
    links: [
      { key: 'ug', href: '/courses?mode=ONLINE&level=UG' },
      { key: 'pg', href: '/courses?mode=ONLINE&level=PG' },
      { key: 'diploma', href: '/courses?mode=ONLINE&level=DIPLOMA' },
      { key: 'certificate', href: '/courses?mode=ONLINE&level=CERTIFICATE' },
    ],
    ctaHref: '/courses?mode=ONLINE',
  },
  {
    icon: BookOpen,
    mkey: 'distance',
    accent: 'text-orange-600',
    ring: 'from-orange-500 to-amber-500',
    links: [
      { key: 'ug', href: '/courses?mode=DISTANCE&level=UG' },
      { key: 'pg', href: '/courses?mode=DISTANCE&level=PG' },
      { key: 'diploma', href: '/courses?mode=DISTANCE&level=DIPLOMA' },
      { key: 'certificate', href: '/courses?mode=DISTANCE&level=CERTIFICATE' },
    ],
    ctaHref: '/courses?mode=DISTANCE',
  },
  {
    icon: Building2,
    mkey: 'regular',
    accent: 'text-emerald-600',
    ring: 'from-emerald-500 to-teal-500',
    links: [
      { key: 'engineering', href: '/courses?mode=REGULAR&stream=ENGINEERING' },
      { key: 'medical', href: '/courses?mode=REGULAR&stream=MEDICAL' },
      { key: 'law', href: '/courses?mode=REGULAR&stream=LAW' },
      { key: 'management', href: '/courses?mode=REGULAR&stream=MANAGEMENT' },
    ],
    ctaHref: '/courses?mode=REGULAR',
  },
  {
    icon: Clock,
    mkey: 'partTime',
    accent: 'text-pink-600',
    ring: 'from-pink-500 to-rose-500',
    links: [
      { key: 'weekend', href: '/courses?mode=PART_TIME' },
      { key: 'evening', href: '/courses?mode=PART_TIME&level=CERTIFICATE' },
      { key: 'hybrid', href: '/courses?mode=HYBRID' },
      { key: 'shortTerm', href: '/courses?level=CERTIFICATE' },
    ],
    ctaHref: '/courses?mode=PART_TIME',
  },
] as const

/** Tiles show only their name; clicking one opens its links and closes the others. */
export function ExplorePrograms() {
  const t = useTranslations('home.programs')
  const baseId = React.useId()
  const [openKey, setOpenKey] = React.useState<string | null>(null)

  return (
    <section className="container py-14">
      <SectionTitle center eyebrow={t('eyebrow')} title={t('title')} sub={t('sub')} />

      <div className="grid items-start gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {programs.map((p, i) => {
          const open = openKey === p.mkey
          const panelId = `${baseId}-${p.mkey}`
          return (
            <Reveal key={p.mkey} delay={i * 80}>
              <TiltCard className="group" intensity={open ? 0 : 8}>
                <div className="card-base holo-ring holo-ring-hover overflow-hidden hover:shadow-lift">
                  <h3>
                    <button
                      type="button"
                      onClick={() => setOpenKey(open ? null : p.mkey)}
                      aria-expanded={open}
                      aria-controls={panelId}
                      className="flex w-full items-center gap-3 rounded-[inherit] p-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500"
                    >
                      <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-muted">
                        <span
                          className={cn(
                            'absolute inset-0 rounded-2xl bg-gradient-to-br transition-opacity duration-500 group-hover:opacity-100',
                            p.ring,
                            open ? 'opacity-100' : 'opacity-0',
                          )}
                        />
                        <p.icon
                          className={cn(
                            'relative h-5 w-5 transition-colors duration-500 group-hover:text-white',
                            open ? 'text-white' : p.accent,
                          )}
                        />
                      </span>
                      <span className={cn('min-w-0 flex-1 text-[15px] font-extrabold', p.accent)}>
                        {t(`${p.mkey}.title`)}
                      </span>
                      <ChevronDown
                        aria-hidden
                        className={cn(
                          'h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-300',
                          open && 'rotate-180',
                        )}
                      />
                    </button>
                  </h3>

                  {/* Stays mounted so the links remain crawlable; `inert` keeps them unfocusable while closed. */}
                  <div
                    id={panelId}
                    inert={!open}
                    className={cn(
                      'grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none',
                      open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
                    )}
                  >
                    <div className="min-h-0 overflow-hidden">
                      <div className="px-5 pb-5">
                        <p className="text-xs leading-snug text-muted-foreground">{t(`${p.mkey}.sub`)}</p>
                        <ul className="mt-3 space-y-0.5 border-t border-border pt-3">
                          {p.links.map((l) => (
                            <li key={l.key}>
                              <Link
                                href={l.href}
                                className="flex items-center justify-between rounded-lg px-2 py-1.5 text-[13px] font-medium text-foreground/85 transition-all hover:bg-muted hover:text-primary-600"
                              >
                                {t(`${p.mkey}.${l.key}`)}
                                <ArrowRight className="h-3 w-3 -translate-x-1 opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-60" />
                              </Link>
                            </li>
                          ))}
                        </ul>
                        <Link
                          href={p.ctaHref}
                          className={cn('mt-3 inline-flex items-center gap-1.5 text-[13px] font-bold transition-all hover:gap-2.5', p.accent)}
                        >
                          {t(`${p.mkey}.cta`)}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              </TiltCard>
            </Reveal>
          )
        })}
      </div>
    </section>
  )
}

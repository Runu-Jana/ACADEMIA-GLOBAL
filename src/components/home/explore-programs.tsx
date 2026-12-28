import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { ArrowRight } from 'lucide-react'
import { SectionTitle } from '@/components/ui/card'
import { TiltCard } from '@/components/fx/tilt-card'
import { Reveal } from '@/components/fx/reveal'
import { programs } from '@/lib/programs'

/** Each tile opens its own details page, /programs/<slug>. */
export async function ExplorePrograms() {
  const t = await getTranslations('home.programs')
  return (
    <section className="container py-14">
      <SectionTitle center eyebrow={t('eyebrow')} title={t('title')} sub={t('sub')} />

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {programs.map((p, i) => (
          <Reveal key={p.mkey} delay={i * 80}>
            <TiltCard className="group h-full" intensity={8}>
              <Link
                href={`/programs/${p.slug}`}
                className="card-base holo-ring holo-ring-hover flex h-full items-start overflow-hidden p-5 hover:shadow-lift"
              >
                <div className="flex w-full items-start gap-3">
                  <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-muted">
                    <span
                      className={`absolute inset-0 rounded-2xl bg-gradient-to-br ${p.ring} opacity-0 transition-opacity duration-500 group-hover:opacity-100`}
                    />
                    <p.icon
                      className={`relative h-5 w-5 ${p.accent} transition-colors duration-500 group-hover:text-white`}
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className={`text-[15px] font-extrabold ${p.accent}`}>{t(`${p.mkey}.title`)}</h3>
                    <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{t(`${p.mkey}.sub`)}</p>
                  </div>
                  <ArrowRight
                    aria-hidden
                    className={`mt-1 h-4 w-4 shrink-0 ${p.accent} transition-transform duration-300 group-hover:translate-x-1`}
                  />
                </div>
              </Link>
            </TiltCard>
          </Reveal>
        ))}
      </div>
    </section>
  )
}

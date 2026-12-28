import { getTranslations } from 'next-intl/server'
import { Bot, Map, Building2, Award, BadgeCheck } from 'lucide-react'

const support = [
  { icon: Bot, key: 'ai' },
  { icon: Map, key: 'roadmap' },
  { icon: Building2, key: 'universities' },
  { icon: Award, key: 'scholarships' },
  { icon: BadgeCheck, key: 'admission' },
] as const

/** "Your Journey, Our Support" strip. The education-level shortcuts live in the footer. */
export async function JourneySupport() {
  const t = await getTranslations('home.journeyPicker')
  return (
    <section className="container pb-4 pt-8 sm:pt-10">
      <div className="holo-ring relative overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-primary-50 to-holo-cyan/10 p-6 shadow-card dark:from-primary-500/10 dark:to-holo-violet/10 sm:p-7">
        <h2 className="relative text-lg font-extrabold">{t('supportHeading')}</h2>
        <ul className="relative mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {support.map(({ icon: Icon, key }) => (
            <li key={key} className="flex items-center gap-2.5 text-[13px] font-semibold">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-surface text-primary-600 shadow-sm dark:bg-slate-800 dark:text-primary-300">
                <Icon className="h-3.5 w-3.5" />
              </span>
              {t(`support.${key}`)}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Building2, TrendingUp, ShieldCheck, UploadCloud, BadgeCheck, Sparkles } from 'lucide-react'
import { getSlotBoard } from '@/lib/top-listing'
import { toRupees } from '@/lib/commission'
import { buttonVariants } from '@/components/ui/button'
import { formatDate, formatINR } from '@/lib/utils'
import { getCurrentUser } from '@/lib/auth'
import { Aurora, GridPattern } from '@/components/fx/aurora'
import { Reveal } from '@/components/fx/reveal'
import { PartnerApplyForm } from './partner-apply-form'

export const metadata: Metadata = {
  title: 'Partner with Shiksha Sarthi',
  description:
    'List your university’s online and distance programmes on Shiksha Sarthi. Reach lakhs of learners across India, submit programmes yourself, and pay only for admissions we send you.',
}

const BENEFITS = [
  {
    icon: TrendingUp,
    title: 'Admissions, not just clicks',
    body: 'Reach learners actively choosing a programme. You pay a commission per confirmed admission — never for traffic.',
  },
  {
    icon: UploadCloud,
    title: 'You own your catalogue',
    body: 'Submit and update your own programmes from a partner portal — or upload a prospectus and let our AI draft them for you.',
  },
  {
    icon: ShieldCheck,
    title: 'Recognised programmes only',
    body: 'A quality bar students trust: every listing is reviewed before it goes live, so your name sits alongside credible peers.',
  },
]

const STEPS = [
  { n: 1, title: 'Apply', body: 'Tell us about your institution and the programmes you offer.' },
  { n: 2, title: 'Get approved', body: 'Our team reviews your institution and activates your partner portal.' },
  { n: 3, title: 'List & go live', body: 'Add programmes yourself; each goes live once reviewed.' },
]

export default async function ForUniversitiesPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>
}) {
  const user = await getCurrentUser()
  // A signed-in partner belongs in their portal, not on the sales page.
  if (user?.role === 'PARTNER') redirect('/partner')
  const slots = await getSlotBoard()
  const { from } = await searchParams
  // Signed in with a student login. The partner application refuses an email
  // that already has an account, so say up front that a different one is needed.
  const studentNotice = user?.role === 'STUDENT'
  const fromPortal = studentNotice && from === 'portal'

  return (
    <div className="relative">
      {/* --------------------------------------------------------------- hero */}
      <section className="relative overflow-hidden border-b border-border bg-gradient-to-br from-primary-950 via-primary-800 to-primary-600 text-white">
        <Aurora palette="holo" density={3} />
        <GridPattern className="opacity-30" />

        <div className="container relative z-10 grid grid-cols-1 items-center gap-10 py-12 sm:py-16 lg:grid-cols-[1.05fr_0.95fr]">
          <Reveal>
            <div>
              <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider backdrop-blur-sm">
                <Building2 className="h-3.5 w-3.5" />
                For Universities & Institutions
              </span>
              <h1 className="text-balance text-3xl font-extrabold leading-tight sm:text-4xl lg:text-[2.9rem]">
                List your programmes where <span className="holo-text-bright">India is choosing</span> to study
              </h1>
              <p className="mt-4 max-w-xl text-pretty text-[15px] text-white/85">
                Shiksha Sarthi connects recognised universities with learners restarting, continuing
                and completing their education. Onboard once, manage your own catalogue, and pay only
                for the admissions we send you.
              </p>

              <ol className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
                {STEPS.map((s) => (
                  <li key={s.n} className="rounded-2xl border border-white/15 bg-white/5 p-3.5 backdrop-blur-sm">
                    <span className="grid h-8 w-8 place-items-center rounded-lg bg-white/15 text-[13px] font-extrabold">
                      {s.n}
                    </span>
                    <p className="mt-2 text-[13.5px] font-bold">{s.title}</p>
                    <p className="mt-0.5 text-[12px] leading-relaxed text-white/70">{s.body}</p>
                  </li>
                ))}
              </ol>
            </div>
          </Reveal>

          {/* ------------------------------------------------------------ form */}
          <Reveal delay={120}>
            <div
              id="become-partner"
              className="card-base holo-ring scroll-mt-24 bg-card/95 p-5 text-foreground shadow-2xl backdrop-blur-sm sm:p-6"
            >
              {studentNotice && (
                <div
                  role="status"
                  className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-[13px] text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200"
                >
                  <p className="font-bold">
                    {fromPortal
                      ? 'This is a student account, not a partner account'
                      : 'You’re signed in with a student account'}
                  </p>
                  {/* div, not p: a <form> inside a <p> is invalid HTML. */}
                  <div className="mt-1">
                    {user!.email} can’t open the Partner Portal. Apply below using a different
                    email (ideally your institution’s) to get a partner login.{' '}
                    <form action="/api/auth/logout" method="post" className="inline">
                      <button type="submit" className="font-bold underline">
                        Sign out
                      </button>
                    </form>
                  </div>
                </div>
              )}
              <div className="mb-4">
                <h2 className="flex items-center gap-2 font-display text-xl font-extrabold tracking-tight">
                  <Sparkles className="h-5 w-5 text-primary-500" />
                  Become a partner
                </h2>
                <p className="mt-1 text-[13px] text-muted-foreground">
                  Takes two minutes. No cost to apply.
                </p>
              </div>
              <PartnerApplyForm />
            </div>
          </Reveal>
        </div>
      </section>

      {/* ----------------------------------------------------------- benefits */}
      <section className="container py-12 sm:py-14">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
          {BENEFITS.map((b, i) => {
            const Icon = b.icon
            return (
              <Reveal key={b.title} delay={i * 70}>
                <div className="card-base holo-ring-hover holo-ring h-full p-5">
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-holo-sweep text-white shadow-glow">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-3.5 text-[15px] font-bold">{b.title}</h3>
                  <p className="mt-1.5 text-pretty text-[13px] leading-relaxed text-muted-foreground">
                    {b.body}
                  </p>
                </div>
              </Reveal>
            )
          })}
        </div>

        {slots.length > 0 && (
          <div id="top-listing" className="card-base mt-10 scroll-mt-24 p-5 sm:p-7">
            <h2 className="text-xl font-extrabold">Get listed at the top</h2>
            <p className="mt-1.5 max-w-2xl text-[13.5px] text-muted-foreground">
              Optional, for partners who want more visibility: book a sponsored banner in the home page
              carousel and at the top of the Universities page, with your own banner image if you have one.
              Position 1 is the first slide.
            </p>
            <ul className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {slots.map((s) => (
                <li key={s.rank} className="rounded-2xl border border-border p-4">
                  <p className="text-[13px] font-bold">Position {s.rank}</p>
                  <p className="mt-1 font-display text-2xl font-extrabold tabular-nums">
                    {formatINR(toRupees(s.price))}
                    <span className="ml-1.5 text-[12px] font-semibold text-muted-foreground">for {s.days} days</span>
                  </p>
                  <p className="mt-1 text-[12px] text-muted-foreground">
                    {s.availableFrom ? `Next available ${formatDate(s.availableFrom)}` : 'Available now'}
                  </p>
                </li>
              ))}
            </ul>
            <div className="mt-5 flex flex-wrap gap-3">
              <a href="#become-partner" className={buttonVariants({ variant: 'primary' })}>List your university</a>
              <a href="/login?next=/partner/promote" className={buttonVariants({ variant: 'outline' })}>
                Already a partner? Book a position
              </a>
            </div>
          </div>
        )}

        <div className="mt-10 flex flex-col items-center gap-2 rounded-2xl border border-border bg-muted/40 p-6 text-center">
          <BadgeCheck className="h-7 w-7 text-primary-500" />
          <p className="max-w-xl text-pretty text-[13.5px] text-muted-foreground">
            Already partnered with us?{' '}
            <a href="/login?next=/partner" className="font-bold text-primary-600 hover:underline">
              Sign in to your partner portal
            </a>{' '}
            to manage your programmes.
          </p>
        </div>
      </section>
    </div>
  )
}

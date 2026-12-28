import Link from 'next/link'
import { ArrowRight, BadgeCheck, MapPin } from 'lucide-react'
import { UniversityMark } from '@/components/course/course-thumb'
import { Stars } from '@/components/ui/stars'
import { cn } from '@/lib/utils'
import type { UniversityCardData } from './university-grid'

/** A paid top position. Always labelled, so students can tell it from an earned ranking. */
export function SponsoredBanner({ u }: { u: UniversityCardData }) {
  return (
    <article className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-primary-950 via-primary-800 to-primary-600 text-white shadow-card">
      <span className="absolute right-4 top-4 rounded-full border border-white/25 bg-primary-950/80 px-2.5 py-0.5 text-[11px] font-bold">
        Sponsored
      </span>
      {u.bannerUrl && (
        // Already sized and compressed on upload, so it skips the image optimizer.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={u.bannerUrl} alt={`${u.name} banner`} width={1600} height={400} className="aspect-[4/1] w-full object-cover" />
      )}
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
        <UniversityMark name={u.name} size={64} className="shrink-0 shadow-soft" />
        <div className="min-w-0 flex-1">
          <h2 className={cn(!u.bannerUrl && 'pr-24', 'text-lg font-extrabold leading-snug sm:text-xl')}>{u.name}</h2>
          <p className="mt-1 flex items-center gap-1 text-[12px] font-semibold text-white/75">
            <MapPin aria-hidden className="h-3.5 w-3.5 shrink-0" />
            {[u.area, u.city, u.state].filter(Boolean).join(', ')}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] font-semibold text-white/90">
            {u.approvals.slice(0, 3).map((a) => (
              <span key={a} className="inline-flex items-center gap-1">
                <BadgeCheck aria-hidden className="h-3.5 w-3.5 text-holo-cyan" />
                {a}
              </span>
            ))}
            <span>{u.courseCount} {u.courseCount === 1 ? 'program' : 'programs'}</span>
            <Stars rating={u.rating} size={12} />
          </div>
        </div>
        <Link
          href={`/universities/${u.slug}`}
          className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-white px-5 text-[13px] font-bold text-primary-800 transition-colors hover:bg-white/90 sm:mt-6"
        >
          View Profile
          <ArrowRight aria-hidden className="h-3.5 w-3.5" />
        </Link>
      </div>
    </article>
  )
}

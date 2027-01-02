'use client'

import * as React from 'react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { ArrowRight, BadgeCheck, ChevronLeft, ChevronRight, MapPin, Pause, Play } from 'lucide-react'
import { UniversityMark } from '@/components/course/course-thumb'
import { Stars } from '@/components/ui/stars'
import { cn } from '@/lib/utils'
import type { HomeSlide } from '@/lib/home-slides'

const SLIDE_MS = 6000
/** Drawn campus scenes in public/campus (1.svg to 5.svg), for slides without their own artwork. */
const SCENES = 5

/**
 * The first thing on the home page. Slides sit in a native scroll-snap row, so
 * swiping works without any gesture code; the timer, arrows and dots only
 * scroll that row.
 */
export function UniversityCarousel({ slides }: { slides: HomeSlide[] }) {
  const t = useTranslations('home.carousel')
  const track = React.useRef<HTMLUListElement>(null)
  const [index, setIndex] = React.useState(0)
  const [playing, setPlaying] = React.useState(true)
  const [held, setHeld] = React.useState(false) // pointer over it, or focus inside

  const goTo = React.useCallback((i: number) => {
    const el = track.current
    if (!el) return
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollTo({ left: ((i + slides.length) % slides.length) * el.clientWidth, behavior: still ? 'auto' : 'smooth' })
  }, [slides.length])

  // Nothing moves by itself for people who asked their device for less motion.
  React.useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setPlaying(false)
  }, [])

  React.useEffect(() => {
    if (!playing || held || slides.length < 2) return
    const timer = setTimeout(() => {
      if (!document.hidden) goTo(index + 1)
    }, SLIDE_MS)
    // Coming back to the tab restarts the wait that was skipped while hidden.
    const onShow = () => { if (!document.hidden) goTo(index + 1) }
    document.addEventListener('visibilitychange', onShow)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onShow)
    }
  }, [playing, held, index, slides.length, goTo])

  function onScroll() {
    const el = track.current
    if (el?.clientWidth) setIndex(Math.min(slides.length - 1, Math.round(el.scrollLeft / el.clientWidth)))
  }

  const arrow =
    'absolute top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/95 text-primary-900 shadow-lift transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary-400 sm:grid'

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label={t('label')}
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={(e) => { if (e.target.matches(':focus-visible')) setHeld(true) }}
      onBlur={() => setHeld(false)}
    >
      <div className="relative">
        <ul
          ref={track}
          onScroll={onScroll}
          className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {slides.map((s, i) => (
            <li
              key={s.id}
              aria-roledescription="slide"
              aria-label={t('slideOf', { n: i + 1, total: slides.length })}
              inert={i !== index}
              className="flex w-full shrink-0 snap-center snap-always"
            >
              <Slide s={s} first={i === 0} scene={(i % SCENES) + 1} />
            </li>
          ))}
        </ul>
        {slides.length > 1 && (
          <>
            <button type="button" aria-label={t('prev')} onClick={() => goTo(index - 1)} className={cn(arrow, 'left-3 2xl:left-6')}>
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button type="button" aria-label={t('next')} onClick={() => goTo(index + 1)} className={cn(arrow, 'right-3 2xl:right-6')}>
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}
      </div>

      {slides.length > 1 && (
        <div className="mt-2 flex items-center justify-center">
          {slides.map((s, i) => (
            <button
              key={s.id}
              type="button"
              onClick={() => goTo(i)}
              aria-label={t('goTo', { name: s.name })}
              aria-current={i === index}
              className="grid h-8 place-items-center px-1.5"
            >
              <span className={cn('h-2 rounded-full transition-all', i === index ? 'w-6 bg-primary-600' : 'w-2 bg-slate-300 dark:bg-slate-600')} />
            </button>
          ))}
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            aria-label={playing ? t('pause') : t('play')}
            className="ml-1 grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:text-foreground"
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </button>
        </div>
      )}
    </div>
  )
}

function Slide({ s, first, scene }: { s: HomeSlide; first: boolean; scene: number }) {
  const t = useTranslations('home.carousel')
  return (
    <article
      className={cn(
        'relative flex w-full flex-col bg-gradient-to-br from-primary-950 via-primary-800 to-primary-600 text-white',
        !s.bannerUrl && 'bg-none bg-primary-950',
      )}
    >
      {/* Always labelled, so students can tell a paid place from an earned one. */}
      {s.sponsored && (
        <span className="absolute right-4 top-4 z-10 rounded-full border border-white/25 bg-primary-950/80 px-2.5 py-0.5 text-[11px] font-bold">
          {t('sponsored')}
        </span>
      )}
      {/* Partner artwork is sized and compressed on upload and the scenes are SVG,
          so neither goes through the image optimizer. */}
      {s.bannerUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={s.bannerUrl} alt="" width={1600} height={400}
          loading={first ? 'eager' : 'lazy'} fetchPriority={first ? 'high' : 'auto'}
          className="aspect-[4/1] w-full object-cover"
        />
      ) : (
        // The scene always sits behind the text. On phones it fills the top of the
        // slide, centred on the building, and fades down into the slide's own dark
        // colour. From sm up it sits against the right edge and fades to the left;
        // on screens wider than the drawing it keeps its shape.
        <div className="absolute inset-x-0 top-0 h-4/5 sm:inset-y-0 sm:left-auto sm:right-0 sm:aspect-[40/13] sm:h-auto sm:min-h-full sm:max-w-full">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/campus/${scene}.svg`} alt="" width={1600} height={520}
            loading={first ? 'eager' : 'lazy'} fetchPriority={first ? 'high' : 'auto'}
            className="h-full w-full object-cover object-[82%_50%] sm:object-right"
          />
          <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-primary-950 from-5% via-primary-950/70 via-[40%] to-transparent to-[72%] sm:hidden" />
          <div aria-hidden className="absolute inset-0 hidden bg-gradient-to-r from-primary-950 from-15% via-primary-950/85 via-[48%] to-transparent to-[78%] sm:block lg:via-primary-950/80 lg:via-[40%] lg:to-[62%]" />
        </div>
      )}
      <div
        className={cn(
          // Lines up with the page's content column; the side padding clears the arrows.
          'relative mx-auto flex w-full max-w-[1360px] flex-1 flex-col gap-4 p-5 sm:px-16 2xl:px-8',
          s.bannerUrl ? 'justify-center sm:flex-row sm:items-center sm:justify-start sm:py-5' : 'min-h-[420px] justify-end sm:min-h-[340px] sm:items-start sm:justify-center sm:py-10 lg:min-h-[400px] 2xl:min-h-[480px]',
        )}
      >
        {s.kind === 'university' && <UniversityMark name={s.name} size={52} className="shadow-soft" />}
        <div className={cn('min-w-0', s.bannerUrl ? 'sm:flex-1' : 'sm:max-w-[48%]')}>
          <h2 className={cn('text-balance font-display font-extrabold leading-tight', s.bannerUrl ? 'text-lg sm:text-xl' : 'text-2xl sm:text-4xl lg:text-[2.75rem]')}>
            {s.name}
          </h2>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px] font-semibold text-white/90 empty:hidden">
            {s.place && (
              <span className="inline-flex items-center gap-1">
                <MapPin aria-hidden className="h-3.5 w-3.5 shrink-0" />
                {s.place}
              </span>
            )}
            {s.approvals.map((a) => (
              <span key={a} className="inline-flex items-center gap-1">
                <BadgeCheck aria-hidden className="h-3.5 w-3.5 text-holo-cyan" />
                {a}
              </span>
            ))}
            {s.courseCount > 0 && <span>{t('programs', { count: s.courseCount })}</span>}
            {s.rating > 0 && <Stars rating={s.rating} size={12} />}
          </div>
        </div>
        {s.href && (
          <Link
            href={s.href}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 self-stretch rounded-xl bg-white px-5 text-[13.5px] font-bold text-primary-800 transition-colors hover:bg-white/90 sm:self-auto"
          >
            {t(s.kind === 'custom' ? 'more' : 'view')}
            <ArrowRight aria-hidden className="h-4 w-4" />
          </Link>
        )}
      </div>
    </article>
  )
}

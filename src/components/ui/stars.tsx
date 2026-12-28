import { Star } from 'lucide-react'
import { cn } from '@/lib/utils'

export function Stars({
  rating,
  count,
  size = 13,
  className,
  showValue = true,
}: {
  rating: number
  count?: number
  size?: number
  className?: string
  showValue?: boolean
}) {
  const full = Math.floor(rating)
  const hasHalf = rating - full >= 0.25 && rating - full < 0.75
  const rounded = rating - full >= 0.75 ? full + 1 : full

  return (
    <span className={cn('inline-flex items-center gap-1', className)}>
      <span className="inline-flex" aria-hidden>
        {Array.from({ length: 5 }, (_, i) => {
          const filled = i < rounded || (hasHalf && i === full)
          return (
            <Star
              key={i}
              width={size}
              height={size}
              className={cn(
                filled ? 'fill-amber-400 text-amber-400' : 'fill-transparent text-slate-300 dark:text-slate-600',
              )}
              strokeWidth={2}
            />
          )
        })}
      </span>
      {showValue && <span className="text-[13px] font-bold">{rating.toFixed(1)}</span>}
      {count !== undefined && (
        <span className="text-xs text-muted-foreground">({count.toLocaleString('en-IN')})</span>
      )}
      <span className="sr-only">{rating.toFixed(1)} out of 5</span>
    </span>
  )
}

/**
 * A course's stars from student reviews. Before the first review it shows the
 * admin's rating, labelled as ours so nobody takes it for students' opinion, or "New".
 */
export function CourseRating({ rating, reviews, showCount, size, className }: {
  rating: number
  reviews: number
  showCount?: boolean
  size?: number
  className?: string
}) {
  if (reviews > 0) return <Stars rating={rating} count={showCount ? reviews : undefined} size={size} className={className} />
  if (rating > 0) {
    return (
      <span title="Rated by Shiksha Sarthi. No student reviews yet." className={cn('inline-flex items-center gap-1 whitespace-nowrap', className)}>
        <Star aria-hidden width={size ?? 13} height={size ?? 13} className="fill-amber-400 text-amber-400" />
        <span className="text-[13px] font-bold">{rating.toFixed(1)}</span>
        <span className="text-[11px] font-medium opacity-75">Our rating</span>
      </span>
    )
  }
  return (
    <span title="No student reviews yet" className={cn('inline-flex items-center text-[12px] font-bold text-emerald-700 dark:text-emerald-300', className)}>
      New
    </span>
  )
}

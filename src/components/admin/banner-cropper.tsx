'use client'

import * as React from 'react'
import { Expand, Maximize2, Move, ZoomIn, ZoomOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { FILL_VIEW, FRAME, MAX_ZOOM, minZoom, placePicture, type BannerView } from '@/lib/banner-view'

const pct = (n: number, of: number) => `${(n / of) * 100}%`

/** Shows the banner exactly as it will look, and lets the admin drag and zoom the picture in it. */
export function BannerCropper({ src, view, onChange }: { src: string; view: BannerView; onChange: (v: BannerView) => void }) {
  const frame = React.useRef<HTMLDivElement>(null)
  const img = React.useRef<HTMLImageElement>(null)
  const drag = React.useRef<{ x: number; y: number; left: number; top: number } | null>(null)
  const [size, setSize] = React.useState<{ width: number; height: number } | null>(null)
  const [dragging, setDragging] = React.useState(false)

  const measure = React.useCallback(() => {
    const el = img.current
    if (el?.naturalWidth) setSize({ width: el.naturalWidth, height: el.naturalHeight })
  }, [])
  // A cached picture can finish loading before React attaches onLoad.
  React.useEffect(measure, [measure, src])

  const p = size && placePicture(size, view)
  const least = size ? minZoom(size) : 1
  const hasWholeOption = least < 0.995

  /** Moves the picture so its corner is at (left, top), in frame pixels. */
  function moveTo(left: number, top: number) {
    if (!size || !p) return
    onChange(placePicture(size, {
      zoom: p.view.zoom,
      cx: (FRAME.width / 2 - left) / p.width,
      cy: (FRAME.height / 2 - top) / p.height,
    }).view)
  }
  function zoomTo(zoom: number) {
    if (size && p) onChange(placePicture(size, { ...p.view, zoom }).view)
  }

  function onPointerDown(e: React.PointerEvent) {
    if (!p || !e.isPrimary || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY, left: p.left, top: p.top }
    setDragging(true)
  }
  function onPointerMove(e: React.PointerEvent) {
    const from = drag.current
    if (!from || !e.isPrimary || !frame.current) return
    const perPixel = FRAME.width / frame.current.clientWidth
    moveTo(from.left + (e.clientX - from.x) * perPixel, from.top + (e.clientY - from.y) * perPixel)
  }
  function onPointerEnd() {
    drag.current = null
    setDragging(false)
  }
  function onKeyDown(e: React.KeyboardEvent) {
    const step = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[e.key]
    if (!step || !p) return
    e.preventDefault()
    moveTo(p.left + step[0], p.top + step[1])
  }

  return (
    <div>
      <div
        ref={frame}
        role="group"
        tabIndex={0}
        aria-label="Banner picture position. Drag, or use the arrow keys, to move the picture."
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onKeyDown={onKeyDown}
        className={`relative aspect-[4/1] w-full touch-none select-none overflow-hidden rounded-xl border border-border bg-muted [container-type:inline-size] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary-400 ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
      >
        {/* The same blurred fill the server draws around a picture that doesn't cover the frame. */}
        {p && p.view.zoom < 1 && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full scale-105 object-cover [filter:blur(1.9cqw)]" />
        )}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={img} src={src} alt="" draggable={false} onLoad={measure}
          className={`pointer-events-none absolute max-w-none ${p ? '' : 'opacity-0'}`}
          style={p ? { left: pct(p.left, FRAME.width), top: pct(p.top, FRAME.height), width: pct(p.width, FRAME.width), height: pct(p.height, FRAME.height) } : undefined}
        />
        {p && !dragging && (
          <span className="pointer-events-none absolute bottom-2 left-1/2 hidden sm:inline-flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-black/65 px-3 py-1 text-[11.5px] font-semibold text-white">
            <Move aria-hidden className="h-3.5 w-3.5" />
            Drag to move
          </span>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-3">
        <label className="flex min-w-0 flex-1 basis-56 items-center gap-2.5 text-muted-foreground">
          <span className="sr-only">Zoom</span>
          <ZoomOut aria-hidden className="h-4 w-4 shrink-0" />
          <input
            type="range" min={0} max={100} disabled={!p}
            // Whole steps: a zoom like 0.4444… can round to just under the minimum,
            // and the browser then silently refuses to submit the form.
            value={p ? Math.round(((p.view.zoom - least) / (MAX_ZOOM - least)) * 100) : 0}
            onChange={(e) => zoomTo(least + (Number(e.target.value) / 100) * (MAX_ZOOM - least))}
            className="h-8 min-w-0 flex-1 cursor-pointer accent-primary-600"
          />
          <ZoomIn aria-hidden className="h-4 w-4 shrink-0" />
        </label>
        <div className="flex flex-wrap gap-1.5">
          <Button type="button" size="sm" variant="outline" disabled={!p} onClick={() => onChange(FILL_VIEW)}>
            <Expand aria-hidden className="h-4 w-4" />
            Fill banner
          </Button>
          {hasWholeOption && (
            <Button type="button" size="sm" variant="outline" onClick={() => onChange({ ...FILL_VIEW, zoom: least })}>
              <Maximize2 aria-hidden className="h-4 w-4" />
              Show whole picture
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

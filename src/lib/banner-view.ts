/**
 * How a picture sits inside the banner frame. Used by the editor in the browser
 * and by the server that draws the final banner, so the two always match.
 */
export interface BannerView {
  /** 1 fills the frame exactly; smaller shows more of the picture, larger zooms in. */
  zoom: number
  /** The point of the picture at the middle of the frame, from 0 to 1. */
  cx: number
  cy: number
}

export const FRAME = { width: 1600, height: 400 }
export const MAX_ZOOM = 3
export const FILL_VIEW: BannerView = { zoom: 1, cx: 0.5, cy: 0.5 }

type Size = { width: number; height: number }
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
const fillScale = (p: Size) => Math.max(FRAME.width / p.width, FRAME.height / p.height)

/** The zoom at which the whole picture is visible. */
export const minZoom = (p: Size) => Math.min(FRAME.width / p.width, FRAME.height / p.height) / fillScale(p)

/**
 * Where the picture goes, in frame pixels. A picture larger than the frame always
 * covers it, a smaller one always stays inside. `view` is the input, corrected.
 */
export function placePicture(picture: Size, view: BannerView) {
  const zoom = clamp(view.zoom, minZoom(picture), MAX_ZOOM)
  const scale = fillScale(picture) * zoom
  const width = picture.width * scale
  const height = picture.height * scale
  const axis = (frame: number, size: number, centre: number) =>
    clamp(frame / 2 - centre * size, Math.min(0, frame - size), Math.max(0, frame - size))
  const left = axis(FRAME.width, width, view.cx)
  const top = axis(FRAME.height, height, view.cy)
  return {
    left, top, width, height, scale,
    view: { zoom, cx: (FRAME.width / 2 - left) / width, cy: (FRAME.height / 2 - top) / height },
  }
}

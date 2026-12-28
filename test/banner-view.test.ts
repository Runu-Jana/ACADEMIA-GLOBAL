import { describe, it, expect } from 'vitest'
import sharp from 'sharp'
import { FILL_VIEW, FRAME, minZoom, placePicture } from '@/lib/banner-view'
import { drawBanner, prepareSource } from '@/lib/home-banner-image'
import { readView } from '@/lib/home-banners'

const tall = { width: 1200, height: 1200 }
/** Red top half, blue bottom half. */
const picture = async () =>
  prepareSource(await sharp({ create: { ...tall, channels: 3, background: '#ff0000' } })
    .composite([{ input: { create: { width: 1200, height: 600, channels: 3, background: '#0000ff' } }, left: 0, top: 600 }])
    .png().toBuffer())
const colourAt = async (image: Buffer, left: number, top: number) => {
  const { data } = await sharp(image).extract({ left, top, width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true })
  return data[0] > 150 ? 'red' : data[2] > 150 ? 'blue' : 'mixed'
}

describe('banner picture editor', () => {
  it('never leaves a gap when zoomed in, and never loses a picture that is smaller than the frame', () => {
    const far = placePicture(tall, { zoom: 2, cx: 9, cy: -9 })
    expect(far.top).toBeCloseTo(0)
    expect(far.left).toBeCloseTo(FRAME.width - far.width)
    const whole = placePicture(tall, { zoom: 0, cx: 9, cy: 0.5 })
    expect(whole.view.zoom).toBeCloseTo(minZoom(tall))
    expect(whole).toMatchObject({ width: 400, height: 400, left: 0 })
  })

  it('draws the part the admin chose', async () => {
    const source = await picture()
    for (const [cy, colour] of [[0, 'red'], [1, 'blue']] as const) {
      const image = await drawBanner(source, { ...FILL_VIEW, cy })
      expect(await sharp(image).metadata()).toMatchObject({ format: 'webp', ...FRAME })
      expect(await colourAt(image, 800, 200)).toBe(colour)
    }
  })

  it('shows the whole picture over a blurred background', async () => {
    const image = await drawBanner(await picture(), { ...FILL_VIEW, zoom: 0 })
    expect(await sharp(image).metadata()).toMatchObject(FRAME)
    expect(await colourAt(image, 800, 20)).toBe('red')
    expect(await colourAt(image, 800, 380)).toBe('blue')
  })

  it('handles odd sizes and extreme placements', async () => {
    const odd = await prepareSource(await sharp({ create: { width: 1201, height: 303, channels: 3, background: '#0f0' } }).jpeg().toBuffer())
    for (const zoom of [0, 0.997, 1, 1.013, 3]) for (const c of [0, 0.337, 1]) {
      expect(await sharp(await drawBanner(odd, { zoom, cx: c, cy: c })).metadata()).toMatchObject(FRAME)
    }
  })

  it('ignores a placement that makes no sense', () => {
    for (const bad of ['', 'x', 'null', '{"zoom":99,"cx":0,"cy":0}', '{"zoom":"1"}', undefined]) expect(readView(bad)).toBeNull()
  })
})

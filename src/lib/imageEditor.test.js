import { describe, expect, it } from 'vitest'
import {
  DEFAULT_ADJUSTMENTS,
  DEFAULT_CROP,
  applyImageAdjustments,
  cropPixelRect,
  fitDimensions,
  flipCrop,
  normalizeAdjustments,
  normalizeCrop,
  rotateCrop,
  rotateDimensions,
} from './imageEditor.js'
import {
  findMarkdownImages,
  markdownImageMarkup,
  removeMarkdownImage,
  replaceMarkdownImage,
  safeImageAlt,
} from './markdownImages.js'

function pixels(rgba) {
  return new Uint8ClampedArray(rgba)
}

describe('image adjustments', () => {
  it('leaves pixels untouched when every adjustment is zero', () => {
    const input = pixels([10, 20, 30, 255])
    applyImageAdjustments(input, DEFAULT_ADJUSTMENTS)
    expect(Array.from(input)).toEqual([10, 20, 30, 255])
  })

  it('brightens and darkens pixels', () => {
    const bright = pixels([100, 100, 100, 255])
    applyImageAdjustments(bright, { brightness: 50 })
    expect(bright[0]).toBeGreaterThan(150)
    const dark = pixels([150, 150, 150, 255])
    applyImageAdjustments(dark, { brightness: -50 })
    expect(dark[0]).toBeLessThan(100)
  })

  it('increases saturation and produces grayscale at -100', () => {
    const vivid = pixels([160, 100, 100, 255])
    applyImageAdjustments(vivid, { saturation: 60 })
    expect(vivid[0] - vivid[1]).toBeGreaterThan(60)

    const gray = pixels([200, 100, 50, 255])
    applyImageAdjustments(gray, { saturation: -100 })
    expect(gray[0]).toBe(gray[1])
    expect(gray[1]).toBe(gray[2])
  })

  it('warms and cools colors and applies fade', () => {
    const warm = pixels([120, 120, 120, 255])
    applyImageAdjustments(warm, { warmth: 40 })
    expect(warm[0]).toBeGreaterThan(warm[2])

    const cool = pixels([120, 120, 120, 255])
    applyImageAdjustments(cool, { warmth: -40 })
    expect(cool[2]).toBeGreaterThan(cool[0])

    const faded = pixels([0, 0, 0, 255])
    applyImageAdjustments(faded, { fade: 100 })
    expect(faded[0]).toBeCloseTo(62, 0)
    expect(faded[3]).toBe(255)
  })

  it('clamps and normalizes adjustment values', () => {
    expect(normalizeAdjustments({ brightness: 500, contrast: -999, fade: -4, warmth: 12.6 })).toEqual({
      brightness: 100,
      contrast: -100,
      saturation: 0,
      warmth: 13,
      fade: 0,
    })
    expect(normalizeAdjustments({})).toEqual(DEFAULT_ADJUSTMENTS)
  })
})

describe('image geometry and crop', () => {
  it('swaps dimensions on quarter turns', () => {
    expect(rotateDimensions(800, 600, 90)).toEqual({ width: 600, height: 800 })
    expect(rotateDimensions(800, 600, 180)).toEqual({ width: 800, height: 600 })
    expect(rotateDimensions(800, 600, 270)).toEqual({ width: 600, height: 800 })
    expect(rotateDimensions(800, 600, -90)).toEqual({ width: 600, height: 800 })
  })

  it('fits output dimensions under the maximum edge', () => {
    expect(fitDimensions(4000, 2000, 2000)).toEqual({ width: 2000, height: 1000 })
    expect(fitDimensions(800, 600, 2000)).toEqual({ width: 800, height: 600 })
    expect(fitDimensions(10, 10, 2000)).toEqual({ width: 10, height: 10 })
  })

  it('normalizes and clamps crop rectangles', () => {
    const clamped = normalizeCrop({ x: -1, y: 2, width: 0, height: 99 })
    expect(clamped.x).toBe(0)
    expect(clamped.y).toBeCloseTo(0.95, 5)
    expect(clamped.width).toBeCloseTo(0.05, 5)
    expect(clamped.height).toBeCloseTo(0.05, 5)
    expect(cropPixelRect({ x: 0.25, y: 0.5, width: 0.5, height: 0.5 }, 400, 200)).toEqual({
      x: 100,
      y: 100,
      width: 200,
      height: 100,
    })
  })

  it('rotates and flips crop rectangles in oriented space', () => {
    const crop = { x: 0.1, y: 0.2, width: 0.3, height: 0.4 }
    const cw = rotateCrop(crop, 'cw')
    expect(cw.x).toBeCloseTo(0.4, 5)
    expect(cw.y).toBeCloseTo(0.1, 5)
    expect(cw.width).toBeCloseTo(0.4, 5)
    expect(cw.height).toBeCloseTo(0.3, 5)
    const roundTrip = rotateCrop(cw, 'ccw')
    expect(roundTrip.x).toBeCloseTo(crop.x, 5)
    expect(roundTrip.y).toBeCloseTo(crop.y, 5)
    expect(roundTrip.width).toBeCloseTo(crop.width, 5)
    expect(roundTrip.height).toBeCloseTo(crop.height, 5)

    const flippedX = flipCrop(crop, 'x')
    expect(flippedX.x).toBeCloseTo(0.6, 5)
    expect(flippedX.y).toBeCloseTo(0.2, 5)
    expect(flippedX.width).toBeCloseTo(0.3, 5)
    expect(flippedX.height).toBeCloseTo(0.4, 5)
    const flippedY = flipCrop(crop, 'y')
    expect(flippedY.x).toBeCloseTo(0.1, 5)
    expect(flippedY.y).toBeCloseTo(0.4, 5)
    expect(flipCrop(flipCrop(crop, 'x'), 'x').x).toBeCloseTo(crop.x, 5)
  })
})

describe('markdown image helpers', () => {
  const src = 'data:image/png;base64,AAAA'

  it('finds, replaces and removes markdown images', () => {
    const markdown = `Before\n\n![diagram](${src})\n\nAfter`
    const images = findMarkdownImages(markdown)
    expect(images).toHaveLength(1)
    expect(images[0]).toMatchObject({ alt: 'diagram', src })
    expect(markdown.slice(images[0].start, images[0].end)).toBe(`![diagram](${src})`)

    const replaced = replaceMarkdownImage(markdown, images[0], 'data:image/webp;base64,BBBB')
    expect(replaced).toContain('![diagram](data:image/webp;base64,BBBB)')
    expect(replaced).toContain('Before')
    expect(replaced).toContain('After')

    const removed = removeMarkdownImage(markdown, images[0])
    expect(removed).toBe('Before\n\nAfter')
  })

  it('sanitizes alt text and handles missing images safely', () => {
    expect(safeImageAlt('a [b] c')).toBe('a b c')
    expect(markdownImageMarkup(src, 'x')).toBe(`![x](${src})`)
    expect(replaceMarkdownImage('plain text', { start: 0, end: 3, src }, src)).toBe('plain text')
    expect(findMarkdownImages('no images')).toEqual([])
  })

  it('finds and preserves resized and aligned HTML img tags', () => {
    const html = `<img src="${src}" alt="diagram" width="300" height="200" data-align="center" />`
    const markdown = `Before\n\n${html}\n\nAfter`
    const images = findMarkdownImages(markdown)
    expect(images).toHaveLength(1)
    expect(images[0]).toMatchObject({
      kind: 'html',
      alt: 'diagram',
      src,
      width: 300,
      height: 200,
      align: 'center',
    })
    expect(
      markdownImageMarkup(src, 'diagram', { width: 300, height: 200, align: 'center' })
    ).toBe(html)
    const replaced = replaceMarkdownImage(markdown, images[0], 'data:image/webp;base64,BBBB')
    expect(replaced).toContain(
      '<img src="data:image/webp;base64,BBBB" alt="diagram" width="300" height="200" data-align="center" />'
    )
    expect(removeMarkdownImage(markdown, images[0])).toBe('Before\n\nAfter')
  })

  it('stores free horizontal offsets and preserves them when replacing the image', () => {
    const html = `<img src="${src}" alt="diagram" width="300" height="200" data-offset="0.37" />`
    const markdown = `Before\n\n${html}\n\nAfter`
    const images = findMarkdownImages(markdown)
    expect(images).toHaveLength(1)
    expect(images[0]).toMatchObject({
      offset: 0.37,
      align: undefined,
      width: 300,
      height: 200,
    })
    expect(
      markdownImageMarkup(src, 'diagram', { width: 300, height: 200, offset: 0.37 })
    ).toBe(html)
    const replaced = replaceMarkdownImage(markdown, images[0], 'data:image/webp;base64,BBBB')
    expect(replaced).toContain('data-offset="0.37"')
  })
})

describe('markdown image escaping', () => {
  it('finds and rewrites images with spaced sources and bracketed alt text', () => {
    const md = 'a ![x \\[1\\]](<my img.png> "t") b'
    const [img] = findMarkdownImages(md)
    expect(img.src).toBe('my img.png')
    expect(img.alt).toBe('x [1]')
    expect(img.raw).toBe('![x \\[1\\]](<my img.png> "t")')
    expect(markdownImageMarkup('my img.png', 'x [1]')).toBe('![x \\[1\\]](<my%20img.png>)')
    const out = replaceMarkdownImage(md, img, 'new.png')
    expect(out).toBe('a ![x \\[1\\]](new.png "t") b')
  })
})

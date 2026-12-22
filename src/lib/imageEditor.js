export const MAX_OUTPUT_EDGE = 2400
export const MIN_CROP = 0.05

export const DEFAULT_ADJUSTMENTS = Object.freeze({
  brightness: 0,
  contrast: 0,
  saturation: 0,
  warmth: 0,
  fade: 0,
})

export const ADJUSTMENT_CONTROLS = [
  { id: 'brightness', label: 'Brightness', min: -100, max: 100 },
  { id: 'contrast', label: 'Contrast', min: -100, max: 100 },
  { id: 'saturation', label: 'Saturation', min: -100, max: 100 },
  { id: 'warmth', label: 'Warmth', min: -100, max: 100 },
  { id: 'fade', label: 'Fade', min: 0, max: 100 },
]

export const IMAGE_PRESETS = [
  { id: 'original', label: 'Original', values: { ...DEFAULT_ADJUSTMENTS } },
  {
    id: 'vivid',
    label: 'Vivid',
    values: { brightness: 0, contrast: 18, saturation: 35, warmth: 0, fade: 0 },
  },
  {
    id: 'warm',
    label: 'Warm',
    values: { brightness: 5, contrast: 0, saturation: 5, warmth: 38, fade: 0 },
  },
  {
    id: 'cool',
    label: 'Cool',
    values: { brightness: 5, contrast: 0, saturation: 0, warmth: -38, fade: 0 },
  },
  {
    id: 'mono',
    label: 'Mono',
    values: { brightness: 0, contrast: 12, saturation: -100, warmth: 0, fade: 0 },
  },
  {
    id: 'sepia',
    label: 'Sepia',
    values: { brightness: 6, contrast: 6, saturation: -70, warmth: 62, fade: 12 },
  },
  {
    id: 'fade',
    label: 'Fade',
    values: { brightness: 4, contrast: -8, saturation: -12, warmth: 0, fade: 45 },
  },
]

export const DEFAULT_CROP = Object.freeze({ x: 0, y: 0, width: 1, height: 1 })

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

function finiteNumber(value, fallback) {
  const number = Number(value)
  return Number.isFinite(number) ? number : fallback
}

export function normalizeAdjustments(raw = {}) {
  return {
    brightness: clamp(Math.round(finiteNumber(raw.brightness, 0)), -100, 100),
    contrast: clamp(Math.round(finiteNumber(raw.contrast, 0)), -100, 100),
    saturation: clamp(Math.round(finiteNumber(raw.saturation, 0)), -100, 100),
    warmth: clamp(Math.round(finiteNumber(raw.warmth, 0)), -100, 100),
    fade: clamp(Math.round(finiteNumber(raw.fade, 0)), 0, 100),
  }
}

export function adjustmentsEqual(a, b) {
  const left = normalizeAdjustments(a)
  const right = normalizeAdjustments(b)
  return ADJUSTMENT_CONTROLS.every((control) => left[control.id] === right[control.id])
}

export function normalizeCrop(raw = {}) {
  const x = clamp(finiteNumber(raw.x, 0), 0, 1 - MIN_CROP)
  const y = clamp(finiteNumber(raw.y, 0), 0, 1 - MIN_CROP)
  const width = clamp(finiteNumber(raw.width, 1), MIN_CROP, 1 - x)
  const height = clamp(finiteNumber(raw.height, 1), MIN_CROP, 1 - y)
  return { x, y, width, height }
}

export function rotateDimensions(width, height, rotation = 0) {
  const normalized = ((finiteNumber(rotation, 0) % 360) + 360) % 360
  return normalized === 90 || normalized === 270
    ? { width: height, height: width }
    : { width, height }
}

/** Rotate a normalized crop rectangle around the oriented image. */
export function rotateCrop(crop, direction = 'cw') {
  const c = normalizeCrop(crop)
  if (direction === 'ccw') {
    return normalizeCrop({ x: c.y, y: 1 - c.x - c.width, width: c.height, height: c.width })
  }
  return normalizeCrop({ x: 1 - c.y - c.height, y: c.x, width: c.height, height: c.width })
}

export function flipCrop(crop, axis = 'x') {
  const c = normalizeCrop(crop)
  if (axis === 'y') return normalizeCrop({ ...c, y: 1 - c.y - c.height })
  return normalizeCrop({ ...c, x: 1 - c.x - c.width })
}

export function cropPixelRect(crop, width, height) {
  const c = normalizeCrop(crop)
  const sourceW = Math.max(1, Math.round(width))
  const sourceH = Math.max(1, Math.round(height))
  const x = clamp(Math.round(c.x * sourceW), 0, sourceW - 1)
  const y = clamp(Math.round(c.y * sourceH), 0, sourceH - 1)
  const rectWidth = clamp(Math.round(c.width * sourceW), 1, sourceW - x)
  const rectHeight = clamp(Math.round(c.height * sourceH), 1, sourceH - y)
  return { x, y, width: rectWidth, height: rectHeight }
}

export function fitDimensions(width, height, maxEdge = MAX_OUTPUT_EDGE) {
  const safeWidth = Math.max(1, Math.round(width))
  const safeHeight = Math.max(1, Math.round(height))
  const scale = Math.min(1, maxEdge / Math.max(safeWidth, safeHeight, 1))
  return {
    width: Math.max(1, Math.round(safeWidth * scale)),
    height: Math.max(1, Math.round(safeHeight * scale)),
  }
}

/**
 * Apply brightness, contrast, saturation, warmth and fade in place to RGBA
 * pixel data. Kept canvas-free so the math is covered by unit tests.
 */
export function applyImageAdjustments(imageData, rawAdjustments) {
  const adjustments = normalizeAdjustments(rawAdjustments)
  const data = imageData.data || imageData
  if (
    adjustments.brightness === 0 &&
    adjustments.contrast === 0 &&
    adjustments.saturation === 0 &&
    adjustments.warmth === 0 &&
    adjustments.fade === 0
  ) {
    return imageData
  }

  const brightness = adjustments.brightness * 1.2
  const contrast = adjustments.contrast * 1.28
  const contrastFactor = (259 * (contrast + 255)) / (255 * (259 - contrast))
  const saturationFactor = 1 + adjustments.saturation / 100
  const warmth = adjustments.warmth * 0.6
  const fade = adjustments.fade / 100
  const fadeScale = 1 - 0.35 * fade
  const fadeLift = 62 * fade

  for (let i = 0; i < data.length; i += 4) {
    let r = data[i] + brightness
    let g = data[i + 1] + brightness
    let b = data[i + 2] + brightness

    r = (r - 128) * contrastFactor + 128
    g = (g - 128) * contrastFactor + 128
    b = (b - 128) * contrastFactor + 128

    if (saturationFactor !== 1) {
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b
      r = luma + (r - luma) * saturationFactor
      g = luma + (g - luma) * saturationFactor
      b = luma + (b - luma) * saturationFactor
    }

    if (warmth !== 0) {
      r += warmth
      b -= warmth
    }

    if (fade > 0) {
      r = r * fadeScale + fadeLift
      g = g * fadeScale + fadeLift
      b = b * fadeScale + fadeLift
    }

    data[i] = r
    data[i + 1] = g
    data[i + 2] = b
  }
  return imageData
}

function getImageSize(image) {
  const width = Math.round(finiteNumber(image?.naturalWidth || image?.width, 0))
  const height = Math.round(finiteNumber(image?.naturalHeight || image?.height, 0))
  if (width < 1 || height < 1) throw new Error('Invalid image dimensions')
  return { width, height }
}

function createCanvas(width, height) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  return canvas
}

function getContext(canvas) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Canvas unavailable')
  return ctx
}

function drawTransformed(ctx, source, sourceW, sourceH, targetW, targetH, options) {
  const rotation = ((finiteNumber(options.rotation, 0) % 360) + 360) % 360
  const oriented = rotateDimensions(sourceW, sourceH, rotation)
  const scaleX = targetW / oriented.width
  const scaleY = targetH / oriented.height
  ctx.save()
  ctx.translate(targetW / 2, targetH / 2)
  // Scale in target (oriented) axes before rotating so 90/270 deg never swaps scaleX/scaleY.
  ctx.scale(scaleX * (options.flipX ? -1 : 1), scaleY * (options.flipY ? -1 : 1))
  ctx.rotate((rotation * Math.PI) / 180)
  ctx.drawImage(source, -sourceW / 2, -sourceH / 2, sourceW, sourceH)
  ctx.restore()
}

function hasTransparency(ctx, width, height) {
  try {
    const data = ctx.getImageData(0, 0, width, height).data
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 255) return true
    }
  } catch {
    return false
  }
  return false
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob || null), type, quality)
    } catch {
      resolve(null)
    }
  })
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(reader.error || new Error('Failed to read image'))
    reader.readAsDataURL(blob)
  })
}

export function loadImageForEditing(src) {
  return new Promise((resolve, reject) => {
    if (typeof Image === 'undefined' || !src) {
      reject(new Error('Could not load image'))
      return
    }
    const image = new Image()
    image.decoding = 'async'
    // Remote and protocol-relative images must opt into CORS so canvas pixels can be read.
    if (/^(https?:)?\/\//i.test(String(src))) image.crossOrigin = 'anonymous'
    let settled = false
    image.onload = () => {
      if (settled) return
      settled = true
      const width = image.naturalWidth || image.width
      const height = image.naturalHeight || image.height
      if (!width || !height) reject(new Error('Invalid image dimensions'))
      else resolve(image)
    }
    image.onerror = () => {
      if (settled) return
      settled = true
      reject(new Error('Could not load image'))
    }
    image.src = src
  })
}

/** Draw the full oriented image with adjustments into a preview canvas. */
export function renderImagePreview(
  canvas,
  image,
  { rotation = 0, flipX = false, flipY = false, adjustments = DEFAULT_ADJUSTMENTS, maxEdge = 1200 } = {}
) {
  const natural = getImageSize(image)
  const oriented = rotateDimensions(natural.width, natural.height, rotation)
  const size = fitDimensions(oriented.width, oriented.height, maxEdge)
  canvas.width = size.width
  canvas.height = size.height
  const ctx = getContext(canvas)
  drawTransformed(ctx, image, natural.width, natural.height, size.width, size.height, {
    rotation,
    flipX,
    flipY,
  })
  if (typeof ctx.getImageData === 'function') {
    try {
      const imageData = ctx.getImageData(0, 0, size.width, size.height)
      applyImageAdjustments(imageData, adjustments)
      ctx.putImageData(imageData, 0, 0)
    } catch (err) {
      throw new Error(`Could not read image pixels: ${err?.message || err}`)
    }
  }
  return size
}

/**
 * Render the final edited image: orient, crop, resize, apply adjustments and
 * encode as WebP (with alpha-safe PNG or white-matted JPEG fallback) data URL.
 */
export async function renderEditedImage(
  image,
  {
    width,
    height,
    crop = DEFAULT_CROP,
    rotation = 0,
    flipX = false,
    flipY = false,
    adjustments = DEFAULT_ADJUSTMENTS,
  } = {}
) {
  const natural = getImageSize(image)
  const normalizedRotation = ((finiteNumber(rotation, 0) % 360) + 360) % 360
  const oriented = rotateDimensions(natural.width, natural.height, normalizedRotation)
  const rect = cropPixelRect(crop, oriented.width, oriented.height)
  const fallback = fitDimensions(rect.width, rect.height, MAX_OUTPUT_EDGE)
  const outWidth = clamp(
    Math.round(finiteNumber(width, fallback.width)),
    1,
    MAX_OUTPUT_EDGE
  )
  const outHeight = clamp(
    Math.round(finiteNumber(height, fallback.height)),
    1,
    MAX_OUTPUT_EDGE
  )

  const orientedCanvas = createCanvas(oriented.width, oriented.height)
  const canvas = createCanvas(outWidth, outHeight)
  try {
    const orientedCtx = getContext(orientedCanvas)
    drawTransformed(
      orientedCtx,
      image,
      natural.width,
      natural.height,
      oriented.width,
      oriented.height,
      { rotation: normalizedRotation, flipX, flipY }
    )

    const ctx = getContext(canvas)
    ctx.drawImage(
      orientedCanvas,
      rect.x,
      rect.y,
      rect.width,
      rect.height,
      0,
      0,
      outWidth,
      outHeight
    )

    if (typeof ctx.getImageData === 'function') {
      const imageData = ctx.getImageData(0, 0, outWidth, outHeight)
      applyImageAdjustments(imageData, adjustments)
      ctx.putImageData(imageData, 0, 0)
    }

    let blob = await canvasToBlob(canvas, 'image/webp', 0.86)
    if (!blob || blob.size === 0 || blob.type !== 'image/webp') {
      if (hasTransparency(ctx, outWidth, outHeight)) {
        blob = await canvasToBlob(canvas, 'image/png')
      } else {
        ctx.globalCompositeOperation = 'destination-over'
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, outWidth, outHeight)
        ctx.globalCompositeOperation = 'source-over'
        blob = await canvasToBlob(canvas, 'image/jpeg', 0.86)
      }
    }
    const dataUrl = blob ? await blobToDataUrl(blob) : canvas.toDataURL('image/jpeg', 0.86)
    return { dataUrl, width: outWidth, height: outHeight }
  } finally {
    orientedCanvas.width = 0
    orientedCanvas.height = 0
    canvas.width = 0
    canvas.height = 0
  }
}

/** Initial output dimensions for a loaded image, capped to MAX_OUTPUT_EDGE. */
export function initialOutputDimensions(image) {
  const natural = getImageSize(image)
  return fitDimensions(natural.width, natural.height, MAX_OUTPUT_EDGE)
}

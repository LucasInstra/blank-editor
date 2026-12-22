import { markdownImageMarkup } from './markdownImages'

const MAX_EDGE = 2000
const QUALITY = 0.8

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(reader.error || new Error('Failed to read image'))
    reader.readAsDataURL(blob)
  })
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), type, quality)
    } catch {
      resolve(null)
    }
  })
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

function isSupportedImageMime(type) {
  const mime = String(type || '').toLowerCase()
  return mime.startsWith('image/') && mime !== 'image/svg+xml'
}

/** Collect supported raster image File objects from a paste/drop DataTransfer. */
export function imageFilesFromDataTransfer(dataTransfer) {
  if (!dataTransfer) return []
  const fromFiles = Array.from(dataTransfer.files || []).filter((f) =>
    isSupportedImageMime(f.type)
  )
  if (fromFiles.length) return fromFiles

  const items = Array.from(dataTransfer.items || [])
  const files = []
  for (const item of items) {
    if (item.kind !== 'file' || !isSupportedImageMime(item.type)) continue
    const file = item.getAsFile()
    if (file) files.push(file)
  }
  return files
}

/**
 * Resize (max edge 2000px) and re-encode as WebP (with alpha-safe PNG or white-matted
 * JPEG fallback) at ~0.8 quality, then return a data URL.
 */
export async function compressImageFileToDataUrl(
  file,
  { maxEdge = MAX_EDGE, quality = QUALITY } = {}
) {
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  try {
    let { width, height } = bitmap
    const scale = Math.min(1, maxEdge / Math.max(width, height, 1))
    width = Math.max(1, Math.round(width * scale))
    height = Math.max(1, Math.round(height * scale))

    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new Error('Canvas unavailable')
    ctx.drawImage(bitmap, 0, 0, width, height)

    let blob = await canvasToBlob(canvas, 'image/webp', quality)
    if (!blob || blob.size === 0 || blob.type !== 'image/webp') {
      if (hasTransparency(ctx, width, height)) {
        blob = await canvasToBlob(canvas, 'image/png')
      } else {
        ctx.globalCompositeOperation = 'destination-over'
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, width, height)
        ctx.globalCompositeOperation = 'source-over'
        blob = await canvasToBlob(canvas, 'image/jpeg', quality)
      }
    }
    if (blob && blob.size > 0) return blobToDataUrl(blob)
    return canvas.toDataURL('image/jpeg', quality)
  } finally {
    bitmap.close?.()
    canvas.width = 0
    canvas.height = 0
  }
}

export function markdownImageSnippet(src, alt = '') {
  return markdownImageMarkup(src, alt)
}

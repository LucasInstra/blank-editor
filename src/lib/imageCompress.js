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
    canvas.toBlob((blob) => resolve(blob), type, quality)
  })
}

/** Collect image File objects from a paste/drop DataTransfer. */
export function imageFilesFromDataTransfer(dataTransfer) {
  if (!dataTransfer) return []
  const fromFiles = Array.from(dataTransfer.files || []).filter((f) =>
    f.type.startsWith('image/')
  )
  if (fromFiles.length) return fromFiles

  const items = Array.from(dataTransfer.items || [])
  const files = []
  for (const item of items) {
    if (item.kind !== 'file' || !item.type.startsWith('image/')) continue
    const file = item.getAsFile()
    if (file) files.push(file)
  }
  return files
}

/**
 * Resize (max edge 2000px) and re-encode as WebP (JPEG fallback) at ~0.8 quality,
 * then return a data URL. Always returns a usable src when decoding succeeds.
 */
export async function compressImageFileToDataUrl(
  file,
  { maxEdge = MAX_EDGE, quality = QUALITY } = {}
) {
  const bitmap = await createImageBitmap(file)
  try {
    let { width, height } = bitmap
    const scale = Math.min(1, maxEdge / Math.max(width, height, 1))
    width = Math.max(1, Math.round(width * scale))
    height = Math.max(1, Math.round(height * scale))

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas unavailable')
    ctx.drawImage(bitmap, 0, 0, width, height)

    let blob = await canvasToBlob(canvas, 'image/webp', quality)
    if (!blob || blob.size === 0) {
      blob = await canvasToBlob(canvas, 'image/jpeg', quality)
    }
    if (blob && blob.size > 0) return blobToDataUrl(blob)
    return canvas.toDataURL('image/jpeg', quality)
  } finally {
    bitmap.close?.()
  }
}

export function markdownImageSnippet(src, alt = '') {
  const safeAlt = String(alt || '').replace(/[[\]]/g, '')
  return `![${safeAlt}](${src})`
}

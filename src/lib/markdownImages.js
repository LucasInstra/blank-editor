import { normalizeImageOffset } from './imageOffset'

const MARKDOWN_IMAGE_RE =
  /!\[((?:\\.|[^\]\\])*)\]\((<[^>\n]*>|[^)\s]+)(?:\s+"(?:\\.|[^"\\])*")?\)/g
const HTML_IMAGE_RE = /<img\b[^>]*>/gi
const HTML_ATTR_RE = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>`]+))/g

export function safeImageAlt(alt) {
  return String(alt ?? '').replace(/[[\]]/g, '')
}

/** Link destination safe inside ![alt](dest): wrap in <> when it has spaces or parens. */
export function markdownImageDestination(src) {
  const value = String(src ?? '')
  if (!/[\s()<>]/.test(value)) return value
  return `<${value.replace(/</g, '%3C').replace(/>/g, '%3E').replace(/\s/g, (ch) => encodeURIComponent(ch))}>`
}

/** Alt text with brackets escaped so unbalanced [ or ] cannot end the image early. */
export function markdownImageAlt(alt) {
  return String(alt ?? '')
    .replace(/\s*\n\s*/g, ' ')
    .replace(/([[\]])/g, '\\$1')
}

/** Title in double quotes with inner quotes and backslashes escaped. */
export function markdownImageTitle(title) {
  return `"${String(title ?? '').replace(/\s*\n\s*/g, ' ').replace(/"/g, '\\"')}"`
}

function escapeHtmlAttr(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function decodeHtmlAttr(value) {
  return String(value ?? '')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

function parseHtmlImage(raw) {
  const attrs = {}
  const pattern = new RegExp(HTML_ATTR_RE.source, 'g')
  let match
  while ((match = pattern.exec(raw))) {
    attrs[match[1].toLowerCase()] = decodeHtmlAttr(match[2] ?? match[3] ?? match[4] ?? '')
  }
  if (!attrs.src) return null
  const width = Number(attrs.width)
  const height = Number(attrs.height)
  const rawOffset = attrs['data-offset']
  let offset = 0
  if (rawOffset != null && Number.isFinite(Number(rawOffset))) {
    offset = normalizeImageOffset(Number(rawOffset))
  } else if (attrs['data-align'] === 'center') {
    offset = 0.5
  } else if (attrs['data-align'] === 'right') {
    offset = 1
  }
  const align = offset === 0.5 ? 'center' : offset === 1 ? 'right' : undefined
  return {
    alt: attrs.alt || '',
    src: attrs.src,
    width: Number.isFinite(width) && width > 0 ? Math.round(width) : undefined,
    height: Number.isFinite(height) && height > 0 ? Math.round(height) : undefined,
    offset,
    align,
  }
}

export function markdownImageMarkup(src, alt = '', { width, height, align, offset } = {}) {
  const resolvedOffset = normalizeImageOffset(
    offset !== undefined ? offset : align === 'center' ? 0.5 : align === 'right' ? 1 : 0
  )
  if (width || height || resolvedOffset > 0) {
    const attrs = [`src="${escapeHtmlAttr(src)}"`, `alt="${escapeHtmlAttr(alt)}"`]
    if (width) attrs.push(`width="${Math.round(Number(width))}"`)
    if (height) attrs.push(`height="${Math.round(Number(height))}"`)
    if (resolvedOffset === 0.5) attrs.push('data-align="center"')
    else if (resolvedOffset === 1) attrs.push('data-align="right"')
    else if (resolvedOffset > 0) {
      attrs.push(`data-offset="${Math.round(resolvedOffset * 100) / 100}"`)
    }
    return `<img ${attrs.join(' ')} />`
  }
  return `![${markdownImageAlt(alt)}](${markdownImageDestination(src)})`
}

/** Find Markdown image snippets (and resized HTML img tags) with source ranges. */
export function findMarkdownImages(markdown) {
  const text = String(markdown || '')
  if (!text.includes('![') && !/<img\b/i.test(text)) return []
  const images = []

  const mdPattern = new RegExp(MARKDOWN_IMAGE_RE.source, 'g')
  let match
  while ((match = mdPattern.exec(text))) {
    images.push({
      start: match.index,
      end: match.index + match[0].length,
      alt: (match[1] || '').replace(/\\([[\]])/g, '$1'),
      src: match[2].startsWith('<') ? match[2].slice(1, -1) : match[2],
      raw: match[0],
      kind: 'markdown',
    })
  }

  const htmlPattern = new RegExp(HTML_IMAGE_RE.source, 'gi')
  while ((match = htmlPattern.exec(text))) {
    const parsed = parseHtmlImage(match[0])
    if (!parsed) continue
    images.push({
      start: match.index,
      end: match.index + match[0].length,
      alt: parsed.alt,
      src: parsed.src,
      width: parsed.width,
      height: parsed.height,
      offset: parsed.offset,
      align: parsed.align,
      raw: match[0],
      kind: 'html',
    })
  }

  images.sort((a, b) => a.start - b.start)
  return images
}

function targetMatchesRange(text, target) {
  if (typeof target.start !== 'number' || typeof target.end !== 'number') return false
  if (target.end <= target.start || target.end > text.length) return false
  if (target.raw) return text.slice(target.start, target.end) === target.raw
  const slice = text.slice(target.start, target.end)
  return slice.startsWith('![') || /^<img\b/i.test(slice)
}

/** Replace a Markdown/HTML image target, preserving dimensions when present. */
export function replaceMarkdownImage(markdown, target, newSrc, newAlt) {
  const text = String(markdown || '')
  if (!target || !newSrc) return text
  const alt = newAlt === undefined ? target.alt || '' : newAlt
  const replacement = markdownImageMarkup(newSrc, alt, {
    width: target.width,
    height: target.height,
    offset: target.offset,
    align: target.align,
  })
  if (targetMatchesRange(text, target)) {
    return text.slice(0, target.start) + replacement + text.slice(target.end)
  }
  const raw = target.raw || markdownImageMarkup(target.src, target.alt || '', target)
  const index = raw ? text.indexOf(raw) : -1
  if (index < 0) return text
  return text.slice(0, index) + replacement + text.slice(index + raw.length)
}

/** Remove a Markdown/HTML image target and trim excess blank space around it. */
export function removeMarkdownImage(markdown, target) {
  const text = String(markdown || '')
  if (!target) return text
  let start = target.start
  let end = target.end
  if (!targetMatchesRange(text, target)) {
    const raw = target.raw || ''
    const index = raw ? text.indexOf(raw) : -1
    if (index < 0) return text
    start = index
    end = index + raw.length
  }
  const joined = (text.slice(0, start) + text.slice(end)).replace(/\n{3,}/g, '\n\n')
  return joined.replace(/^\n+/, '').replace(/\n+$/, '')
}

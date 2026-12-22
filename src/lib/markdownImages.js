import { normalizeImageOffset } from './imageOffset'

const MARKDOWN_IMAGE_RE =
  /!\[((?:\\.|[^\]\\])*)\]\((<[^>\n]*>|[^)\s]+)(?:\s+"((?:\\.|[^"\\])*)")?\)/g
// Handle quoted ">" inside HTML attribute values such as alt="a > b".
const HTML_IMAGE_RE = /<img\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi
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

/** Alt text with backslashes and brackets escaped so unbalanced markers cannot break syntax. */
export function markdownImageAlt(alt) {
  return String(alt ?? '')
    .replace(/\s*\n\s*/g, ' ')
    .replace(/([\\[\]])/g, '\\$1')
}

/** Title in double quotes with inner quotes and backslashes escaped. */
export function markdownImageTitle(title) {
  return `"${String(title ?? '')
    .replace(/\s*\n\s*/g, ' ')
    .replace(/([\\"])/g, '\\$1')}"`
}

export function escapeHtmlAttr(value) {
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
    title: attrs.title || '',
    width: Number.isFinite(width) && width > 0 ? Math.round(width) : undefined,
    height: Number.isFinite(height) && height > 0 ? Math.round(height) : undefined,
    offset,
    align,
  }
}

export function markdownImageMarkup(src, alt = '', { width, height, align, offset, title } = {}) {
  const resolvedOffset = normalizeImageOffset(
    offset !== undefined ? offset : align === 'center' ? 0.5 : align === 'right' ? 1 : 0
  )
  const validWidth = Number.isFinite(Number(width)) && Number(width) > 0 ? Math.round(Number(width)) : null
  const validHeight = Number.isFinite(Number(height)) && Number(height) > 0 ? Math.round(Number(height)) : null
  if (validWidth || validHeight || resolvedOffset > 0) {
    const attrs = [`src="${escapeHtmlAttr(src)}"`, `alt="${escapeHtmlAttr(alt)}"`]
    if (title) attrs.push(`title="${escapeHtmlAttr(title)}"`)
    if (validWidth) attrs.push(`width="${validWidth}"`)
    if (validHeight) attrs.push(`height="${validHeight}"`)
    if (resolvedOffset === 0.5) attrs.push('data-align="center"')
    else if (resolvedOffset === 1) attrs.push('data-align="right"')
    else if (resolvedOffset > 0) {
      attrs.push(`data-offset="${Math.round(resolvedOffset * 100) / 100}"`)
    }
    return `<img ${attrs.join(' ')} />`
  }
  const titlePart = title ? ` ${markdownImageTitle(title)}` : ''
  return `![${markdownImageAlt(alt)}](${markdownImageDestination(src)}${titlePart})`
}

/** Collect [start, end) ranges of fenced and inline code spans to skip when scanning images. */
function findCodeRanges(text) {
  const ranges = []
  const lines = text.split('\n')
  let offset = 0
  let fence = null
  let fenceStart = -1
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    const match = /^\s{0,3}(`{3,}|~{3,})(.*)$/.exec(line)
    if (fence) {
      if (match && match[1][0] === fence[0] && match[1].length >= fence.length && !match[2].trim()) {
        ranges.push([fenceStart, offset + line.length])
        fence = null
        fenceStart = -1
      }
    } else if (match && !(match[1][0] === '`' && match[2].includes('`'))) {
      fence = match[1]
      fenceStart = offset
    } else if (line.includes('`')) {
      const inlineRe = /(`+)([^`\n]*?)\1/g
      let m
      while ((m = inlineRe.exec(line))) {
        ranges.push([offset + m.index, offset + m.index + m[0].length])
      }
    }
    offset += line.length + 1
  }
  if (fence && fenceStart >= 0) ranges.push([fenceStart, text.length])
  return ranges
}

function insideRanges(index, ranges) {
  for (const [start, end] of ranges) {
    if (index >= start && index < end) return true
    if (start > index) break
  }
  return false
}

/** Find Markdown image snippets (and resized HTML img tags) with source ranges. */
export function findMarkdownImages(markdown) {
  const text = String(markdown || '')
  if (!text.includes('![') && !/<img\b/i.test(text)) return []
  const codeRanges = findCodeRanges(text)
  const images = []

  const mdPattern = new RegExp(MARKDOWN_IMAGE_RE.source, 'g')
  let match
  while ((match = mdPattern.exec(text))) {
    if (insideRanges(match.index, codeRanges)) continue
    images.push({
      start: match.index,
      end: match.index + match[0].length,
      alt: (match[1] || '').replace(/\\([\\[\]])/g, '$1'),
      src: match[2].startsWith('<') ? match[2].slice(1, -1) : match[2],
      title: match[3] ? match[3].replace(/\\([\\"])/g, '$1') : '',
      raw: match[0],
      kind: 'markdown',
    })
  }

  const htmlPattern = new RegExp(HTML_IMAGE_RE.source, 'gi')
  while ((match = htmlPattern.exec(text))) {
    if (insideRanges(match.index, codeRanges)) continue
    const parsed = parseHtmlImage(match[0])
    if (!parsed) continue
    images.push({
      start: match.index,
      end: match.index + match[0].length,
      alt: parsed.alt,
      src: parsed.src,
      title: parsed.title,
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

/** Replace a Markdown/HTML image target, updating dimensions when provided. */
export function replaceMarkdownImage(markdown, target, newSrc, newAlt, nextDimensions) {
  const text = String(markdown || '')
  if (!target || !newSrc) return text
  const alt = newAlt === undefined ? target.alt || '' : newAlt
  let width = target.width
  let height = target.height
  if (nextDimensions && Number.isFinite(nextDimensions.width) && Number.isFinite(nextDimensions.height)) {
    if (target.width || target.height) {
      const targetDisplayWidth = target.width || Math.min(nextDimensions.width, 720)
      const ratio = nextDimensions.height / Math.max(1, nextDimensions.width)
      width = Math.min(targetDisplayWidth, nextDimensions.width)
      height = Math.max(1, Math.round(width * ratio))
    }
  }
  const replacement = markdownImageMarkup(newSrc, alt, {
    width,
    height,
    offset: target.offset,
    align: target.align,
    title: target.title,
  })
  if (targetMatchesRange(text, target)) {
    return text.slice(0, target.start) + replacement + text.slice(target.end)
  }
  const raw = target.raw || markdownImageMarkup(target.src, target.alt || '', target)
  const index = raw ? text.indexOf(raw) : -1
  if (index < 0) return text
  return text.slice(0, index) + replacement + text.slice(index + raw.length)
}

/** Remove a Markdown/HTML image target and trim excess blank lines only around the removal site. */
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
  let before = text.slice(0, start)
  let after = text.slice(end)
  if (!before.trim()) return after.replace(/^\n+/, '')
  if (!after.trim()) return before.replace(/\n+$/, '')
  // Collapse only excess newlines directly adjacent to the removed image.
  const trailingNewlines = (before.match(/\n+$/) || [''])[0].length
  const leadingNewlines = (after.match(/^\n+/) || [''])[0].length
  if (trailingNewlines + leadingNewlines > 2) {
    before = before.replace(/\n+$/, '')
    after = after.replace(/^\n+/, '')
    return `${before}\n\n${after}`
  }
  return before + after
}

import { stripMarkdownForCount } from './markdown.js'

/**
 * Strip diacritics and lowercase one character at a time while preserving
 * UTF-16 length so snippet highlight offsets never drift (e.g. Turkish "İ").
 */
function foldLengthPreserving(nfcValue) {
  return String(nfcValue || '').replace(/[\s\S]/g, (ch) => {
    const base = ch.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    return base.length === ch.length ? base : ch
  })
}

function foldQuery(value) {
  return foldLengthPreserving(String(value || '').normalize('NFC'))
}

function sortedByUpdated(pages) {
  return [...(pages || [])].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
}

function isBlankDraft(page) {
  return (
    !page?.isCustomTitle &&
    !(page?.title || '').trim() &&
    !(page?.content || '').trim()
  )
}

/**
 * Plain searchable text: keeps readable text (including code blocks and image
 * alt text) while stripping base64 data URIs and HTML image tags so binary image
 * payloads never cause false positives or per-keystroke lag.
 */
function searchableContent(page) {
  const raw = String(page?.content || '')
  if (!raw) return ''
  const withoutDataImages = raw
    .replace(/!\[([^\]]*)\]\(\s*data:[^)]+\)/gi, ' $1 ')
    .replace(/<img\b[^>]*>/gi, (tag) => {
      const altMatch = /\balt=(?:"([^"]*)"|'([^']*)')/i.exec(tag)
      return altMatch ? ` ${altMatch[1] || altMatch[2] || ''} ` : ' '
    })
  const plain = stripMarkdownForCount(withoutDataImages)
  // Also preserve text inside fenced/inline code blocks stripped by stripMarkdownForCount.
  if (raw.includes('`')) {
    const codeText = raw
      .replace(/!\[([^\]]*)\]\(\s*data:[^)]+\)/gi, ' ')
      .replace(/<img\b[^>]*>/gi, ' ')
      .replace(/```[^\n]*\n?([\s\S]*?)```/g, ' $1 ')
      .replace(/`([^`]*)`/g, ' $1 ')
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, ' $1 ')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, ' $1 ')
      .replace(/^\s*#{1,6}\s+/gm, '')
      .replace(/^\s*>\s?/gm, '')
      .replace(/[*~]+/g, '')
      .replace(/\s+/g, ' ')
      .trim()
    return codeText.normalize('NFC')
  }
  return plain.normalize('NFC')
}

function plainContent(page) {
  return stripMarkdownForCount(page?.content || '').normalize('NFC')
}

function pageLabel(page) {
  return page?.title?.trim() || 'Untitled'
}

/** Avoid slicing in the middle of a UTF-16 surrogate pair (e.g. emojis). */
function safeSlice(str, start, end) {
  let s = Math.max(0, start)
  let e = Math.min(str.length, end)
  if (s > 0 && s < str.length) {
    const code = str.charCodeAt(s)
    if (code >= 0xdc00 && code <= 0xdfff) s += 1
  }
  if (e > s && e < str.length) {
    const prev = str.charCodeAt(e - 1)
    if (prev >= 0xd800 && prev <= 0xdbff) e -= 1
  }
  return str.slice(s, e)
}

export function searchPages(pages, query) {
  const list = sortedByUpdated(pages)
  const q = foldQuery((query || '').trim())
  if (!q) return list
  const terms = q.split(/\s+/).filter(Boolean)
  return list.filter((page) => {
    const title = String(page.title || '').normalize('NFC')
    const haystack = foldLengthPreserving(`${title}\n${searchableContent(page)}`)
    return terms.every((term) => haystack.includes(term))
  })
}

export function pagePreview(page, maxLen = 90) {
  const plain = plainContent(page)
  if (!plain) return 'Empty page'
  if (plain.length <= maxLen) return plain
  return `${safeSlice(plain, 0, maxLen - 1).trimEnd()}.`
}

function buildSnippet(plain, terms) {
  if (!plain) return null
  const nfc = plain.normalize('NFC')
  const lower = foldLengthPreserving(nfc)
  let firstIndex = -1
  for (const term of terms) {
    const idx = lower.indexOf(term)
    if (idx !== -1 && (firstIndex === -1 || idx < firstIndex)) firstIndex = idx
  }
  if (firstIndex === -1) {
    return { text: safeSlice(nfc, 0, 120), matchRanges: [] }
  }
  const before = 36
  let start = Math.max(0, firstIndex - before)
  if (start > 0) {
    const space = nfc.indexOf(' ', start)
    if (space !== -1 && space < firstIndex) start = space + 1
  }
  let end = Math.min(nfc.length, start + 140)
  if (end < nfc.length) {
    const space = nfc.lastIndexOf(' ', end)
    if (space > firstIndex + 10) end = space
  }
  const body = safeSlice(nfc, start, end)
  const offset = start > 0 ? 1 : 0
  const text = `${start > 0 ? '…' : ''}${body}${end < nfc.length ? '…' : ''}`
  const loweredBody = foldLengthPreserving(body)
  const matchRanges = []
  for (const term of terms) {
    if (!term) continue
    let from = 0
    for (;;) {
      const idx = loweredBody.indexOf(term, from)
      if (idx === -1) break
      matchRanges.push({ start: idx + offset, end: idx + offset + term.length })
      from = idx + term.length
    }
  }
  matchRanges.sort((a, b) => a.start - b.start)
  // Merge overlapping ranges
  const merged = []
  for (const range of matchRanges) {
    const last = merged[merged.length - 1]
    if (last && range.start <= last.end) last.end = Math.max(last.end, range.end)
    else merged.push({ ...range })
  }
  return { text, matchRanges: merged }
}

/**
 * Grouped search palette results.
 * Empty query: a "Recent" group with the most recently updated pages (except the current one).
 * Query: "This page" for matches in the open page, plus "Other pages" (when this page
 * matched) or "Pages" for the rest. Each row carries a content snippet and match ranges.
 */
export function pageSearchGroups(
  pages,
  query,
  { currentPageId = null, recentLimit = 6 } = {}
) {
  const list = sortedByUpdated(pages)
  const q = foldQuery((query || '').trim())
  if (!q) {
    const recent = list
      .filter((page) => page.id !== currentPageId && !isBlankDraft(page))
      .slice(0, recentLimit)
      .map((page) => ({
        pageId: page.id,
        label: pageLabel(page),
        snippet: null,
        updatedAt: page.updatedAt || 0,
      }))
    return recent.length > 0 ? [{ label: 'Recent', rows: recent }] : []
  }
  const terms = q.split(/\s+/).filter(Boolean)
  const thisPage = []
  const otherPages = []
  for (const page of list) {
    const title = String(page.title || '').normalize('NFC')
    const contentText = searchableContent(page)
    const haystack = foldLengthPreserving(`${title}\n${contentText}`)
    if (!terms.every((term) => haystack.includes(term))) continue
    const row = {
      pageId: page.id,
      label: pageLabel(page),
      snippet: buildSnippet(contentText, terms),
      updatedAt: page.updatedAt || 0,
    }
    if (page.id === currentPageId) thisPage.push(row)
    else otherPages.push(row)
  }
  const groups = []
  if (thisPage.length > 0) groups.push({ label: 'This page', rows: thisPage })
  if (otherPages.length > 0) {
    groups.push({ label: thisPage.length > 0 ? 'Other pages' : 'Pages', rows: otherPages })
  }
  return groups
}

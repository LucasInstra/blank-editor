import { stripMarkdownForCount } from './markdown.js'

/** Lowercase and drop diacritics so "acao" finds "Ação"; length-preserving for snippet offsets. */
function fold(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^\p{ASCII}]/gu, (ch) => {
      const base = ch.normalize('NFD').replace(/\p{M}/gu, '')
      return base.length === ch.length ? base : ch
    })
}

function sortedByUpdated(pages) {
  return [...(pages || [])].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
}

function plainContent(page) {
  return stripMarkdownForCount(page?.content || '')
}

function pageLabel(page) {
  return page?.title?.trim() || 'Untitled'
}

export function searchPages(pages, query) {
  const list = sortedByUpdated(pages)
  const q = fold((query || '').normalize('NFC').trim())
  if (!q) return list
  const terms = q.split(/\s+/).filter(Boolean)
  return list.filter((page) => {
    const haystack = fold(`${page.title || ''}\n${page.content || ''}`)
    return terms.every((term) => haystack.includes(term))
  })
}

export function pagePreview(page, maxLen = 90) {
  const plain = plainContent(page)
  if (!plain) return 'Empty page'
  if (plain.length <= maxLen) return plain
  return `${plain.slice(0, maxLen - 1).trimEnd()}.`
}

function buildSnippet(plain, terms) {
  if (!plain) return null
  const lower = fold(plain)
  let firstIndex = -1
  for (const term of terms) {
    const idx = lower.indexOf(term)
    if (idx !== -1 && (firstIndex === -1 || idx < firstIndex)) firstIndex = idx
  }
  if (firstIndex === -1) {
    const fallback = plain.slice(0, 120)
    return { text: fallback, matchRanges: [] }
  }
  const before = 36
  let start = Math.max(0, firstIndex - before)
  if (start > 0) {
    const space = plain.indexOf(' ', start)
    if (space !== -1 && space < firstIndex) start = space + 1
  }
  let end = Math.min(plain.length, start + 140)
  if (end < plain.length) {
    const space = plain.lastIndexOf(' ', end)
    if (space > firstIndex + 10) end = space
  }
  const text = `${start > 0 ? '…' : ''}${plain.slice(start, end)}${end < plain.length ? '…' : ''}`
  const offset = start > 0 ? 1 : 0
  const lowered = fold(text)
  const matchRanges = []
  for (const term of terms) {
    if (!term) continue
    let from = 0
    for (;;) {
      const idx = lowered.indexOf(term, from)
      if (idx === -1) break
      matchRanges.push({ start: idx, end: idx + term.length })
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
  void offset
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
  const q = fold((query || '').normalize('NFC').trim())
  if (!q) {
    const recent = list
      .filter((page) => page.id !== currentPageId)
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
    const haystack = fold(`${page.title || ''}\n${page.content || ''}`)
    if (!terms.every((term) => haystack.includes(term))) continue
    const row = {
      pageId: page.id,
      label: pageLabel(page),
      snippet: buildSnippet(plainContent(page), terms),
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

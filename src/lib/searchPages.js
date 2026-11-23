import { stripMarkdownForCount } from './markdown.js'

export function searchPages(pages, query) {
  const list = [...(pages || [])].sort(
    (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)
  )
  const q = (query || '').trim().toLowerCase()
  if (!q) return list
  const terms = q.split(/\s+/).filter(Boolean)
  return list.filter((page) => {
    const haystack = `${page.title || ''}\n${page.content || ''}`.toLowerCase()
    return terms.every((term) => haystack.includes(term))
  })
}

export function pagePreview(page, maxLen = 90) {
  const plain = stripMarkdownForCount(page?.content || '')
  if (!plain) return 'Empty page'
  if (plain.length <= maxLen) return plain
  return `${plain.slice(0, maxLen - 1).trimEnd()}…`
}

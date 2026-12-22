import { describe, expect, it } from 'vitest'
import { pagePreview, pageSearchGroups, searchPages } from './searchPages.js'

const pages = [
  { id: 'old', title: 'Old notes', content: 'alpha beta', updatedAt: 10 },
  { id: 'new', title: 'Fresh draft', content: '# Heading\n\nSomething about **markdown**', updatedAt: 30 },
  { id: 'mid', title: 'Meeting', content: 'Discuss alpha roadmap', updatedAt: 20 },
]

describe('searchPages', () => {
  it('returns pages sorted by most recently updated when query is empty', () => {
    expect(searchPages(pages, '').map((p) => p.id)).toEqual(['new', 'mid', 'old'])
    expect(searchPages(pages, '   ').map((p) => p.id)).toEqual(['new', 'mid', 'old'])
  })

  it('matches title and content case-insensitively', () => {
    expect(searchPages(pages, 'ALPHA').map((p) => p.id)).toEqual(['mid', 'old'])
    expect(searchPages(pages, 'fresh').map((p) => p.id)).toEqual(['new'])
  })

  it('requires every term to match', () => {
    expect(searchPages(pages, 'alpha old').map((p) => p.id)).toEqual(['old'])
    expect(searchPages(pages, 'alpha nomatch')).toEqual([])
  })

  it('handles missing pages and fields', () => {
    expect(searchPages(undefined, 'x')).toEqual([])
    expect(searchPages([{ id: 'x' }], '')).toHaveLength(1)
  })
})

describe('pageSearchGroups', () => {
  it('shows recent pages except the current one when the query is empty', () => {
    const groups = pageSearchGroups(pages, '', { currentPageId: 'new' })
    expect(groups).toHaveLength(1)
    expect(groups[0].label).toBe('Recent')
    expect(groups[0].rows.map((r) => r.pageId)).toEqual(['mid', 'old'])
    expect(pageSearchGroups([], '', {})).toEqual([])
  })

  it('separates this page from other pages and adds snippets with ranges', () => {
    const groups = pageSearchGroups(pages, 'alpha', { currentPageId: 'mid' })
    expect(groups.map((g) => g.label)).toEqual(['This page', 'Other pages'])
    expect(groups[0].rows[0].pageId).toBe('mid')
    const snippet = groups[0].rows[0].snippet
    expect(snippet.text).toContain('alpha')
    expect(snippet.matchRanges.length).toBeGreaterThan(0)
    const range = snippet.matchRanges[0]
    expect(snippet.text.slice(range.start, range.end).toLowerCase()).toBe('alpha')
  })

  it('uses the Pages label when only other pages match', () => {
    const groups = pageSearchGroups(pages, 'markdown', { currentPageId: 'mid' })
    expect(groups.map((g) => g.label)).toEqual(['Pages'])
    expect(groups[0].rows[0].pageId).toBe('new')
  })
})

describe('pagePreview', () => {
  it('strips markdown and truncates long content', () => {
    expect(pagePreview(pages[1])).toBe('Heading Something about markdown')
    const long = pagePreview({ content: 'word '.repeat(50) }, 20)
    expect(long.length).toBeLessThanOrEqual(20)
    expect(long.endsWith('.')).toBe(true)
  })

  it('returns a placeholder for empty pages', () => {
    expect(pagePreview({ content: '' })).toBe('Empty page')
    expect(pagePreview(null)).toBe('Empty page')
  })
})

describe('accent-insensitive search', () => {
  const pt = [{ id: 'a', title: 'Ação', content: 'Coração e café', updatedAt: 1 }]
  it('matches without diacritics and with decomposed input', () => {
    expect(searchPages(pt, 'acao')).toHaveLength(1)
    expect(searchPages(pt, 'CAFE')).toHaveLength(1)
    expect(searchPages(pt, 'cora\u{0063}\u{0327}ao'.normalize('NFD'))).toHaveLength(1)
    const groups = pageSearchGroups(pt, 'coracao', { currentPageId: 'a' })
    expect(groups[0].rows[0].snippet.matchRanges).toEqual([{ start: 0, end: 7 }])
  })

  it('ignores base64 image blobs and preserves snippet offsets for Turkish İ', () => {
    const withImage = [
      {
        id: 'img',
        title: 'Photo',
        content: 'hello ![cat](data:image/webp;base64,UklGRkAAAABXRUJQ) world',
        updatedAt: 2,
      },
      {
        id: 'tr',
        title: 'Note',
        content: 'İstanbul alpha',
        updatedAt: 1,
      },
    ]
    expect(searchPages(withImage, 'base64')).toEqual([])
    expect(searchPages(withImage, 'UklGRk')).toEqual([])
    const groups = pageSearchGroups(withImage, 'alpha', { currentPageId: 'img' })
    const row = groups[0].rows[0]
    const range = row.snippet.matchRanges[0]
    expect(row.snippet.text.slice(range.start, range.end)).toBe('alpha')
  })
})

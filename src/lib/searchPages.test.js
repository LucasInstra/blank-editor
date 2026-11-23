import { describe, expect, it } from 'vitest'
import { pagePreview, searchPages } from './searchPages.js'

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

describe('pagePreview', () => {
  it('strips markdown and truncates long content', () => {
    expect(pagePreview(pages[1])).toBe('Heading Something about markdown')
    const long = pagePreview({ content: 'word '.repeat(50) }, 20)
    expect(long.length).toBeLessThanOrEqual(20)
    expect(long.endsWith('…')).toBe(true)
  })

  it('returns a placeholder for empty pages', () => {
    expect(pagePreview({ content: '' })).toBe('Empty page')
    expect(pagePreview(null)).toBe('Empty page')
  })
})

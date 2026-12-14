import { describe, it, expect } from 'vitest'
import {
  countWordsFromMarkdown,
  titleFromMarkdown,
  htmlToMarkdown,
} from './markdown.js'

describe('countWordsFromMarkdown', () => {
  it('ignores emphasis markers', () => {
    expect(countWordsFromMarkdown('hello **world**')).toBe(2)
  })

  it('returns 0 for empty', () => {
    expect(countWordsFromMarkdown('')).toBe(0)
    expect(countWordsFromMarkdown('   ')).toBe(0)
  })
})

describe('titleFromMarkdown', () => {
  it('strips ATX heading markers and a trailing period', () => {
    expect(titleFromMarkdown('# Hello World\n\nbody')).toBe('Hello World')
    expect(titleFromMarkdown('##  Section One.')).toBe('Section One')
  })

  it('uses the first non-empty, non-divider line', () => {
    expect(titleFromMarkdown('\n\n---\n\nMy meeting notes for today')).toBe('My meeting notes for')
  })

  it('keeps the first four words of a plain line', () => {
    expect(titleFromMarkdown('One two three four five six')).toBe('One two three four')
  })

  it('truncates long plain titles to 32 chars with an ellipsis', () => {
    const long = 'Supercalifragilisticexpialidocious ' + 'x'.repeat(40)
    const title = titleFromMarkdown(long)
    expect(title.endsWith('...')).toBe(true)
    expect(title.length).toBeLessThanOrEqual(35)
  })

  it('returns an empty string when there is nothing to derive', () => {
    expect(titleFromMarkdown('')).toBe('')
    expect(titleFromMarkdown('---\n\n***')).toBe('')
  })
})

describe('htmlToMarkdown', () => {
  it('converts bold and headings', () => {
    const md = htmlToMarkdown('<h1>Title</h1><p>Hello <strong>world</strong></p>')
    expect(md).toMatch(/Title/)
    expect(md).toMatch(/\*\*world\*\*/)
  })

  it('converts lists', () => {
    const md = htmlToMarkdown('<ul><li>one</li><li>two</li></ul>')
    expect(md).toMatch(/one/)
    expect(md).toMatch(/two/)
  })
})

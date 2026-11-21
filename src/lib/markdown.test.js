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
  it('strips ATX heading markers', () => {
    expect(titleFromMarkdown('# Hello World\n\nbody')).toBe('Hello World')
  })

  it('truncates to 30 chars', () => {
    const long = '# ' + 'a'.repeat(40)
    expect(titleFromMarkdown(long).length).toBe(30)
  })

  it('uses Untitled Page when empty', () => {
    expect(titleFromMarkdown('')).toBe('Untitled Page')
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

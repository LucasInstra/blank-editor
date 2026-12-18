import { describe, expect, it } from 'vitest'
import { formatStatLabel, getPlainTextStats, getTextStats } from './wordStats.js'

describe('getTextStats', () => {
  it('counts words, non-space characters and reading time', () => {
    expect(getTextStats('hello **world**')).toEqual({
      wordCount: 2,
      characterCount: 10,
      readingTime: 1,
    })
  })

  it('returns zeroes for empty input', () => {
    expect(getTextStats('')).toEqual({ wordCount: 0, characterCount: 0, readingTime: 0 })
    expect(getTextStats(null)).toEqual({ wordCount: 0, characterCount: 0, readingTime: 0 })
  })

  it('estimates reading time at 225 words per minute', () => {
    const markdown = Array.from({ length: 226 }, () => 'word').join(' ')
    expect(getTextStats(markdown).readingTime).toBe(2)
  })

  it('computes stats for plain text selections', () => {
    expect(getPlainTextStats('one two three').wordCount).toBe(3)
  })
})

describe('formatStatLabel', () => {
  it('formats singular, plural and reading time', () => {
    expect(formatStatLabel('wordCount', 1)).toBe('1 word')
    expect(formatStatLabel('wordCount', 1200)).toBe('1,200 words')
    expect(formatStatLabel('characterCount', 2)).toBe('2 characters')
    expect(formatStatLabel('readingTime', 3)).toBe('~3m reading time')
  })
})

describe('CJK word counting', () => {
  it('counts each Han/kana character as a word and keeps spaced words', () => {
    expect(getTextStats('日本語').wordCount).toBe(3)
    expect(getPlainTextStats('hello 世界 world').wordCount).toBe(4)
    expect(getTextStats('ação café').wordCount).toBe(2)
  })
})

describe('snake_case and underscore emphasis', () => {
  it('keeps intraword underscores as a single word', () => {
    expect(getTextStats('snake_case')).toEqual({
      wordCount: 1,
      characterCount: 10,
      readingTime: 1,
    })
    expect(getTextStats('foo_bar_baz ação_teste').wordCount).toBe(2)
  })

  it('strips markdown emphasis underscores at word boundaries', () => {
    expect(getTextStats('_italic_')).toEqual({
      wordCount: 1,
      characterCount: 6,
      readingTime: 1,
    })
    expect(getTextStats('__bold__')).toEqual({
      wordCount: 1,
      characterCount: 4,
      readingTime: 1,
    })
    expect(getTextStats('_snake_case_')).toEqual({
      wordCount: 1,
      characterCount: 10,
      readingTime: 1,
    })
  })
})

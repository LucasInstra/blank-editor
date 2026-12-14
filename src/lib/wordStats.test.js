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

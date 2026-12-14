import { describe, expect, it } from 'vitest'
import { EMOJIS, getEmojiTriggerState, searchEmojis } from './emoji.js'

function mockState(text) {
  return {
    selection: {
      empty: true,
      $from: {
        parent: {
          type: { name: 'paragraph' },
          content: { size: text.length },
          textContent: text,
        },
        parentOffset: text.length,
        pos: 1 + text.length,
      },
    },
  }
}

describe('emoji helpers', () => {
  it('detects a colon trigger at start or after whitespace only', () => {
    expect(getEmojiTriggerState(mockState(':sm'))).toEqual({ query: 'sm', from: 1, to: 4 })
    expect(getEmojiTriggerState(mockState('hi :hea'))).toEqual({
      query: 'hea',
      from: 4,
      to: 8,
    })
    expect(getEmojiTriggerState(mockState('note:'))).toBeNull()
    expect(getEmojiTriggerState(mockState('12:30'))).toBeNull()
    expect(getEmojiTriggerState(mockState('plain'))).toBeNull()
  })

  it('searches by name and keyword and limits results', () => {
    expect(searchEmojis('fire').map((e) => e.emoji)).toContain('🔥')
    expect(searchEmojis('heart').length).toBeGreaterThan(0)
    expect(searchEmojis('').length).toBeLessThanOrEqual(24)
    expect(searchEmojis('zzzz')).toEqual([])
    expect(EMOJIS.length).toBeGreaterThan(50)
  })
})

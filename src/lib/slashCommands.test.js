import { describe, expect, it } from 'vitest'
import {
  SLASH_COMMANDS,
  filterSlashCommands,
  getSlashState,
} from './slashCommands.js'
import { countWordsFromPlainText } from './markdown.js'

function mockState({ text, cursorAtEnd = true, empty = true, type = 'paragraph' }) {
  const size = text.length
  const parentOffset = cursorAtEnd ? size : Math.max(0, size - 1)
  return {
    selection: {
      empty,
      $from: {
        parent: {
          type: { name: type },
          content: { size },
          textContent: text,
        },
        parentOffset,
        start: () => 1,
        pos: 1 + parentOffset,
      },
    },
  }
}

describe('filterSlashCommands', () => {
  it('returns every command for an empty query', () => {
    expect(filterSlashCommands('')).toHaveLength(SLASH_COMMANDS.length)
    expect(filterSlashCommands(undefined)).toHaveLength(SLASH_COMMANDS.length)
  })

  it('matches labels, keywords and multiple terms', () => {
    expect(filterSlashCommands('h1').map((c) => c.id)).toEqual(['heading1'])
    expect(filterSlashCommands('quote').map((c) => c.id)).toEqual(['blockquote'])
    expect(filterSlashCommands('heading').map((c) => c.id)).toEqual([
      'heading1',
      'heading2',
      'heading3',
    ])
    expect(filterSlashCommands('list bullet').map((c) => c.id)).toEqual(['bulletList'])
    expect(filterSlashCommands('  divider ').map((c) => c.id)).toEqual(['horizontalRule'])
    expect(filterSlashCommands('table').map((c) => c.id)).toEqual(['table'])
    expect(filterSlashCommands('todo').map((c) => c.id)).toEqual(['taskList'])
    expect(filterSlashCommands('code snippet').map((c) => c.id)).toEqual(['codeBlock'])
  })

  it('returns an empty list when nothing matches', () => {
    expect(filterSlashCommands('zzzz')).toEqual([])
  })
})

describe('getSlashState', () => {
  it('detects a slash query at the end of a paragraph', () => {
    expect(getSlashState(mockState({ text: '/h1' }))).toEqual({
      query: 'h1',
      from: 1,
      to: 4,
    })
    expect(getSlashState(mockState({ text: '/' }))).toEqual({
      query: '',
      from: 1,
      to: 2,
    })
  })

  it('detects a slash query after whitespace mid-paragraph', () => {
    expect(getSlashState(mockState({ text: 'hello /h1' }))).toEqual({
      query: 'h1',
      from: 7,
      to: 10,
    })
  })

  it('ignores normal text, whitespace, mid-paragraph cursors and other blocks', () => {
    expect(getSlashState(mockState({ text: 'hello' }))).toBeNull()
    expect(getSlashState(mockState({ text: '/two words' }))).toBeNull()
    expect(getSlashState(mockState({ text: 'hello/world' }))).toBeNull()
    expect(getSlashState(mockState({ text: '/h1', cursorAtEnd: false }))).toBeNull()
    expect(getSlashState(mockState({ text: '/h1', empty: false }))).toBeNull()
    expect(getSlashState(mockState({ text: '/h1', type: 'heading' }))).toBeNull()
    expect(getSlashState(null)).toBeNull()
  })
})

describe('countWordsFromPlainText', () => {
  it('counts words and handles empty input', () => {
    expect(countWordsFromPlainText('one two  three')).toBe(3)
    expect(countWordsFromPlainText('   ')).toBe(0)
    expect(countWordsFromPlainText(null)).toBe(0)
  })
})

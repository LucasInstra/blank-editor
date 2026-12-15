import { beforeEach, describe, expect, it } from 'vitest'
import {
  clearAllPageHistory,
  breakPageHistoryGroup,
  clearPageHistory,
  recordPageHistory,
  redoPageHistory,
  undoPageHistory,
} from './pageUndoHistory.js'

describe('page undo history', () => {
  beforeEach(() => {
    clearAllPageHistory()
  })

  it('undoes and redoes snapshots per page', () => {
    recordPageHistory('a', { markdown: 'one' })
    recordPageHistory('a', { markdown: 'two' })
    recordPageHistory('b', { markdown: 'other page' })
    const undone = undoPageHistory('a', { markdown: 'three' })
    expect(undone.markdown).toBe('two')
    expect(undoPageHistory('b', { markdown: 'other page 2' }).markdown).toBe('other page')
    const redone = redoPageHistory('a', { markdown: 'two' })
    expect(redone.markdown).toBe('three')
    expect(undoPageHistory('a', { markdown: 'three' }).markdown).toBe('two')
  })

  it('coalesces a typing burst into one undo step', () => {
    let now = 1000
    recordPageHistory('a', { markdown: '' }, { coalesce: true, now })
    now += 100
    recordPageHistory('a', { markdown: 'h' }, { coalesce: true, now })
    now += 100
    recordPageHistory('a', { markdown: 'he' }, { coalesce: true, now })
    const entry = undoPageHistory('a', { markdown: 'hel' })
    expect(entry.markdown).toBe('')
    expect(undoPageHistory('a', { markdown: '' })).toBeNull()
  })

  it('splits typing groups after the delay and clears redo on a new edit', () => {
    let now = 1000
    recordPageHistory('a', { markdown: '' }, { coalesce: true, now })
    now += 1000
    recordPageHistory('a', { markdown: 'first' }, { coalesce: true, now })
    expect(undoPageHistory('a', { markdown: 'first second' }).markdown).toBe('first')
    expect(redoPageHistory('a', { markdown: 'first' }).markdown).toBe('first second')
    undoPageHistory('a', { markdown: 'first second' })
    recordPageHistory('a', { markdown: 'first' }, { coalesce: false, now: now + 1000 })
    expect(redoPageHistory('a', { markdown: 'first changed' })).toBeNull()
  })

  it('clears a single page history', () => {
    recordPageHistory('a', { markdown: 'x' })
    clearPageHistory('a')
    expect(undoPageHistory('a', { markdown: 'y' })).toBeNull()
  })

  it('breaks a typing group when leaving a page', () => {
    let now = 1000
    recordPageHistory('a', { markdown: '' }, { coalesce: true, now })
    breakPageHistoryGroup('a')
    now += 100
    recordPageHistory('a', { markdown: 'first' }, { coalesce: true, now })
    expect(undoPageHistory('a', { markdown: 'first second' }).markdown).toBe('first')
  })
})

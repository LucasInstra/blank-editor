import { describe, expect, it } from 'vitest'
import {
  dayLabel,
  formatRelativeUpdated,
  formatWordChange,
  groupSnapshotsByDay,
} from './pageHistory.js'

const NOW = new Date('2026-12-14T12:00:00').getTime()

describe('pageHistory helpers', () => {
  it('formats relative updated times', () => {
    expect(formatRelativeUpdated(NOW - 10 * 1000, NOW)).toBe('just now')
    expect(formatRelativeUpdated(NOW - 5 * 60 * 1000, NOW)).toBe('5m ago')
    expect(formatRelativeUpdated(NOW - 2 * 3600 * 1000, NOW)).toBe('2h ago')
    expect(formatRelativeUpdated(NOW - 3 * 86400 * 1000, NOW)).toBe('3d ago')
    expect(formatRelativeUpdated(null, NOW)).toBe('')
  })

  it('labels days as Today, Yesterday or a date', () => {
    expect(dayLabel(NOW, NOW)).toBe('Today')
    expect(dayLabel(NOW - 24 * 3600 * 1000, NOW)).toBe('Yesterday')
    expect(dayLabel(new Date('2026-12-01T10:00:00').getTime(), NOW)).toMatch(/Dec/)
  })

  it('formats word deltas', () => {
    expect(formatWordChange(0)).toBe('No change in words')
    expect(formatWordChange(1)).toBe('+1 word')
    expect(formatWordChange(-12)).toBe('−12 words')
  })

  it('groups newest-first snapshots by day with word changes vs the older one', () => {
    const snapshots = [
      { id: 'c', content: 'one two three four', createdAt: NOW - 1000 },
      { id: 'b', content: 'one two', createdAt: NOW - 5000 },
      { id: 'a', content: 'one', createdAt: NOW - 86400 * 1000 },
    ]
    const groups = groupSnapshotsByDay(snapshots, NOW)
    expect(groups.map((g) => g.label)).toEqual(['Today', 'Yesterday'])
    expect(groups[0].rows.map((r) => [r.id, r.wordChange])).toEqual([
      ['c', 2],
      ['b', 1],
    ])
    expect(groups[1].rows[0].wordChange).toBe(1)
  })
})

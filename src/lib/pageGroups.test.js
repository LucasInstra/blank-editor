import { describe, expect, it } from 'vitest'
import { dateGroupLabel, groupPagesByDate, startOfDay } from './pageGroups.js'

const NOW = new Date('2026-12-14T12:00:00').getTime()
const DAY = 86400000

describe('page date groups', () => {
  it('labels days relative to today', () => {
    const todayStart = startOfDay(NOW)
    expect(dateGroupLabel(NOW, todayStart)).toBe('Today')
    expect(dateGroupLabel(NOW - 3 * DAY, todayStart)).toBe('Past week')
    expect(dateGroupLabel(NOW - 12 * DAY, todayStart)).toBe('Past month')
    expect(dateGroupLabel(NOW - 60 * DAY, todayStart)).toBe('Older')
  })

  it('groups pages in order and drops empty buckets', () => {
    const pages = [
      { id: 'a', updatedAt: NOW },
      { id: 'b', updatedAt: NOW - 2 * DAY },
      { id: 'c', updatedAt: NOW - 40 * DAY },
    ]
    const groups = groupPagesByDate(pages, NOW)
    expect(groups.map((g) => g.label)).toEqual(['Today', 'Past week', 'Older'])
    expect(groups.flatMap((g) => g.pages.map((p) => p.id))).toEqual(['a', 'b', 'c'])
  })
})

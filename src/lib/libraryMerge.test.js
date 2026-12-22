import { describe, expect, it } from 'vitest'
import {
  deletedMapToList,
  mergeLibraries,
  pageTimestamp,
  toDeletedMap,
} from '../../shared/libraryMerge.js'

function page(id, overrides = {}) {
  return {
    id,
    title: id,
    content: '',
    updatedAt: 1,
    createdAt: 1,
    pinnedAt: null,
    isCustomTitle: false,
    goalType: null,
    goalValue: null,
    ...overrides,
  }
}

describe('mergeLibraries', () => {
  it('picks the newest page per id, keeps local-only pages and appends remote-only ones', () => {
    const merged = mergeLibraries({
      localPages: [
        page('a', { content: 'local newer', updatedAt: 50 }),
        page('local-only', { content: 'only here', updatedAt: 10 }),
      ],
      localDeleted: {},
      remotePages: [
        page('a', { content: 'remote older', updatedAt: 20 }),
        page('b', { content: 'remote only', updatedAt: 30 }),
        page('local-only', { content: 'remote older', updatedAt: 5 }),
      ],
      remoteDeleted: {},
    })
    expect(merged.pages.map((p) => p.id)).toEqual(['a', 'local-only', 'b'])
    expect(merged.pages.find((p) => p.id === 'a').content).toBe('local newer')
    expect(merged.pages.find((p) => p.id === 'local-only').content).toBe('only here')
    expect(merged.deletedPages).toEqual({})
  })

  it('lets remote win equal timestamps and uses modifiedAt for metadata edits', () => {
    const equal = mergeLibraries({
      localPages: [page('a', { content: 'local', updatedAt: 10 })],
      remotePages: [page('a', { content: 'remote', updatedAt: 10 })],
    })
    expect(equal.pages[0].content).toBe('remote')

    const pinned = mergeLibraries({
      localPages: [page('a', { pinnedAt: 99, updatedAt: 10, modifiedAt: 90 })],
      remotePages: [
        page('a', { pinnedAt: null, updatedAt: 10, modifiedAt: 20 }),
      ],
    })
    expect(pinned.pages[0].pinnedAt).toBe(99)
    expect(pageTimestamp(pinned.pages[0])).toBe(90)
  })

  it('removes older local pages when a newer tombstone arrives', () => {
    const merged = mergeLibraries({
      localPages: [page('a', { updatedAt: 100 }), page('b', { updatedAt: 100 })],
      localDeleted: {},
      remotePages: [page('a', { updatedAt: 100 })],
      remoteDeleted: [{ id: 'b', deletedAt: 101 }, { id: 'gone', deletedAt: 50 }],
    })
    expect(merged.pages.map((p) => p.id)).toEqual(['a'])
    expect(merged.deletedPages).toEqual({ b: 101, gone: 50 })
  })

  it('revives a page newer than a tombstone and lets active win a timestamp tie', () => {
    const revived = mergeLibraries({
      localPages: [],
      localDeleted: { a: 100 },
      remotePages: [page('a', { updatedAt: 101 })],
      remoteDeleted: {},
    })
    expect(revived.pages.map((p) => p.id)).toEqual(['a'])
    expect(revived.deletedPages).toEqual({})

    const tied = mergeLibraries({
      localPages: [page('a', { updatedAt: 100 })],
      localDeleted: {},
      remotePages: [],
      remoteDeleted: { a: 100 },
    })
    expect(tied.pages.map((p) => p.id)).toEqual(['a'])
    expect(tied.deletedPages).toEqual({})
  })

  it('keeps local tombstones newer than remote pages', () => {
    const merged = mergeLibraries({
      localPages: [],
      localDeleted: { a: 300 },
      remotePages: [page('a', { updatedAt: 200 })],
      remoteDeleted: {},
    })
    expect(merged.pages).toEqual([])
    expect(merged.deletedPages).toEqual({ a: 300 })
  })

  it('serializes tombstones as a sorted list and ignores malformed entries', () => {
    expect(deletedMapToList({ a: 10, b: 30, bad: 0, worse: 'x' })).toEqual([
      { id: 'b', deletedAt: 30 },
      { id: 'a', deletedAt: 10 },
    ])
    expect(toDeletedMap([{ id: 'x', deletedAt: 5 }, { id: 4, deletedAt: 9 }, null])).toEqual({
      x: 5,
    })
  })

  it('handles prototype property names as page ids without failing deletion', () => {
    const merged = mergeLibraries({
      localPages: [
        page('toString', { updatedAt: 100 }),
        page('constructor', { updatedAt: 100 }),
        page('__proto__', { updatedAt: 100 }),
      ],
      localDeleted: {},
      remotePages: [],
      remoteDeleted: [
        { id: 'toString', deletedAt: 200 },
        { id: 'constructor', deletedAt: 200 },
        { id: '__proto__', deletedAt: 200 },
      ],
    })
    expect(merged.pages).toEqual([])
    expect(Object.hasOwn(merged.deletedPages, 'toString')).toBe(true)
    expect(Object.hasOwn(merged.deletedPages, 'constructor')).toBe(true)
    expect(Object.hasOwn(merged.deletedPages, '__proto__')).toBe(true)
  })
})

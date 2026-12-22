import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { probeCloud, syncNow } from './cloudSync.js'
import { useStore } from '../store/useStore.js'

function page(id, overrides = {}) {
  return {
    id,
    title: id,
    content: '',
    updatedAt: 1,
    modifiedAt: 1,
    createdAt: 1,
    pinnedAt: null,
    isCustomTitle: false,
    goalType: null,
    goalValue: null,
    ...overrides,
  }
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function resetStore(overrides = {}) {
  useStore.setState({
    pages: [page('a', { content: 'local', updatedAt: 100, modifiedAt: 100 })],
    activePageId: 'a',
    deletedPages: {},
    pageSnapshots: {},
    externalContentVersion: 0,
    cloudAvailable: true,
    authEnabled: true,
    accountUser: { id: 'u1', login: 'octocat', name: 'Octo', avatarUrl: '' },
    syncStatus: 'idle',
    syncError: null,
    lastSyncedAt: null,
    ...overrides,
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  resetStore()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllTimers()
  vi.useRealTimers()
})

describe('cloudSync', () => {
  it('pushes the library and applies the merged server response', async () => {
    useStore.setState({
      pages: [
        page('a', { content: 'local', updatedAt: 100, modifiedAt: 100 }),
        page('old', { updatedAt: 10, modifiedAt: 10 }),
      ],
    })
    const fetchMock = vi.fn(async (url, init) => {
      expect(url).toBe('/api/sync')
      expect(init.method).toBe('POST')
      expect(init.credentials).toBe('include')
      const body = JSON.parse(init.body)
      expect(body.pages.map((p) => p.id)).toEqual(['a', 'old'])
      expect(body.deleted).toEqual([])
      return jsonResponse({
        pages: [
          page('a', { content: 'remote newer', updatedAt: 200, modifiedAt: 200 }),
          page('b', { content: 'remote only', updatedAt: 150, modifiedAt: 150 }),
        ],
        deleted: [{ id: 'old', deletedAt: 120 }],
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    const result = await syncNow({ force: true })
    expect(result.ok).toBe(true)
    const state = useStore.getState()
    expect(state.pages.map((p) => p.id)).toEqual(['a', 'b'])
    expect(state.pages.find((p) => p.id === 'a').content).toBe('remote newer')
    expect(state.deletedPages.old).toBe(120)
    expect(state.syncStatus).toBe('synced')
    expect(state.lastSyncedAt).toBeTypeOf('number')
  })

  it('clears the session when the server answers 401', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ error: 'Sign in required' }, 401))
    )
    const result = await syncNow({ force: true })
    expect(result.ok).toBe(false)
    expect(useStore.getState().accountUser).toBeNull()
    expect(useStore.getState().syncStatus).toBe('idle')
  })

  it('reports offline when the network request fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch')
      })
    )
    const result = await syncNow({ force: true })
    expect(result.ok).toBe(false)
    expect(useStore.getState().syncStatus).toBe('offline')
    expect(useStore.getState().syncError).toBeTruthy()
  })

  it('probes the backend and marks cloud unavailable when it is missing', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ user: null, authEnabled: true }))
    )
    await probeCloud()
    expect(useStore.getState().cloudAvailable).toBe(true)
    expect(useStore.getState().authEnabled).toBe(true)
    expect(useStore.getState().accountUser).toBeNull()

    vi.unstubAllGlobals()
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ error: 'Not found' }, 404)))
    await probeCloud()
    expect(useStore.getState().cloudAvailable).toBe(false)
    expect(useStore.getState().authEnabled).toBe(false)
  })

  it('skips syncing while signed out', async () => {
    resetStore({ accountUser: null })
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const result = await syncNow({ force: true })
    expect(result.skipped).toBe(true)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('retries a failed sync with backoff without waiting for an edit', async () => {
    let calls = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        calls += 1
        if (calls === 1) throw new TypeError('network down')
        return jsonResponse({ pages: [], deleted: [] })
      })
    )
    await syncNow()
    expect(useStore.getState().syncStatus).toBe('offline')
    await vi.advanceTimersByTimeAsync(60100)
    expect(calls).toBe(2)
    expect(useStore.getState().syncStatus).toBe('synced')
  })

  it('re-syncs for the new account when sign-in changes during an in-flight sync', async () => {
    let calls = 0
    let release
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        calls += 1
        if (calls === 1) await new Promise((r) => { release = r })
        return jsonResponse({ pages: [], deleted: [] })
      })
    )
    const first = syncNow({ force: true })
    await vi.advanceTimersByTimeAsync(0)
    useStore.setState({ accountUser: { id: 'u2', login: 'b', name: 'B', avatarUrl: '' } })
    const coalesced = syncNow()
    release()
    await first
    await coalesced
    await vi.advanceTimersByTimeAsync(10)
    expect(calls).toBe(2)
  })

  it('pushes local edits made while a sync request is in flight', async () => {
    let calls = 0
    let releaseFirst
    const pushedContents = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url, init) => {
        calls += 1
        const body = JSON.parse(init.body)
        pushedContents.push(body.pages[0]?.content)
        if (calls === 1) {
          await new Promise((r) => {
            releaseFirst = r
          })
          return jsonResponse({ pages: body.pages, deleted: [] })
        }
        return jsonResponse({ pages: body.pages, deleted: [] })
      })
    )
    const first = syncNow({ force: true })
    await vi.advanceTimersByTimeAsync(0)
    useStore.getState().updatePage('a', { content: 'edited-in-flight' })
    releaseFirst()
    await first
    await vi.advanceTimersByTimeAsync(1300)
    expect(calls).toBe(2)
    expect(pushedContents).toEqual(['local', 'edited-in-flight'])
  })

  it('does not sign out a newly signed-in user when an old account sync returns 401', async () => {
    let releaseFirst
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        if (!releaseFirst) {
          await new Promise((r) => {
            releaseFirst = r
          })
          return jsonResponse({ error: 'Unauthorized' }, 401)
        }
        return jsonResponse({ pages: [], deleted: [] })
      })
    )
    const first = syncNow({ force: true })
    await vi.advanceTimersByTimeAsync(0)
    useStore.setState({ accountUser: { id: 'u2', login: 'b', name: 'B', avatarUrl: '' } })
    releaseFirst()
    await first
    expect(useStore.getState().accountUser?.id).toBe('u2')
  })
})

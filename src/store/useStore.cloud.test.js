import { beforeEach, describe, expect, it } from 'vitest'
import { normalizePersisted, useStore } from './useStore.js'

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

function resetStore(overrides = {}) {
  useStore.setState({
    pages: [page('a'), page('b')],
    activePageId: 'a',
    pageSnapshots: {},
    deletedPages: {},
    previewMarkdown: false,
    previewSnapshot: null,
    modeUndoStack: [],
    modeRedoStack: [],
    modeSwitchPending: false,
    modeSwitchPendingPageId: null,
    externalContentVersion: 0,
    cloudAvailable: false,
    authEnabled: false,
    accountUser: null,
    syncStatus: 'idle',
    syncError: null,
    lastSyncedAt: null,
    ...overrides,
  })
}

describe('cloud sync store support', () => {
  beforeEach(() => resetStore())

  it('records tombstones on deletePage and deleteAllPages', () => {
    useStore.getState().deletePage('a')
    const afterOne = useStore.getState()
    expect(afterOne.pages.map((p) => p.id)).toEqual(['b'])
    expect(afterOne.deletedPages.a).toBeTypeOf('number')

    useStore.getState().deleteAllPages()
    const afterAll = useStore.getState()
    expect(afterAll.pages).toHaveLength(1)
    expect(afterAll.pages[0].id).not.toBe('b')
    expect(afterAll.deletedPages.a).toBe(afterOne.deletedPages.a)
    expect(afterAll.deletedPages.b).toBeTypeOf('number')
  })

  it('bumps modifiedAt for metadata edits without changing updatedAt', () => {
    const state = useStore.getState()
    const oldModified = useStore.getState().pages[0].modifiedAt
    state.pinPage('a')
    expect(useStore.getState().pages[0].updatedAt).toBe(1)
    expect(useStore.getState().pages[0].modifiedAt).toBeGreaterThanOrEqual(oldModified)
    const pinnedModified = useStore.getState().pages[0].modifiedAt

    useStore.getState().renamePage('a', 'New title')
    expect(useStore.getState().pages[0].updatedAt).toBe(1)
    expect(useStore.getState().pages[0].modifiedAt).toBeGreaterThanOrEqual(pinnedModified)

    useStore.getState().setPageGoal('a', 'word', 100)
    expect(useStore.getState().pages[0].updatedAt).toBe(1)
    expect(useStore.getState().pages[0].modifiedAt).toBeGreaterThanOrEqual(pinnedModified)

    useStore.getState().updatePage('a', { content: 'edited' })
    expect(useStore.getState().pages[0].updatedAt).toBeGreaterThan(1)
    expect(useStore.getState().pages[0].modifiedAt).toBe(
      useStore.getState().pages[0].updatedAt
    )
  })

  it('applies remote pages and tombstones to the live store', () => {
    resetStore({
      pages: [
        page('a', { content: 'local a', updatedAt: 100, modifiedAt: 100 }),
        page('b', { content: 'local b', updatedAt: 50, modifiedAt: 50 }),
        page('dead', { content: 'deleted elsewhere', updatedAt: 10, modifiedAt: 10 }),
      ],
      activePageId: 'a',
    })
    const beforeVersion = useStore.getState().externalContentVersion
    useStore.getState().applyCloudSync({
      pages: [
        page('a', { content: 'remote a', updatedAt: 200, modifiedAt: 200 }),
        page('c', { content: 'new remote', updatedAt: 150, modifiedAt: 150 }),
      ],
      deleted: [{ id: 'dead', deletedAt: 120 }],
    })
    const state = useStore.getState()
    expect(state.pages.map((p) => p.id)).toEqual(['a', 'b', 'c'])
    expect(state.pages.find((p) => p.id === 'a').content).toBe('remote a')
    expect(state.pages.find((p) => p.id === 'b').content).toBe('local b')
    expect(state.deletedPages.dead).toBe(120)
    expect(state.activePageId).toBe('a')
    expect(state.externalContentVersion).toBe(beforeVersion + 1)
  })

  it('switches the active page when it is deleted remotely and creates one if empty', () => {
    useStore.getState().applyCloudSync({
      pages: [page('b', { updatedAt: 5 })],
      deleted: [{ id: 'a', deletedAt: 10 }],
    })
    expect(useStore.getState().activePageId).toBe('b')

    resetStore({
      pages: [page('only', { updatedAt: 10, modifiedAt: 10 })],
      activePageId: 'only',
    })
    const version = useStore.getState().externalContentVersion
    useStore.getState().applyCloudSync({
      pages: [],
      deleted: [{ id: 'only', deletedAt: 20 }],
    })
    const state = useStore.getState()
    expect(state.pages).toHaveLength(1)
    expect(state.activePageId).toBe(state.pages[0].id)
    expect(state.externalContentVersion).toBe(version + 1)
  })

  it('normalizes deletedPages and derives modifiedAt for older persisted pages', () => {
    const normalized = normalizePersisted({
      pages: [{ id: 'a', content: 'x', updatedAt: 42 }],
      deletedPages: { gone: 10, bad: -1, worse: 'nope' },
    })
    expect(normalized.pages[0].modifiedAt).toBe(42)
    expect(normalized.deletedPages).toEqual({ gone: 10 })
  })
})

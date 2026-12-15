import { beforeEach, describe, expect, it } from 'vitest'
import {
  duplicateTitle,
  isEmptyDraftPage,
  normalizePersisted,
  useStore,
} from './useStore.js'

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

describe('page actions', () => {
  beforeEach(() => {
    useStore.setState({
      pages: [page('a'), page('b'), page('c', { updatedAt: 3 })],
      activePageId: 'a',
      pageSnapshots: {},
      previewMarkdown: false,
      previewSnapshot: null,
      counterMode: 'words',
    })
  })

  it('pins without changing updatedAt and unpins cleanly', () => {
    useStore.getState().pinPage('a')
    expect(useStore.getState().pages.find((p) => p.id === 'a').pinnedAt).toBeTypeOf('number')
    expect(useStore.getState().pages.find((p) => p.id === 'a').updatedAt).toBe(1)
    useStore.getState().unpinPage('a')
    expect(useStore.getState().pages.find((p) => p.id === 'a').pinnedAt).toBeNull()
  })

  it('reorders pages by dragging id onto target id', () => {
    useStore.getState().reorderPages('c', 'a')
    expect(useStore.getState().pages.map((p) => p.id)).toEqual(['c', 'a', 'b'])
    useStore.getState().reorderPages('a', 'b')
    expect(useStore.getState().pages.map((p) => p.id)).toEqual(['c', 'b', 'a'])
  })

  it('reuses a single hidden blank draft for New page', () => {
    useStore.setState({
      pages: [page('a', { title: 'A' })],
      activePageId: 'a',
    })
    const firstId = useStore.getState().addPage()
    const state1 = useStore.getState()
    expect(state1.pages).toHaveLength(2)
    expect(state1.activePageId).toBe(firstId)
    expect(isEmptyDraftPage(state1.pages.find((p) => p.id === firstId))).toBe(true)

    const secondId = useStore.getState().addPage()
    const state2 = useStore.getState()
    expect(secondId).toBe(firstId)
    expect(state2.pages).toHaveLength(2)
    expect(state2.activePageId).toBe(firstId)

    useStore.getState().setActivePage('a')
    const thirdId = useStore.getState().addPage()
    expect(thirdId).toBe(firstId)
    expect(useStore.getState().pages).toHaveLength(2)
  })

  it('shows a draft once it has content or a rename', () => {
    const draft = page('d', { title: '', content: '', isCustomTitle: false })
    expect(isEmptyDraftPage(draft)).toBe(true)
    expect(isEmptyDraftPage({ ...draft, content: ' ' })).toBe(true)
    expect(isEmptyDraftPage({ ...draft, content: 'x' })).toBe(false)
    expect(isEmptyDraftPage({ ...draft, title: 'Renamed', isCustomTitle: true })).toBe(false)
  })

  it('renames with custom title and resumes auto titles when cleared', () => {
    useStore.getState().renamePage('a', '  My title  ')
    expect(useStore.getState().pages[0]).toMatchObject({
      title: 'My title',
      isCustomTitle: true,
      updatedAt: 1,
    })
    useStore.getState().renamePage('a', '   ')
    expect(useStore.getState().pages[0]).toMatchObject({
      title: '',
      isCustomTitle: false,
    })
  })

  it('stores per-page goals and clears them', () => {
    useStore.getState().setPageGoal('a', 'word', 500)
    expect(useStore.getState().pages[0]).toMatchObject({ goalType: 'word', goalValue: 500 })
    useStore.getState().setPageGoal('a', 'character', '250')
    expect(useStore.getState().pages[0]).toMatchObject({
      goalType: 'character',
      goalValue: 250,
    })
    useStore.getState().clearPageGoal('a')
    expect(useStore.getState().pages[0]).toMatchObject({ goalType: null, goalValue: null })
  })

  it('sets counter mode', () => {
    useStore.getState().setCounterMode('characters')
    expect(useStore.getState().counterMode).toBe('characters')
    useStore.getState().setCounterMode('garbage')
    expect(useStore.getState().counterMode).toBe('words')
  })

  it('keeps a page whose createdAt is null or invalid', () => {
    const normalized = normalizePersisted({
      pages: [
        page('a', { createdAt: null, content: 'keep me' }),
        page('b', { createdAt: 'not-a-number' }),
      ],
    })
    expect(normalized.pages).toHaveLength(2)
    expect(normalized.pages[0].content).toBe('keep me')
    expect(normalized.pages[0].createdAt).toBe(1)
  })

  it('does not wipe current pages when the stored state has no pages array', () => {
    const normalized = normalizePersisted({ theme: 'dark' })
    expect(normalized.pages).toBeUndefined()
    const options = useStore.persist.getOptions()
    const current = {
      ...useStore.getState(),
      activePageId: 'b',
      pages: [page('a'), page('b')],
    }
    const merged = options.merge({ theme: 'dark' }, current)
    expect(merged.pages.map((p) => p.id)).toEqual(['a', 'b'])
    expect(merged.theme).toBe('dark')
  })

  it('merge keeps the current tab active page and takes remote page content', () => {
    const options = useStore.persist.getOptions()
    const current = {
      ...useStore.getState(),
      activePageId: 'b',
      pages: [page('a'), page('b', { content: 'local b' })],
    }
    const merged = options.merge(
      {
        pages: [page('a', { content: 'remote a' }), page('b', { content: 'remote b' })],
        activePageId: 'a',
      },
      current
    )
    expect(merged.activePageId).toBe('b')
    expect(merged.pages.find((p) => p.id === 'b').content).toBe('remote b')
  })

  it('preview snapshot state is transient and cleared by restore', () => {
    useStore.getState().setPreviewMarkdown(true)
    expect(useStore.getState().previewMarkdown).toBe(true)
    useStore.getState().setPreviewSnapshot({ id: 's1', content: 'old' })
    expect(useStore.getState().previewMarkdown).toBe(false)
    expect(useStore.getState().previewSnapshot.id).toBe('s1')
    useStore.getState().exitPreview()
    expect(useStore.getState().previewSnapshot).toBeNull()
  })

  it('keeps word goals and drops incomplete goals when rehydrating', () => {
    const normalized = normalizePersisted({
      pages: [
        page('a', { goalType: 'word', goalValue: 250 }),
        page('b', { goalType: 'character', goalValue: 1000 }),
        page('c', { goalType: 'word', goalValue: null }),
        page('d', { goalType: 'bogus', goalValue: 10 }),
      ],
    })
    expect(normalized.pages[0]).toMatchObject({ goalType: 'word', goalValue: 250 })
    expect(normalized.pages[1]).toMatchObject({ goalType: 'character', goalValue: 1000 })
    expect(normalized.pages[2]).toMatchObject({ goalType: null, goalValue: null })
    expect(normalized.pages[3]).toMatchObject({ goalType: null, goalValue: null })
  })

  it('promotes an unchanged auto snapshot when saving a manual version', () => {
    useStore.setState({ pageSnapshots: {} })
    useStore.getState().savePageSnapshot('a', { source: 'auto', label: 'Auto save' })
    expect(useStore.getState().pageSnapshots.a[0].source).toBe('auto')
    const promoted = useStore.getState().savePageSnapshot('a', {
      source: 'manual',
      label: 'Saved version',
    })
    expect(promoted.source).toBe('manual')
    expect(useStore.getState().pageSnapshots.a).toHaveLength(1)
    expect(useStore.getState().pageSnapshots.a[0].label).toBe('Saved version')
  })

  it('merges pages per id on cross-tab rehydrate and keeps local-only pages', () => {
    const options = useStore.persist.getOptions()
    const current = {
      ...useStore.getState(),
      activePageId: 'a',
      pages: [
        page('a', { content: 'local newer', updatedAt: 50 }),
        page('local-only', { content: 'only here', updatedAt: 10 }),
      ],
    }
    const merged = options.merge(
      {
        pages: [
          page('a', { content: 'remote older', updatedAt: 20 }),
          page('remote-only', { content: 'from other tab', updatedAt: 30 }),
        ],
        activePageId: 'remote-only',
      },
      current
    )
    const byId = Object.fromEntries(merged.pages.map((p) => [p.id, p]))
    expect(byId.a.content).toBe('local newer')
    expect(byId['local-only'].content).toBe('only here')
    expect(byId['remote-only'].content).toBe('from other tab')
    expect(merged.activePageId).toBe('a')
  })

  it('drops local pages removed by another tab through persisted tombstones', () => {
    const options = useStore.persist.getOptions()
    const current = {
      ...useStore.getState(),
      activePageId: 'b',
      deletedPages: {},
      pages: [page('a', { updatedAt: 10 }), page('b', { updatedAt: 10 })],
    }
    const merged = options.merge(
      {
        pages: [page('b', { updatedAt: 10 })],
        deletedPages: { a: 20 },
        activePageId: 'b',
      },
      current
    )
    expect(merged.pages.map((p) => p.id)).toEqual(['b'])
    expect(merged.deletedPages).toEqual({ a: 20 })
    expect(merged.activePageId).toBe('b')
  })

  it('drops malformed snapshots and falls back from an invalid active page', () => {
    const normalized = normalizePersisted({
      pages: [page('a'), page('b')],
      activePageId: 'missing',
      pageSnapshots: {
        a: [
          { id: 'ok', content: 'x', createdAt: 1, source: 'manual', label: 'Saved' },
          { id: 42, content: 7 },
          'nope',
        ],
        b: 'not-an-array',
      },
    })
    expect(normalized.activePageId).toBe('a')
    expect(normalized.pageSnapshots.a).toHaveLength(1)
    expect(normalized.pageSnapshots.a[0].id).toBe('ok')
    expect(normalized.pageSnapshots.b).toBeUndefined()
  })

  it('fixes a stale activePageId on initStore', () => {
    useStore.setState({
      pages: [page('a'), page('b')],
      activePageId: 'gone',
    })
    useStore.getState().initStore()
    expect(useStore.getState().activePageId).toBe('a')
  })

  it('duplicates a page next to the original and makes it active', () => {
    useStore.setState({
      pages: [
        page('a', {
          title: 'Notes',
          content: '# Notes\n\nBody',
          pinnedAt: 42,
          goalType: 'word',
          goalValue: 300,
        }),
        page('b'),
      ],
      activePageId: 'a',
    })
    const copyId = useStore.getState().duplicatePage('a')
    const state = useStore.getState()
    const copy = state.pages.find((p) => p.id === copyId)
    expect(state.pages.map((p) => p.id)).toEqual(['a', copyId, 'b'])
    expect(copy).toMatchObject({
      title: 'Notes copy',
      isCustomTitle: true,
      content: '# Notes\n\nBody',
      pinnedAt: null,
      goalType: 'word',
      goalValue: 300,
    })
    expect(copy.id).not.toBe('a')
    expect(state.activePageId).toBe(copyId)

    const secondId = useStore.getState().duplicatePage(copyId)
    expect(useStore.getState().pages.find((p) => p.id === secondId).title).toBe('Notes copy 2')
    expect(useStore.getState().duplicatePage('missing')).toBeNull()
  })

  it('builds copy titles without stacking "copy"', () => {
    expect(duplicateTitle('Notes')).toBe('Notes copy')
    expect(duplicateTitle('Notes copy')).toBe('Notes copy 2')
    expect(duplicateTitle('Notes copy 2')).toBe('Notes copy 3')
    expect(duplicateTitle('   ')).toBe('')
  })

  it('adds pages with timestamps and goal defaults', () => {
    const id = useStore.getState().addPage()
    const created = useStore.getState().pages.find((p) => p.id === id)
    expect(created.createdAt).toBeTypeOf('number')
    expect(created.pinnedAt).toBeNull()
    expect(created.goalValue).toBeNull()
    expect(useStore.getState().activePageId).toBe(id)
  })
})

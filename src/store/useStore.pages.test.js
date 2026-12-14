import { beforeEach, describe, expect, it } from 'vitest'
import { useStore } from './useStore.js'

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
      groupPagesBy: 'none',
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

  it('sets counter mode and page grouping', () => {
    useStore.getState().setCounterMode('characters')
    expect(useStore.getState().counterMode).toBe('characters')
    useStore.getState().setCounterMode('garbage')
    expect(useStore.getState().counterMode).toBe('words')
    useStore.getState().setGroupPagesBy('date')
    expect(useStore.getState().groupPagesBy).toBe('date')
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

  it('adds pages with timestamps and goal defaults', () => {
    const id = useStore.getState().addPage()
    const created = useStore.getState().pages.find((p) => p.id === id)
    expect(created.createdAt).toBeTypeOf('number')
    expect(created.pinnedAt).toBeNull()
    expect(created.goalValue).toBeNull()
    expect(useStore.getState().activePageId).toBe(id)
  })
})

import { beforeEach, describe, expect, it } from 'vitest'
import { useStore } from './useStore.js'

describe('page snapshots and mode undo', () => {
  beforeEach(() => {
    useStore.setState({
      pages: [
        {
          id: 'p1',
          title: 'Test',
          content: 'hello',
          updatedAt: 1,
          isCustomTitle: true,
        },
      ],
      activePageId: 'p1',
      pageSnapshots: {},
      modeUndoStack: [],
      modeRedoStack: [],
      modeSwitchPending: false,
      editorMode: 'richtext',
    })
  })

  it('saves and restores a snapshot', () => {
    useStore.getState().updatePage('p1', { content: 'v2' })
    useStore.getState().savePageSnapshot('p1', { source: 'manual', label: 'Saved version' })
    expect(useStore.getState().pageSnapshots.p1).toHaveLength(1)

    useStore.getState().updatePage('p1', { content: 'v3' })
    useStore.getState().restorePageSnapshot('p1', useStore.getState().pageSnapshots.p1[0].id)
    // latest may be "Before restore" then original — content should be v2
    expect(useStore.getState().pages[0].content).toBe('v2')
  })

  it('skips duplicate snapshot of same content', () => {
    useStore.getState().savePageSnapshot('p1', { source: 'auto', label: 'A' })
    useStore.getState().savePageSnapshot('p1', { source: 'auto', label: 'B' })
    expect(useStore.getState().pageSnapshots.p1).toHaveLength(1)
  })

  it('does not restore stale content after the page was edited or switched', () => {
    useStore.setState({
      pages: [
        { id: 'a', title: 'A', content: 'A1', updatedAt: 1, isCustomTitle: false },
        { id: 'b', title: 'B', content: 'B1', updatedAt: 1, isCustomTitle: false },
      ],
      activePageId: 'b',
      pageSnapshots: {},
      modeUndoStack: [],
      modeRedoStack: [],
      modeSwitchPending: false,
      modeSwitchPendingPageId: null,
      editorMode: 'richtext',
    })
    useStore.getState().toggleEditorMode()
    expect(useStore.getState().modeSwitchPending).toBe(true)
    useStore.getState().updatePage('b', { content: 'B2' })
    expect(useStore.getState().modeSwitchPending).toBe(false)
    useStore.getState().setActivePage('a')
    useStore.getState().toggleEditorMode()
    useStore.getState().setActivePage('b')
    expect(useStore.getState().undoModeSwitch()).toBe(false)
    expect(useStore.getState().pages.find((p) => p.id === 'b').content).toBe('B2')
  })

  it('undoes mode switch when pending', () => {
    useStore.getState().updatePage('p1', { content: 'before-switch' })
    // clear pending from updatePage
    useStore.setState({ modeSwitchPending: false })
    useStore.getState().toggleEditorMode()
    expect(useStore.getState().editorMode).toBe('markdown')
    expect(useStore.getState().modeSwitchPending).toBe(true)

    const ok = useStore.getState().undoModeSwitch()
    expect(ok).toBe(true)
    expect(useStore.getState().editorMode).toBe('richtext')
    expect(useStore.getState().pages[0].content).toBe('before-switch')

    // Redoing a mode switch allows undoing it again.
    expect(useStore.getState().redoModeSwitch()).toBe(true)
    expect(useStore.getState().editorMode).toBe('markdown')
    expect(useStore.getState().modeSwitchPending).toBe(true)
    expect(useStore.getState().undoModeSwitch()).toBe(true)
    expect(useStore.getState().editorMode).toBe('richtext')
  })
})

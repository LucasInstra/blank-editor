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
  })
})

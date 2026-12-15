import { beforeEach, describe, expect, it } from 'vitest'
import { normalizePersisted, useStore } from './useStore.js'

describe('editor prefs', () => {
  beforeEach(() => {
    useStore.setState({
      editorMode: 'richtext',
      showFixedToolbar: true,
      theme: 'system',
      typeface: 'sans',
      textSize: 'regular',
      spellcheck: false,
      selectedWordCount: 0,
    })
  })

  it('toggles editor mode', () => {
    useStore.getState().toggleEditorMode()
    expect(useStore.getState().editorMode).toBe('markdown')
    useStore.getState().toggleEditorMode()
    expect(useStore.getState().editorMode).toBe('richtext')
  })

  it('toggles the formatting toolbar', () => {
    useStore.getState().toggleFixedToolbar()
    expect(useStore.getState().showFixedToolbar).toBe(false)
  })

  it('setEditorMode sets explicit mode', () => {
    useStore.getState().setEditorMode('markdown')
    expect(useStore.getState().editorMode).toBe('markdown')
  })

  it('persists appearance prefs', () => {
    useStore.getState().setTheme('dark')
    useStore.getState().setTypeface('serif')
    useStore.getState().setTextSize('large')
    useStore.getState().toggleSpellcheck()
    const state = useStore.getState()
    expect(state.theme).toBe('dark')
    expect(state.typeface).toBe('serif')
    expect(state.textSize).toBe('large')
    expect(state.spellcheck).toBe(true)
  })

  it('shows the welcome screen until completed and persists the flag', () => {
    useStore.setState({ hasSeenWelcome: false })
    expect(useStore.getState().hasSeenWelcome).toBe(false)
    expect(normalizePersisted({ pages: [] }).hasSeenWelcome).toBe(false)
    expect(normalizePersisted({ pages: [], hasSeenWelcome: true }).hasSeenWelcome).toBe(true)
    useStore.getState().completeWelcome()
    expect(useStore.getState().hasSeenWelcome).toBe(true)
  })

  it('normalizes selected word count and clears it on page change', () => {
    useStore.getState().setSelectedWordCount(12.9)
    expect(useStore.getState().selectedWordCount).toBe(12)
    useStore.getState().setSelectedWordCount(0)
    useStore.getState().setSelectedWordCount(-3)
    expect(useStore.getState().selectedWordCount).toBe(0)

    useStore.setState({
      pages: [
        { id: 'a', title: 'A', content: '', updatedAt: 1, isCustomTitle: false },
        { id: 'b', title: 'B', content: '', updatedAt: 2, isCustomTitle: false },
      ],
      activePageId: 'a',
    })
    useStore.getState().setSelectedWordCount(5)
    useStore.getState().setActivePage('b')
    expect(useStore.getState().selectedWordCount).toBe(0)
  })
})

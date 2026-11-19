
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { nanoid } from 'nanoid'
import {
  createSnapshot,
  trimSnapshots,
  MAX_SNAPSHOTS_PER_PAGE,
} from '../lib/pageHistory'

const createPage = () => ({
  id: nanoid(10),
  title: '',
  content: '',
  updatedAt: Date.now(),
  isCustomTitle: false,
})

const MAX_MODE_UNDO = 30

export const useStore = create(
  persist(
    (set, get) => ({
      pages: [],
      activePageId: null,
      pageSnapshots: {},
      externalContentVersion: 0,

      // Session-only mode-switch undo (not persisted)
      modeUndoStack: [],
      modeRedoStack: [],
      modeSwitchPending: false,

      isSidebarOpen: false,
      showCounter: false,
      pageWidth: 'standard',

      editorMode: 'richtext',
      showBubbleToolbar: true,
      showFixedToolbar: true,

      theme: 'system',
      typeface: 'sans',
      textSize: 'regular',
      spellcheck: false,

      // Transient UI state (not persisted)
      selectedWordCount: 0,

      toggleCounter: () => set((state) => ({ showCounter: !state.showCounter })),
      setTheme: (theme) => set({ theme }),
      setTypeface: (typeface) => set({ typeface }),
      setTextSize: (textSize) => set({ textSize }),
      toggleSpellcheck: () => set((state) => ({ spellcheck: !state.spellcheck })),
      setSelectedWordCount: (count) =>
        set((state) => {
          const next = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0
          return state.selectedWordCount === next ? {} : { selectedWordCount: next }
        }),
      setPageWidth: (width) =>
        set((state) => ({
          pageWidth: width,
          ...(width === 'full' && state.isSidebarOpen ? { isSidebarOpen: false } : {}),
        })),

      toggleEditorMode: () => {
        const state = get()
        const page = state.pages.find((p) => p.id === state.activePageId)
        const nextMode = state.editorMode === 'richtext' ? 'markdown' : 'richtext'
        if (page) {
          get().savePageSnapshot(page.id, {
            source: 'auto',
            label: `Before ${nextMode === 'markdown' ? 'Markdown' : 'Rich-text'} mode`,
          })
          const entry = {
            pageId: page.id,
            content: page.content,
            editorMode: state.editorMode,
          }
          set({
            editorMode: nextMode,
            modeUndoStack: [entry, ...state.modeUndoStack].slice(0, MAX_MODE_UNDO),
            modeRedoStack: [],
            modeSwitchPending: true,
            selectedWordCount: 0,
          })
          return
        }
        set({ editorMode: nextMode, selectedWordCount: 0 })
      },

      setEditorMode: (mode) => set({ editorMode: mode }),
      toggleBubbleToolbar: () =>
        set((state) => ({ showBubbleToolbar: !state.showBubbleToolbar })),
      toggleFixedToolbar: () =>
        set((state) => ({ showFixedToolbar: !state.showFixedToolbar })),

      addPage: () => {
        const newPage = createPage()
        set((state) => ({
          pages: [newPage, ...state.pages],
          activePageId: newPage.id,
        }))
      },

      importPage: ({ title, content }) => {
        const newPage = {
          ...createPage(),
          title: title || 'Imported page',
          content: content || '',
          isCustomTitle: true,
        }
        set((state) => ({
          pages: [newPage, ...state.pages],
          activePageId: newPage.id,
          isSidebarOpen: true,
        }))
        return newPage.id
      },

      deletePage: (id) =>
        set((state) => {
          const newPages = state.pages.filter((p) => p.id !== id)
          let newActiveId = state.activePageId
          if (id === state.activePageId) {
            newActiveId = newPages.length > 0 ? newPages[0].id : null
          }
          const { [id]: _removed, ...restSnaps } = state.pageSnapshots
          return {
            pages: newPages,
            activePageId: newActiveId,
            pageSnapshots: restSnaps,
            modeUndoStack: state.modeUndoStack.filter((e) => e.pageId !== id),
            modeRedoStack: state.modeRedoStack.filter((e) => e.pageId !== id),
          }
        }),

      updatePage: (id, updates) =>
        set((state) => ({
          pages: state.pages.map((p) =>
            p.id === id ? { ...p, ...updates, updatedAt: Date.now() } : p
          ),
          ...(updates.content !== undefined ? { modeSwitchPending: false } : {}),
        })),

      setActivePage: (id) => set({ activePageId: id, selectedWordCount: 0 }),

      toggleSidebar: () => set((state) => ({ isSidebarOpen: !state.isSidebarOpen })),
      hideSidebarIfFullWidth: () =>
        set((state) => {
          if (state.pageWidth === 'full' && state.isSidebarOpen) {
            return { isSidebarOpen: false }
          }
          return {}
        }),

      savePageSnapshot: (pageId, { source = 'auto', label = '' } = {}) => {
        const state = get()
        const page = state.pages.find((p) => p.id === pageId)
        if (!page) return null
        const list = state.pageSnapshots[pageId] || []
        if (list[0]?.content === page.content) return list[0]
        const snap = createSnapshot(page.content, { source, label })
        const next = trimSnapshots([snap, ...list], MAX_SNAPSHOTS_PER_PAGE)
        set({
          pageSnapshots: { ...state.pageSnapshots, [pageId]: next },
        })
        return snap
      },

      restorePageSnapshot: (pageId, snapshotId) => {
        const state = get()
        const list = state.pageSnapshots[pageId] || []
        const snap = list.find((s) => s.id === snapshotId)
        if (!snap) return false
        const page = state.pages.find((p) => p.id === pageId)
        if (!page) return false
        if (page.content !== snap.content) {
          get().savePageSnapshot(pageId, {
            source: 'auto',
            label: 'Before restore',
          })
        }
        get().updatePage(pageId, { content: snap.content })
        set((s) => ({ externalContentVersion: s.externalContentVersion + 1 }))
        return true
      },

      undoModeSwitch: () => {
        const state = get()
        if (!state.modeSwitchPending) return false
        const pageId = state.activePageId
        const idx = state.modeUndoStack.findIndex((e) => e.pageId === pageId)
        if (idx < 0) return false
        const entry = state.modeUndoStack[idx]
        const page = state.pages.find((p) => p.id === pageId)
        if (!page) return false
        const redoEntry = {
          pageId,
          content: page.content,
          editorMode: state.editorMode,
        }
        const nextUndo = state.modeUndoStack.filter((_, i) => i !== idx)
        set({
          editorMode: entry.editorMode,
          modeUndoStack: nextUndo,
          modeRedoStack: [redoEntry, ...state.modeRedoStack].slice(0, MAX_MODE_UNDO),
          modeSwitchPending: false,
          externalContentVersion: state.externalContentVersion + 1,
          pages: state.pages.map((p) =>
            p.id === pageId
              ? { ...p, content: entry.content, updatedAt: Date.now() }
              : p
          ),
        })
        return true
      },

      redoModeSwitch: () => {
        const state = get()
        const pageId = state.activePageId
        const idx = state.modeRedoStack.findIndex((e) => e.pageId === pageId)
        if (idx < 0) return false
        const entry = state.modeRedoStack[idx]
        const page = state.pages.find((p) => p.id === pageId)
        if (!page) return false
        const undoEntry = {
          pageId,
          content: page.content,
          editorMode: state.editorMode,
        }
        const nextRedo = state.modeRedoStack.filter((_, i) => i !== idx)
        set({
          editorMode: entry.editorMode,
          modeRedoStack: nextRedo,
          modeUndoStack: [undoEntry, ...state.modeUndoStack].slice(0, MAX_MODE_UNDO),
          modeSwitchPending: false,
          externalContentVersion: state.externalContentVersion + 1,
          pages: state.pages.map((p) =>
            p.id === pageId
              ? { ...p, content: entry.content, updatedAt: Date.now() }
              : p
          ),
        })
        return true
      },

      initStore: () =>
        set((state) => {
          if (state.pages.length === 0) {
            const newPage = createPage()
            return {
              pages: [newPage],
              activePageId: newPage.id,
            }
          }
          if (!state.activePageId && state.pages.length > 0) {
            return { activePageId: state.pages[0].id }
          }
          return {}
        }),
    }),
    {
      name: 'blank-page-storage',
      partialize: (state) => ({
        pages: state.pages,
        activePageId: state.activePageId,
        pageSnapshots: state.pageSnapshots,
        isSidebarOpen: state.isSidebarOpen,
        showCounter: state.showCounter,
        pageWidth: state.pageWidth,
        editorMode: state.editorMode,
        showBubbleToolbar: state.showBubbleToolbar,
        showFixedToolbar: state.showFixedToolbar,
        theme: state.theme,
        typeface: state.typeface,
        textSize: state.textSize,
        spellcheck: state.spellcheck,
      }),
    }
  )
)

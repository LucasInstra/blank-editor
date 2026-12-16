import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { nanoid } from 'nanoid'
import { z } from 'zod'
import {
  createSnapshot,
  trimSnapshots,
  MAX_SNAPSHOTS_PER_PAGE,
} from '../lib/pageHistory'
import { idbStorage } from '../lib/persistStorage'
import { titleFromMarkdown } from '../lib/markdown'
import { clearPageHistory } from '../lib/pageUndoHistory'
import { mergeLibraries } from '../../shared/libraryMerge.js'

const createPage = () => {
  const now = Date.now()
  return {
    id: nanoid(10),
    title: '',
    content: '',
    updatedAt: now,
    modifiedAt: now,
    createdAt: now,
    pinnedAt: null,
    isCustomTitle: false,
    goalType: null,
    goalValue: null,
  }
}

/** Blank, untitled pages stay hidden until the user starts typing or renames them. */
export function isEmptyDraftPage(page) {
  if (!page) return false
  return (
    !page.isCustomTitle &&
    !(page.title || '').trim() &&
    !(page.content || '').trim()
  )
}

const MAX_MODE_UNDO = 30

const PageSchema = z
  .object({
    id: z.string().min(1),
    title: z.string().catch(''),
    content: z.string().catch(''),
    updatedAt: z.number().finite().catch(0),
    modifiedAt: z.number().finite().optional().catch(undefined),
    createdAt: z.number().finite().nullable().catch(null),
    pinnedAt: z.number().finite().nullable().catch(null),
    isCustomTitle: z.boolean().catch(false),
    goalType: z.enum(['word', 'character']).nullable().catch(null),
    goalValue: z.number().positive().nullable().catch(null),
  })
  .passthrough()

/** Validates one persisted page and fills defaults for older storage versions. */
function normalizePage(page) {
  const parsed = PageSchema.safeParse(page)
  if (!parsed.success) return null
  const data = parsed.data
  const now = Date.now()
  const hasGoal = Boolean(data.goalType && data.goalValue)
  const updatedAt = data.updatedAt || data.createdAt || now
  return {
    ...data,
    createdAt: data.createdAt ?? data.updatedAt ?? now,
    updatedAt,
    modifiedAt: data.modifiedAt || updatedAt,
    pinnedAt: data.pinnedAt ?? null,
    goalType: hasGoal ? data.goalType : null,
    goalValue: hasGoal ? data.goalValue : null,
  }
}

function normalizeDeletedPages(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const result = {}
  for (const [id, value] of Object.entries(raw)) {
    const ts = Number(value)
    if (typeof id === 'string' && id && Number.isFinite(ts) && ts > 0) result[id] = ts
  }
  return result
}

const SnapshotSchema = z
  .object({
    id: z.string().min(1),
    content: z.string().catch(''),
    createdAt: z.number().finite().catch(0),
    source: z.enum(['auto', 'manual']).catch('auto'),
    label: z.string().catch(''),
  })
  .passthrough()

function normalizeSnapshots(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const result = {}
  for (const [pageId, list] of Object.entries(raw)) {
    if (!Array.isArray(list)) continue
    const valid = list
      .map((item) => SnapshotSchema.safeParse(item))
      .filter((parsed) => parsed.success)
      .map((parsed) => parsed.data)
      .slice(0, MAX_SNAPSHOTS_PER_PAGE)
    if (valid.length > 0) result[pageId] = valid
  }
  return result
}

export function normalizePersisted(persisted) {
  if (!persisted || typeof persisted !== 'object') return persisted
  const normalized = {
    ...persisted,
    deletedPages: normalizeDeletedPages(persisted.deletedPages),
    pageSnapshots: normalizeSnapshots(persisted.pageSnapshots),
    counterMode: persisted.counterMode === 'characters' ? 'characters' : 'words',
    hasSeenWelcome: persisted.hasSeenWelcome === true,
  }
  // Only replace pages when the stored value actually has a pages array.
  if (Array.isArray(persisted.pages)) {
    const pages = persisted.pages.map(normalizePage).filter(Boolean)
    normalized.pages = pages
    normalized.activePageId = pages.some((p) => p.id === persisted.activePageId)
      ? persisted.activePageId
      : (pages[0]?.id ?? null)
  }
  return normalized
}

/** Per-page merge for cross-tab sync: newest wins, tombstones remove old pages. */
function mergePageLists(localPages, remotePages, localDeleted, remoteDeleted) {
  return mergeLibraries({
    localPages: localPages || [],
    localDeleted: localDeleted || {},
    remotePages: remotePages || [],
    remoteDeleted: remoteDeleted || {},
  })
}

export const useStore = create(
  persist(
    (set, get) => ({
      pages: [],
      activePageId: null,
      pageSnapshots: {},
      deletedPages: {},
      externalContentVersion: 0,

      // Cloud sync state (session-only; pages/deletedPages are persisted)
      cloudAvailable: false,
      authEnabled: false,
      authMethods: { github: false, google: false, email: false },
      accountUser: null,
      accountProfiles: {},
      syncStatus: 'idle',
      syncError: null,
      lastSyncedAt: null,

      // Session-only mode-switch undo (not persisted)
      modeUndoStack: [],
      modeRedoStack: [],
      modeSwitchPending: false,
      modeSwitchPendingPageId: null,

      isSidebarOpen: false,
      showCounter: false,
      pageWidth: 'standard',
      counterMode: 'words',

      editorMode: 'richtext',
      showFixedToolbar: true,

      theme: 'system',
      typeface: 'sans',
      textSize: 'regular',
      language: 'en',
      spellcheck: false,
      profileName: '',
      profileAvatar: null,
      hasSeenWelcome: false,

      // Transient viewer state (not persisted)
      previewMarkdown: false,
      previewSnapshot: null,

      // Transient UI state (not persisted)
      selectedWordCount: 0,
      selectedCharacterCount: 0,

      toggleCounter: () => set((state) => ({ showCounter: !state.showCounter })),
      setCounterMode: (counterMode) =>
        set({ counterMode: counterMode === 'characters' ? 'characters' : 'words' }),
      setTheme: (theme) => set({ theme }),
      setTypeface: (typeface) => set({ typeface }),
      setTextSize: (textSize) => set({ textSize }),
      setLanguage: (language) => set({ language: language === 'pt-BR' ? 'pt-BR' : 'en' }),
      toggleSpellcheck: () => set((state) => ({ spellcheck: !state.spellcheck })),
      setProfile: ({ name, avatar }) =>
        set((state) => ({
          profileName: name === undefined ? state.profileName : name,
          profileAvatar: avatar === undefined ? state.profileAvatar : avatar,
        })),
      setAccountProfile: ({ name, avatar }) =>
        set((state) => {
          const id = state.accountUser?.id
          if (!id) return {}
          const current = state.accountProfiles?.[id] || {}
          return {
            accountProfiles: {
              ...(state.accountProfiles || {}),
              [id]: {
                ...current,
                ...(name !== undefined ? { name } : {}),
                ...(avatar !== undefined ? { avatar } : {}),
              },
            },
          }
        }),
      completeWelcome: () => set({ hasSeenWelcome: true }),
      setSelectedWordCount: (count) =>
        set((state) => {
          const next = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0
          return state.selectedWordCount === next ? {} : { selectedWordCount: next }
        }),
      setSelectedCharacterCount: (count) =>
        set((state) => {
          const next = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0
          return state.selectedCharacterCount === next ? {} : { selectedCharacterCount: next }
        }),
      setPageWidth: (width) =>
        set((state) => ({
          pageWidth: width,
          ...(width === 'full' && state.isSidebarOpen ? { isSidebarOpen: false } : {}),
        })),

      setPreviewMarkdown: (previewMarkdown) => set({ previewMarkdown: Boolean(previewMarkdown) }),
      setPreviewSnapshot: (previewSnapshot) =>
        set({
          previewSnapshot: previewSnapshot || null,
          ...(previewSnapshot ? { previewMarkdown: false } : {}),
        }),
      exitPreview: () => set({ previewMarkdown: false, previewSnapshot: null }),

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
            modeSwitchPendingPageId: page.id,
            selectedWordCount: 0,
            selectedCharacterCount: 0,
            previewMarkdown: false,
            previewSnapshot: null,
          })
          return
        }
        set({
          editorMode: nextMode,
          modeSwitchPending: false,
          modeSwitchPendingPageId: null,
          selectedWordCount: 0,
          selectedCharacterCount: 0,
        })
      },

      setEditorMode: (mode) => set({ editorMode: mode }),
      toggleFixedToolbar: () =>
        set((state) => ({ showFixedToolbar: !state.showFixedToolbar })),

      addPage: () => {
        const state = get()
        const existingDraft = state.pages.find(isEmptyDraftPage)
        if (existingDraft) {
          set({
            activePageId: existingDraft.id,
            previewMarkdown: false,
            previewSnapshot: null,
            selectedWordCount: 0,
            selectedCharacterCount: 0,
            modeSwitchPending: false,
            modeSwitchPendingPageId: null,
          })
          return existingDraft.id
        }
        const newPage = createPage()
        set((state) => ({
          pages: [newPage, ...state.pages],
          activePageId: newPage.id,
          previewMarkdown: false,
          previewSnapshot: null,
          selectedWordCount: 0,
          selectedCharacterCount: 0,
          modeSwitchPending: false,
          modeSwitchPendingPageId: null,
        }))
        return newPage.id
      },

      importPage: ({ title, content }) => {
        const now = Date.now()
        const newPage = {
          ...createPage(),
          title: title || 'Imported page',
          content: content || '',
          createdAt: now,
          updatedAt: now,
          modifiedAt: now,
          isCustomTitle: true,
        }
        set((state) => ({
          pages: [newPage, ...state.pages],
          activePageId: newPage.id,
          isSidebarOpen: true,
          previewMarkdown: false,
          previewSnapshot: null,
        }))
        return newPage.id
      },

      deletePage: (id) =>
        set((state) => {
          const removed = state.pages.some((p) => p.id === id)
          if (!removed) return {}
          const now = Date.now()
          const newPages = state.pages.filter((p) => p.id !== id)
          let newActiveId = state.activePageId
          if (id === state.activePageId) {
            const sorted = [...newPages].sort(
              (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)
            )
            newActiveId = sorted.length > 0 ? sorted[0].id : null
          }
          const { [id]: _removed, ...restSnaps } = state.pageSnapshots
          clearPageHistory(id)
          return {
            pages: newPages,
            activePageId: newActiveId,
            deletedPages: { ...state.deletedPages, [id]: now },
            pageSnapshots: restSnaps,
            modeUndoStack: state.modeUndoStack.filter((e) => e.pageId !== id),
            modeRedoStack: state.modeRedoStack.filter((e) => e.pageId !== id),
            ...(state.modeSwitchPendingPageId === id
              ? { modeSwitchPending: false, modeSwitchPendingPageId: null }
              : {}),
            selectedWordCount: 0,
            selectedCharacterCount: 0,
            previewMarkdown: false,
            previewSnapshot:
              state.previewSnapshot && id === state.activePageId ? null : state.previewSnapshot,
          }
        }),

      deleteAllPages: () => {
        const newPage = createPage()
        set((state) => {
          const now = Date.now()
          const tombstones = { ...state.deletedPages }
          for (const page of state.pages) {
            tombstones[page.id] = now
            clearPageHistory(page.id)
          }
          return {
            pages: [newPage],
            activePageId: newPage.id,
            deletedPages: tombstones,
            pageSnapshots: {},
            modeUndoStack: [],
            modeRedoStack: [],
            modeSwitchPending: false,
            modeSwitchPendingPageId: null,
            previewMarkdown: false,
            previewSnapshot: null,
            selectedWordCount: 0,
            selectedCharacterCount: 0,
          }
        })
        return newPage.id
      },

      updatePage: (id, updates) =>
        set((state) => {
          const contentChanged = updates.content !== undefined
          const now = Date.now()
          return {
            pages: state.pages.map((p) =>
              p.id === id ? { ...p, ...updates, updatedAt: now, modifiedAt: now } : p
            ),
            // Editing content invalidates any pending mode-switch undo for the page.
            ...(contentChanged
              ? {
                  modeSwitchPending: false,
                  modeSwitchPendingPageId: null,
                  modeUndoStack: state.modeUndoStack.filter((e) => e.pageId !== id),
                  modeRedoStack: state.modeRedoStack.filter((e) => e.pageId !== id),
                }
              : {}),
          }
        }),

      renamePage: (id, title) =>
        set((state) => {
          const trimmed = (title || '').trim()
          const now = Date.now()
          return {
            pages: state.pages.map((p) =>
              p.id === id
                ? {
                    ...p,
                    title: trimmed,
                    isCustomTitle: trimmed.length > 0,
                    modifiedAt: now,
                  }
                : p
            ),
          }
        }),

      pinPage: (id) =>
        set((state) => {
          const now = Date.now()
          return {
            pages: state.pages.map((p) =>
              p.id === id ? { ...p, pinnedAt: p.pinnedAt ?? now, modifiedAt: now } : p
            ),
          }
        }),

      unpinPage: (id) =>
        set((state) => {
          const now = Date.now()
          return {
            pages: state.pages.map((p) =>
              p.id === id ? { ...p, pinnedAt: null, modifiedAt: now } : p
            ),
          }
        }),

      reorderPages: (draggedId, targetId) =>
        set((state) => {
          const from = state.pages.findIndex((p) => p.id === draggedId)
          const to = state.pages.findIndex((p) => p.id === targetId)
          if (from < 0 || to < 0 || from === to) return {}
          const next = [...state.pages]
          const [item] = next.splice(from, 1)
          next.splice(to, 0, item)
          return { pages: next }
        }),

      setPageGoal: (pageId, goalType, goalValue) =>
        set((state) => {
          const now = Date.now()
          return {
            pages: state.pages.map((p) =>
              p.id === pageId
                ? {
                    ...p,
                    goalType: goalType === 'character' ? 'character' : 'word',
                    goalValue: goalValue > 0 ? Math.floor(goalValue) : null,
                    modifiedAt: now,
                  }
                : p
            ),
          }
        }),

      clearPageGoal: (pageId) =>
        set((state) => {
          const now = Date.now()
          return {
            pages: state.pages.map((p) =>
              p.id === pageId
                ? { ...p, goalType: null, goalValue: null, modifiedAt: now }
                : p
            ),
          }
        }),

      setActivePage: (id) =>
        set({
          activePageId: id,
          selectedWordCount: 0,
          selectedCharacterCount: 0,
          previewMarkdown: false,
          previewSnapshot: null,
          modeSwitchPending: false,
          modeSwitchPendingPageId: null,
        }),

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
        const head = list[0]
        if (head?.content === page.content) {
          if (source !== 'manual') return head
          // Saving a manual version of unchanged content promotes the head snapshot.
          const promoted = {
            ...head,
            source: 'manual',
            label: label || 'Saved version',
            createdAt: Date.now(),
          }
          set({
            pageSnapshots: { ...state.pageSnapshots, [pageId]: [promoted, ...list.slice(1)] },
          })
          return promoted
        }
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
        get().updatePage(pageId, {
          content: snap.content,
          ...(page.isCustomTitle ? {} : { title: titleFromMarkdown(snap.content) || '' }),
        })
        set((s) => ({
          externalContentVersion: s.externalContentVersion + 1,
          previewSnapshot: null,
          previewMarkdown: false,
        }))
        return true
      },

      undoModeSwitch: () => {
        const state = get()
        const pageId = state.activePageId
        if (
          !state.modeSwitchPending ||
          pageId === null ||
          state.modeSwitchPendingPageId !== pageId
        ) {
          return false
        }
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
        const now = Date.now()
        set({
          editorMode: entry.editorMode,
          modeUndoStack: nextUndo,
          modeRedoStack: [redoEntry, ...state.modeRedoStack].slice(0, MAX_MODE_UNDO),
          modeSwitchPending: false,
          modeSwitchPendingPageId: null,
          externalContentVersion: state.externalContentVersion + 1,
          pages: state.pages.map((p) =>
            p.id === pageId
              ? {
                  ...p,
                  content: entry.content,
                  title: p.isCustomTitle ? p.title : titleFromMarkdown(entry.content) || '',
                  updatedAt: now,
                  modifiedAt: now,
                }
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
        const now = Date.now()
        set({
          editorMode: entry.editorMode,
          modeRedoStack: nextRedo,
          modeUndoStack: [undoEntry, ...state.modeUndoStack].slice(0, MAX_MODE_UNDO),
          modeSwitchPending: false,
          modeSwitchPendingPageId: null,
          externalContentVersion: state.externalContentVersion + 1,
          pages: state.pages.map((p) =>
            p.id === pageId
              ? {
                  ...p,
                  content: entry.content,
                  title: p.isCustomTitle ? p.title : titleFromMarkdown(entry.content) || '',
                  updatedAt: now,
                  modifiedAt: now,
                }
              : p
          ),
        })
        return true
      },

      setCloudMeta: ({ available, authEnabled, authMethods } = {}) =>
        set((state) => {
          const nextAvailable =
            available === undefined ? state.cloudAvailable : Boolean(available)
          if (!nextAvailable) {
            return {
              cloudAvailable: false,
              authEnabled: false,
              authMethods: { github: false, google: false, email: false },
            }
          }
          const nextMethods = authMethods
            ? {
                github: Boolean(authMethods.github),
                google: Boolean(authMethods.google),
                email: Boolean(authMethods.email),
              }
            : state.authMethods
          const nextEnabled =
            authEnabled === undefined
              ? nextMethods.github || nextMethods.google || nextMethods.email
              : Boolean(authEnabled)
          return {
            cloudAvailable: nextAvailable,
            authEnabled: nextEnabled,
            authMethods: nextMethods,
          }
        }),

      setAccountUser: (user) =>
        set({
          accountUser: user || null,
          syncStatus: 'idle',
          syncError: null,
        }),

      setSyncStatus: (status, error = null) =>
        set({
          syncStatus: status,
          syncError: error,
          ...(status === 'synced' ? { lastSyncedAt: Date.now() } : {}),
        }),

      applyCloudSync: ({ pages: remotePages = [], deleted: remoteDeleted = [] } = {}) =>
        set((state) => {
          const merged = mergeLibraries({
            localPages: state.pages,
            localDeleted: state.deletedPages,
            remotePages,
            remoteDeleted,
          })
          const nextPages = [...merged.pages]
          const previousActive = state.pages.find((p) => p.id === state.activePageId)
          let activePageId = state.activePageId
          let externalContentVersion = state.externalContentVersion
          let previewMarkdown = state.previewMarkdown
          let previewSnapshot = state.previewSnapshot

          let nextActive = nextPages.find((p) => p.id === activePageId)
          if (!nextActive) {
            if (nextPages.length === 0) nextPages.push(createPage())
            const sorted = [...nextPages].sort(
              (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)
            )
            activePageId = sorted[0]?.id ?? null
            nextActive = nextPages.find((p) => p.id === activePageId)
            externalContentVersion += 1
            previewMarkdown = false
            previewSnapshot = null
          } else if (
            previousActive &&
            (previousActive.content !== nextActive.content ||
              previousActive.title !== nextActive.title ||
              previousActive.isCustomTitle !== nextActive.isCustomTitle)
          ) {
            externalContentVersion += 1
          }

          const existingIds = new Set(nextPages.map((p) => p.id))
          const pageSnapshots = {}
          for (const [id, list] of Object.entries(state.pageSnapshots)) {
            if (existingIds.has(id)) pageSnapshots[id] = list
          }

          return {
            pages: nextPages,
            activePageId,
            deletedPages: merged.deletedPages,
            pageSnapshots,
            externalContentVersion,
            previewMarkdown,
            previewSnapshot,
          }
        }),

      initStore: () =>
        set((state) => {
          if (state.pages.length === 0) {
            const newPage = createPage()
            return {
              pages: [newPage],
              activePageId: newPage.id,
            }
          }
          if (!state.pages.some((p) => p.id === state.activePageId)) {
            return { activePageId: state.pages[0].id }
          }
          return {}
        }),
    }),
    {
      name: 'blank-page-storage',
      version: 2,
      storage: createJSONStorage(() => idbStorage),
      migrate: (persisted) => normalizePersisted(persisted),
      merge: (persisted, current) => {
        const normalized = normalizePersisted(persisted) || {}
        const mixed = mergePageLists(
          current.pages,
          Array.isArray(normalized.pages) ? normalized.pages : [],
          current.deletedPages,
          normalized.deletedPages || {}
        )
        const pages = Array.isArray(normalized.pages) ? mixed.pages : current.pages
        const deletedPages = Array.isArray(normalized.pages)
          ? mixed.deletedPages
          : { ...(normalized.deletedPages || {}), ...(current.deletedPages || {}) }
        // Cross-tab hydration keeps this tab on its own page when it still exists.
        const keepActive =
          current.activePageId && pages.some((p) => p.id === current.activePageId)
            ? current.activePageId
            : null
        const remoteActive =
          normalized.activePageId && pages.some((p) => p.id === normalized.activePageId)
            ? normalized.activePageId
            : null
        return {
          ...current,
          ...normalized,
          pages,
          deletedPages,
          activePageId: keepActive ?? remoteActive ?? pages[0]?.id ?? null,
          pageSnapshots: normalized.pageSnapshots || current.pageSnapshots,
          counterMode: normalized.counterMode || current.counterMode,
        }
      },
      partialize: (state) => ({
        pages: state.pages,
        activePageId: state.activePageId,
        pageSnapshots: state.pageSnapshots,
        deletedPages: state.deletedPages,
        isSidebarOpen: state.isSidebarOpen,
        showCounter: state.showCounter,
        pageWidth: state.pageWidth,
        counterMode: state.counterMode,
        editorMode: state.editorMode,
        showFixedToolbar: state.showFixedToolbar,
        theme: state.theme,
        typeface: state.typeface,
        textSize: state.textSize,
        language: state.language,
        spellcheck: state.spellcheck,
        profileName: state.profileName,
        profileAvatar: state.profileAvatar,
        accountProfiles: state.accountProfiles,
        hasSeenWelcome: state.hasSeenWelcome,
      }),
    }
  )
)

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
import { writeStoredLanguage, writeStoredTheme } from '../lib/theme'
import { mergeLibraries, pageTimestamp } from '../../shared/libraryMerge.js'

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
const VALID_THEMES = new Set(['system', 'light', 'dark'])
const VALID_TYPEFACES = new Set(['sans', 'mono', 'serif'])
const VALID_TEXT_SIZES = new Set(['small', 'regular', 'large'])
const VALID_PAGE_WIDTHS = new Set(['standard', 'wide', 'full'])

const PageSchema = z
  .object({
    id: z.string().min(1),
    title: z.string().catch(''),
    content: z.string().catch(''),
    updatedAt: z.number().finite().nonnegative().catch(0),
    modifiedAt: z.number().finite().nonnegative().optional().catch(undefined),
    createdAt: z.number().finite().nonnegative().nullable().catch(null),
    pinnedAt: z.number().finite().nonnegative().nullable().catch(null),
    isCustomTitle: z.boolean().catch(false),
    goalType: z.enum(['word', 'character']).nullable().catch(null),
    goalValue: z.number().finite().positive().nullable().catch(null),
  })
  .passthrough()

/** Validates one persisted page and fills defaults for older storage versions. */
function normalizePage(page) {
  const parsed = PageSchema.safeParse(page)
  if (!parsed.success) return null
  const data = parsed.data
  const now = Date.now()
  const flooredGoal = data.goalValue ? Math.floor(data.goalValue) : 0
  const hasGoal = Boolean(data.goalType && flooredGoal > 0)
  const updatedAt = data.updatedAt || data.createdAt || now
  return {
    ...data,
    createdAt: data.createdAt || updatedAt,
    updatedAt,
    modifiedAt: data.modifiedAt || updatedAt,
    pinnedAt: data.pinnedAt ?? null,
    goalType: hasGoal ? data.goalType : null,
    goalValue: hasGoal ? flooredGoal : null,
  }
}

function normalizeDeletedPages(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const result = {}
  for (const [id, value] of Object.entries(raw)) {
    const ts = Number(value)
    if (typeof id === 'string' && id && Number.isFinite(ts) && ts > 0) {
      Object.defineProperty(result, id, {
        value: ts,
        enumerable: true,
        writable: true,
        configurable: true,
      })
    }
  }
  return result
}

const SnapshotSchema = z
  .object({
    id: z.string().min(1),
    content: z.string().catch(''),
    createdAt: z.number().finite().nonnegative().catch(0),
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

function normalizeAccountProfiles(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const result = {}
  for (const [id, profile] of Object.entries(raw)) {
    if (!id || !profile || typeof profile !== 'object' || Array.isArray(profile)) continue
    const next = {}
    if (typeof profile.name === 'string') next.name = profile.name
    if (typeof profile.avatar === 'string' || profile.avatar === null) {
      next.avatar = profile.avatar
    }
    result[id] = next
  }
  return result
}

function mergePageSnapshots(localSnaps, remoteSnaps, survivingIds) {
  const merged = {}
  const allIds = new Set([
    ...Object.keys(localSnaps || {}),
    ...Object.keys(remoteSnaps || {}),
  ])
  for (const pageId of allIds) {
    if (survivingIds && !survivingIds.has(pageId)) continue
    const byId = new Map()
    for (const snap of localSnaps?.[pageId] || []) {
      if (snap?.id) byId.set(snap.id, snap)
    }
    for (const snap of remoteSnaps?.[pageId] || []) {
      if (!snap?.id) continue
      const existing = byId.get(snap.id)
      if (!existing || (snap.createdAt || 0) >= (existing.createdAt || 0)) {
        byId.set(snap.id, snap)
      }
    }
    const sorted = Array.from(byId.values()).sort(
      (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
    )
    const trimmed = trimSnapshots(sorted, MAX_SNAPSHOTS_PER_PAGE)
    if (trimmed.length > 0) merged[pageId] = trimmed
  }
  return merged
}

export function normalizePersisted(persisted) {
  if (!persisted || typeof persisted !== 'object' || Array.isArray(persisted)) return persisted
  const normalized = {
    deletedPages: normalizeDeletedPages(persisted.deletedPages),
    pageSnapshots: normalizeSnapshots(persisted.pageSnapshots),
    counterMode: persisted.counterMode === 'characters' ? 'characters' : 'words',
    hasSeenWelcome: persisted.hasSeenWelcome === true,
  }
  if (typeof persisted.isSidebarOpen === 'boolean') {
    normalized.isSidebarOpen = persisted.isSidebarOpen
  }
  if (typeof persisted.showCounter === 'boolean') {
    normalized.showCounter = persisted.showCounter
  }
  if (VALID_PAGE_WIDTHS.has(persisted.pageWidth)) {
    normalized.pageWidth = persisted.pageWidth
  }
  if (persisted.editorMode === 'markdown' || persisted.editorMode === 'richtext') {
    normalized.editorMode = persisted.editorMode
  }
  if (typeof persisted.showFixedToolbar === 'boolean') {
    normalized.showFixedToolbar = persisted.showFixedToolbar
  }
  if (VALID_THEMES.has(persisted.theme)) {
    normalized.theme = persisted.theme
  }
  if (VALID_TYPEFACES.has(persisted.typeface)) {
    normalized.typeface = persisted.typeface
  }
  if (VALID_TEXT_SIZES.has(persisted.textSize)) {
    normalized.textSize = persisted.textSize
  }
  if (persisted.language === 'pt-BR' || persisted.language === 'en') {
    normalized.language = persisted.language
  }
  if (typeof persisted.spellcheck === 'boolean') {
    normalized.spellcheck = persisted.spellcheck
  }
  if (typeof persisted.profileName === 'string') {
    normalized.profileName = persisted.profileName
  }
  if (typeof persisted.profileAvatar === 'string' || persisted.profileAvatar === null) {
    normalized.profileAvatar = persisted.profileAvatar
  }
  if (persisted.accountProfiles && typeof persisted.accountProfiles === 'object') {
    normalized.accountProfiles = normalizeAccountProfiles(persisted.accountProfiles)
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
      setTheme: (theme) => {
        const next = VALID_THEMES.has(theme) ? theme : 'system'
        writeStoredTheme(next)
        set({ theme: next })
      },
      setTypeface: (typeface) =>
        set({ typeface: VALID_TYPEFACES.has(typeface) ? typeface : 'sans' }),
      setTextSize: (textSize) =>
        set({ textSize: VALID_TEXT_SIZES.has(textSize) ? textSize : 'regular' }),
      setLanguage: (language) => {
        const next = language === 'pt-BR' ? 'pt-BR' : 'en'
        writeStoredLanguage(next)
        set({ language: next })
      },
      toggleSpellcheck: () => set((state) => ({ spellcheck: !state.spellcheck })),
      setProfile: ({ name, avatar } = {}) =>
        set((state) => ({
          profileName: name === undefined ? state.profileName : name,
          profileAvatar: avatar === undefined ? state.profileAvatar : avatar,
        })),
      setAccountProfile: ({ name, avatar } = {}) =>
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
      setPageWidth: (width) => {
        const next = VALID_PAGE_WIDTHS.has(width) ? width : 'standard'
        set((state) => ({
          pageWidth: next,
          ...(next === 'full' && state.isSidebarOpen ? { isSidebarOpen: false } : {}),
        }))
      },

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

      setEditorMode: (mode) =>
        set((state) => {
          const next = mode === 'markdown' ? 'markdown' : 'richtext'
          return state.editorMode === next ? {} : { editorMode: next }
        }),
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

      importPage: ({ title, content } = {}) => {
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
          selectedWordCount: 0,
          selectedCharacterCount: 0,
          modeSwitchPending: false,
          modeSwitchPendingPageId: null,
        }))
        return newPage.id
      },

      deletePage: (id) =>
        set((state) => {
          const target = state.pages.find((p) => p.id === id)
          if (!target) return {}
          // Strictly greater than pageTimestamp so clock skew or same-ms deletes
          // never resurrect the page during cross-tab or cloud merge.
          const deletedAt = Math.max(Date.now(), pageTimestamp(target) + 1)
          const newPages = state.pages.filter((p) => p.id !== id)
          const wasActive = id === state.activePageId
          let newActiveId = state.activePageId
          if (wasActive) {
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
            deletedPages: { ...state.deletedPages, [id]: deletedAt },
            pageSnapshots: restSnaps,
            modeUndoStack: state.modeUndoStack.filter((e) => e.pageId !== id),
            modeRedoStack: state.modeRedoStack.filter((e) => e.pageId !== id),
            ...(state.modeSwitchPendingPageId === id
              ? { modeSwitchPending: false, modeSwitchPendingPageId: null }
              : {}),
            ...(wasActive
              ? {
                  selectedWordCount: 0,
                  selectedCharacterCount: 0,
                  previewMarkdown: false,
                  previewSnapshot: null,
                }
              : {}),
          }
        }),

      deleteAllPages: () => {
        const newPage = createPage()
        set((state) => {
          const now = Date.now()
          const tombstones = { ...state.deletedPages }
          for (const page of state.pages) {
            tombstones[page.id] = Math.max(now, pageTimestamp(page) + 1)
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
          const target = state.pages.find((p) => p.id === id)
          if (!target) return {}
          const contentChanged = updates.content !== undefined && updates.content !== target.content
          const now = Date.now()
          return {
            pages: state.pages.map((p) =>
              p.id === id ? { ...p, ...updates, updatedAt: now, modifiedAt: now } : p
            ),
            // Editing content invalidates any pending mode-switch undo for that page.
            ...(contentChanged
              ? {
                  ...(state.modeSwitchPendingPageId === id
                    ? { modeSwitchPending: false, modeSwitchPendingPageId: null }
                    : {}),
                  modeUndoStack: state.modeUndoStack.filter((e) => e.pageId !== id),
                  modeRedoStack: state.modeRedoStack.filter((e) => e.pageId !== id),
                }
              : {}),
          }
        }),

      renamePage: (id, title) =>
        set((state) => {
          if (!state.pages.some((p) => p.id === id)) return {}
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
          const target = state.pages.find((p) => p.id === id)
          if (!target || target.pinnedAt != null) return {}
          const now = Date.now()
          return {
            pages: state.pages.map((p) =>
              p.id === id ? { ...p, pinnedAt: now, modifiedAt: now } : p
            ),
          }
        }),

      unpinPage: (id) =>
        set((state) => {
          const target = state.pages.find((p) => p.id === id)
          if (!target || target.pinnedAt == null) return {}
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
          if (!state.pages.some((p) => p.id === pageId)) return {}
          const parsed = Number(goalValue)
          const normalized = Number.isFinite(parsed) ? Math.floor(parsed) : 0
          const hasGoal = normalized > 0
          const now = Date.now()
          return {
            pages: state.pages.map((p) =>
              p.id === pageId
                ? {
                    ...p,
                    goalType: hasGoal ? (goalType === 'character' ? 'character' : 'word') : null,
                    goalValue: hasGoal ? normalized : null,
                    modifiedAt: now,
                  }
                : p
            ),
          }
        }),

      clearPageGoal: (pageId) =>
        set((state) => {
          const target = state.pages.find((p) => p.id === pageId)
          if (!target || (target.goalType == null && target.goalValue == null)) return {}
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
        set((state) => {
          if (id !== null && !state.pages.some((p) => p.id === id)) return {}
          return {
            activePageId: id,
            selectedWordCount: 0,
            selectedCharacterCount: 0,
            previewMarkdown: false,
            previewSnapshot: null,
            modeSwitchPending: false,
            modeSwitchPendingPageId: null,
          }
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
        const now = Date.now()
        let nextPageSnapshots = state.pageSnapshots
        if (page.content !== snap.content && list[0]?.content !== page.content) {
          const backup = createSnapshot(page.content, {
            source: 'auto',
            label: 'Before restore',
          })
          nextPageSnapshots = {
            ...state.pageSnapshots,
            [pageId]: trimSnapshots([backup, ...list], MAX_SNAPSHOTS_PER_PAGE),
          }
        }
        const nextTitle = page.isCustomTitle ? page.title : titleFromMarkdown(snap.content) || ''
        set({
          pageSnapshots: nextPageSnapshots,
          pages: state.pages.map((p) =>
            p.id === pageId
              ? { ...p, content: snap.content, title: nextTitle, updatedAt: now, modifiedAt: now }
              : p
          ),
          modeUndoStack: state.modeUndoStack.filter((e) => e.pageId !== pageId),
          modeRedoStack: state.modeRedoStack.filter((e) => e.pageId !== pageId),
          ...(state.modeSwitchPendingPageId === pageId
            ? { modeSwitchPending: false, modeSwitchPendingPageId: null }
            : {}),
          externalContentVersion: state.externalContentVersion + 1,
          previewSnapshot: null,
          previewMarkdown: false,
          selectedWordCount: 0,
          selectedCharacterCount: 0,
        })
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
        const hasMoreUndoForPage = nextUndo.some((e) => e.pageId === pageId)
        const now = Date.now()
        set({
          editorMode: entry.editorMode,
          modeUndoStack: nextUndo,
          modeRedoStack: [redoEntry, ...state.modeRedoStack].slice(0, MAX_MODE_UNDO),
          modeSwitchPending: hasMoreUndoForPage,
          modeSwitchPendingPageId: hasMoreUndoForPage ? pageId : null,
          selectedWordCount: 0,
          selectedCharacterCount: 0,
          previewMarkdown: false,
          previewSnapshot: null,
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
          modeSwitchPending: true,
          modeSwitchPendingPageId: pageId,
          selectedWordCount: 0,
          selectedCharacterCount: 0,
          previewMarkdown: false,
          previewSnapshot: null,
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
          const cleanRemotePages = Array.isArray(remotePages)
            ? remotePages.map(normalizePage).filter(Boolean)
            : []
          const merged = mergeLibraries({
            localPages: state.pages,
            localDeleted: state.deletedPages,
            remotePages: cleanRemotePages,
            remoteDeleted,
          })
          const nextPages = [...merged.pages]
          const previousActive = state.pages.find((p) => p.id === state.activePageId)
          let activePageId = state.activePageId
          let externalContentVersion = state.externalContentVersion
          let previewMarkdown = state.previewMarkdown
          let previewSnapshot = state.previewSnapshot
          let activeChanged = false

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
            activeChanged = true
          } else if (
            previousActive &&
            (previousActive.content !== nextActive.content ||
              previousActive.title !== nextActive.title ||
              previousActive.isCustomTitle !== nextActive.isCustomTitle)
          ) {
            externalContentVersion += 1
          }

          const existingIds = new Set(nextPages.map((p) => p.id))
          for (const oldPage of state.pages) {
            if (!existingIds.has(oldPage.id)) clearPageHistory(oldPage.id)
          }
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
            modeUndoStack: state.modeUndoStack.filter((e) => existingIds.has(e.pageId)),
            modeRedoStack: state.modeRedoStack.filter((e) => existingIds.has(e.pageId)),
            ...(state.modeSwitchPendingPageId && !existingIds.has(state.modeSwitchPendingPageId)
              ? { modeSwitchPending: false, modeSwitchPendingPageId: null }
              : {}),
            ...(activeChanged ? { selectedWordCount: 0, selectedCharacterCount: 0 } : {}),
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
      onRehydrateStorage: () => (state) => {
        if (state?.theme) writeStoredTheme(state.theme)
        if (state?.language) writeStoredLanguage(state.language)
      },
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
        const survivingIds = new Set(pages.map((p) => p.id))
        for (const oldPage of current.pages || []) {
          if (!survivingIds.has(oldPage.id)) clearPageHistory(oldPage.id)
        }
        // Cross-tab hydration keeps this tab on its own page when it still exists.
        const keepActive =
          current.activePageId && survivingIds.has(current.activePageId)
            ? current.activePageId
            : null
        const remoteActive =
          normalized.activePageId && survivingIds.has(normalized.activePageId)
            ? normalized.activePageId
            : null
        const nextActiveId = keepActive ?? remoteActive ?? pages[0]?.id ?? null
        const activeChanged = nextActiveId !== current.activePageId
        const pageSnapshots = mergePageSnapshots(
          current.pageSnapshots,
          normalized.pageSnapshots,
          survivingIds
        )
        return {
          ...current,
          ...normalized,
          pages,
          deletedPages,
          activePageId: nextActiveId,
          pageSnapshots,
          counterMode: normalized.counterMode || current.counterMode,
          modeUndoStack: (current.modeUndoStack || []).filter((e) => survivingIds.has(e.pageId)),
          modeRedoStack: (current.modeRedoStack || []).filter((e) => survivingIds.has(e.pageId)),
          ...(activeChanged
            ? {
                previewMarkdown: false,
                previewSnapshot: null,
                selectedWordCount: 0,
                selectedCharacterCount: 0,
                modeSwitchPending: false,
                modeSwitchPendingPageId: null,
              }
            : {}),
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

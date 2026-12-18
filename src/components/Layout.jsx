import { MoreHorizontal, PanelLeft, Share } from 'lucide-react'
import Sidebar from './Sidebar'
import MoreMenu from './MoreMenu'
import ShortcutsPanel from './ShortcutsPanel'
import HistoryPanel from './HistoryPanel'
import SearchDialog from './SearchDialog'
import Counter from './Counter'
import PageMenu from './PageMenu'
import AccountModal from './AccountModal'
import ProfileModal from './ProfileModal'
import ShareLinkControls from './ShareLinkControls'
import { ConfirmDialog, PromptDialog } from './ConfirmDialog'
import { useStore, isEmptyDraftPage } from '../store/useStore'
import { useT } from '../lib/i18n'
import { useState, useEffect, useRef, useCallback, useSyncExternalStore } from 'react'
import clsx from 'clsx'
import { getTextStats } from '../lib/wordStats'
import { titleFromMarkdown } from '../lib/markdown'
import { resolveTheme } from '../lib/editorPreferences'
import { tip } from './editor/toolbarTips'
import { shortcutLabel } from '../lib/platform'
import { registerEscape } from '../lib/escapeStack'
import {
  exportMarkdown,
  exportHtml,
  exportPlainText,
  exportAllPagesZip,
  titleFromFilename,
  sanitizeFilename,
} from '../lib/fileTransfer'

function subscribeSystemTheme(callback) {
  const mq = window.matchMedia('(prefers-color-scheme: dark)')
  mq.addEventListener('change', callback)
  return () => mq.removeEventListener('change', callback)
}

function getSystemPrefersDark() {
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

function isEditableTarget(target) {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
}

const headerButton =
  'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-500 transition-[color,background-color,opacity,transform] duration-300 hover:bg-zinc-200/60 hover:text-zinc-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/30 dark:text-zinc-300 dark:hover:bg-zinc-800/60 dark:hover:text-zinc-50'

const headerTextButton =
  'flex h-8 min-w-0 shrink-0 items-center gap-2 overflow-hidden whitespace-nowrap rounded-lg text-sm font-medium text-zinc-600 hover:bg-zinc-200/60 hover:text-zinc-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/30 dark:text-zinc-200 dark:hover:bg-zinc-800/60 dark:hover:text-zinc-50'

const popoverMenu =
  'absolute right-0 top-full z-50 mt-2 max-h-[calc(100dvh-4rem)] w-56 overflow-y-auto overscroll-contain rounded-xl border border-zinc-200 bg-white p-1 shadow-xl dark:border-zinc-800 dark:bg-zinc-900'

const popoverRow =
  'flex w-full items-center rounded-md px-3 py-2 text-left text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-zinc-800/60'

export default function Layout({ children }) {
  const t = useT()
  const isSidebarOpen = useStore((s) => s.isSidebarOpen)
  const toggleSidebar = useStore((s) => s.toggleSidebar)
  const activePageId = useStore((s) => s.activePageId)
  const pages = useStore((s) => s.pages)
  const pageWidth = useStore((s) => s.pageWidth)
  const theme = useStore((s) => s.theme)
  const setTheme = useStore((s) => s.setTheme)
  const typeface = useStore((s) => s.typeface)
  const textSize = useStore((s) => s.textSize)
  const spellcheck = useStore((s) => s.spellcheck)
  const showFixedToolbar = useStore((s) => s.showFixedToolbar)
  const editorMode = useStore((s) => s.editorMode)
  const pageSnapshots = useStore((s) => s.pageSnapshots)
  const hasSeenWelcome = useStore((s) => s.hasSeenWelcome)
  const addPage = useStore((s) => s.addPage)
  const deletePage = useStore((s) => s.deletePage)
  const deleteAllPages = useStore((s) => s.deleteAllPages)
  const renamePage = useStore((s) => s.renamePage)
  const pinPage = useStore((s) => s.pinPage)
  const unpinPage = useStore((s) => s.unpinPage)
  const setActivePage = useStore((s) => s.setActivePage)
  const importPage = useStore((s) => s.importPage)
  const previewMarkdown = useStore((s) => s.previewMarkdown)
  const previewSnapshot = useStore((s) => s.previewSnapshot)
  const setPreviewSnapshot = useStore((s) => s.setPreviewSnapshot)
  const exitPreview = useStore((s) => s.exitPreview)

  const [showMoreMenu, setShowMoreMenu] = useState(false)
  const [showShareMenu, setShowShareMenu] = useState(false)
  const [showShortcuts, setShowShortcuts] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [showSearch, setShowSearch] = useState(false)
  const [showPageMenu, setShowPageMenu] = useState(false)
  const [showAccountModal, setShowAccountModal] = useState(false)
  const [showProfileModal, setShowProfileModal] = useState(false)
  const [isFocusMode, setIsFocusMode] = useState(false)
  const [toast, setToast] = useState(null)
  const [chromeHidden, setChromeHidden] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(null)
  const [renameTarget, setRenameTarget] = useState(null)
  const toastTimerRef = useRef(null)
  const prefersDark = useSyncExternalStore(
    subscribeSystemTheme,
    getSystemPrefersDark,
    () => false
  )
  const isDark = resolveTheme(theme, prefersDark)
  const isPreviewing = previewMarkdown || Boolean(previewSnapshot)

  const showToast = useCallback((message) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    setToast(message)
    toastTimerRef.current = setTimeout(() => setToast(null), 2800)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    }
  }, [])

  // Theme: system / light / dark
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark)
  }, [isDark])

  const toggleTheme = useCallback(() => {
    const next = isDark ? 'light' : 'dark'
    setTheme(next)
    showToast(t('layout.themeLabel', { theme: t(`option.${next}`) }))
  }, [isDark, setTheme, showToast, t])

  const toggleFullScreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {})
    } else {
      document.exitFullscreen?.()
    }
  }, [])

  const toggleFocusMode = useCallback(() => {
    setShowMoreMenu(false)
    setShowShareMenu(false)
    setShowPageMenu(false)
    setShowShortcuts(false)
    setShowHistory(false)
    if (isFocusMode) {
      setIsFocusMode(false)
      showToast(t('layout.focusOff'))
    } else {
      setIsFocusMode(true)
      showToast(t('layout.focusOn'))
    }
  }, [isFocusMode, showToast, t])

  const handleSaveVersion = useCallback(() => {
    const id = useStore.getState().activePageId
    if (!id) return
    useStore.getState().savePageSnapshot(id, {
      source: 'manual',
      label: t('layout.savedVersion'),
    })
    showToast(t('layout.versionSaved'))
  }, [showToast, t])

  const openHistory = useCallback(
    (pageId) => {
      if (pageId && pageId !== useStore.getState().activePageId) {
        setActivePage(pageId)
      }
      setPreviewSnapshot(null)
      setShowMoreMenu(false)
      setShowShareMenu(false)
      setShowShortcuts(false)
      setShowSearch(false)
      setShowHistory(true)
    },
    [setActivePage, setPreviewSnapshot]
  )

  const togglePreviewMarkdown = useCallback(() => {
    const state = useStore.getState()
    if (state.previewMarkdown || state.previewSnapshot) {
      state.exitPreview()
      return
    }
    setShowMoreMenu(false)
    setShowShareMenu(false)
    setShowPageMenu(false)
    state.setPreviewSnapshot(null)
    state.setPreviewMarkdown(!state.previewMarkdown)
  }, [])

  const toggleShortcuts = useCallback(() => {
    setShowMoreMenu(false)
    setShowShareMenu(false)
    setShowHistory(false)
    if (isFocusMode) {
      setIsFocusMode(false)
      setShowShortcuts(true)
      return
    }
    setShowShortcuts((v) => !v)
  }, [isFocusMode])

  const openShareMenu = useCallback(() => {
    const state = useStore.getState()
    if (state.previewMarkdown || state.previewSnapshot) state.exitPreview()
    if (isFocusMode) setIsFocusMode(false)
    setShowMoreMenu(false)
    setShowPageMenu(false)
    setShowShareMenu(true)
  }, [isFocusMode])

  const toggleShareMenu = useCallback(() => {
    const state = useStore.getState()
    if (isFocusMode || state.previewMarkdown || state.previewSnapshot) {
      if (state.previewMarkdown || state.previewSnapshot) state.exitPreview()
      if (isFocusMode) setIsFocusMode(false)
      setShowMoreMenu(false)
      setShowPageMenu(false)
      setShowShareMenu(true)
      return
    }
    setShowMoreMenu(false)
    setShowPageMenu(false)
    setShowShareMenu((v) => !v)
  }, [isFocusMode])

  const requestDelete = useCallback((pageId) => {
    const page = useStore.getState().pages.find((p) => p.id === pageId)
    if (!page) return
    setShowPageMenu(false)
    setConfirmDelete({
      type: 'page',
      pageId,
      title: page.title?.trim() || t('common.untitled'),
    })
  }, [t])

  const activePage = pages.find((p) => p.id === activePageId)
  const activeSnapshots = pageSnapshots[activePageId] || []
  const pageTitle = activePage?.title?.trim() || t('common.untitled')
  const pageContent = activePage?.content || ''
  const wordCount = getTextStats(pageContent).wordCount
  const tabTitle = activePage
    ? activePage.title?.trim() || titleFromMarkdown(activePage.content).trim()
    : ''

  // Browser tab and favicon follow the open note: blank document icon for an
  // untitled page, filled document icon once the note has a title.
  useEffect(() => {
    const hasTitle = Boolean(tabTitle)
    document.title = hasTitle ? tabTitle : 'Padly'
    const icon = document.getElementById('app-favicon')
    if (icon) {
      icon.setAttribute('href', hasTitle ? '/favicon-filled.svg' : '/favicon.svg')
    }
  }, [tabTitle])

  const handleCopy = async () => {
    if (!activePage) return
    try {
      await navigator.clipboard.writeText(pageContent)
      showToast(t('layout.copied'))
      setShowShareMenu(false)
    } catch (err) {
      console.error('Failed to copy!', err)
      showToast(t('layout.copyFailed'))
    }
  }

  const captureExportJpeg = async (page) => {
    if (!page) return null
    const { capturePageJpeg } = await import('../lib/captureImage')
    return capturePageJpeg(page, pageWidth)
  }

  const handleExportJPG = async (page) => {
    const captured = await captureExportJpeg(page)
    if (!captured) return
    const link = document.createElement('a')
    link.href = captured.dataUrl
    link.download = `${sanitizeFilename(page?.title)}.jpg`
    link.click()
  }

  const handleExportPDF = async (page) => {
    const captured = await captureExportJpeg(page)
    if (!captured) return
    const img = await new Promise((resolve, reject) => {
      const image = new Image()
      image.onload = () => resolve(image)
      image.onerror = reject
      image.src = captured.dataUrl
    })

    // Use mm + true image aspect so jsPDF does not clip (unit:"px" often crops on the right).
    const PX_TO_MM = 25.4 / 96
    let widthMm = (img.naturalWidth / captured.pixelRatio) * PX_TO_MM
    let heightMm = (img.naturalHeight / captured.pixelRatio) * PX_TO_MM
    const MAX_MM = 5000
    const scale = Math.min(1, MAX_MM / Math.max(widthMm, heightMm))
    widthMm *= scale
    heightMm *= scale
    const { jsPDF } = await import('jspdf')
    const pdf = new jsPDF({
      orientation: widthMm > heightMm ? 'landscape' : 'portrait',
      unit: 'mm',
      format: [widthMm, heightMm],
      compress: true,
    })
    pdf.addImage(captured.dataUrl, 'JPEG', 0, 0, widthMm, heightMm, undefined, 'FAST')
    pdf.save(`${sanitizeFilename(page?.title)}.pdf`)
  }

  const formatLabel = (formatId) =>
    ({ md: 'Markdown', html: 'HTML', txt: 'text', jpg: 'JPG', pdf: 'PDF' })[formatId] ||
    formatId.toUpperCase()

  const handleExportFormat = async (formatId, pageArg) => {
    const page =
      pageArg || useStore.getState().pages.find((p) => p.id === useStore.getState().activePageId)
    if (!page) return
    try {
      if (formatId === 'md') exportMarkdown(page)
      else if (formatId === 'html') exportHtml(page, pageWidth)
      else if (formatId === 'txt') exportPlainText(page)
      else if (formatId === 'jpg') await handleExportJPG(page)
      else if (formatId === 'pdf') await handleExportPDF(page)
      setShowShareMenu(false)
      showToast(t('layout.exportedAs', { format: formatLabel(formatId) }))
    } catch (err) {
      console.error(err)
      showToast(t('layout.exportFailed'))
    }
  }

  const handleExportAll = async () => {
    try {
      const count = await exportAllPagesZip(useStore.getState().pages)
      showToast(
        t('layout.exportedPages', {
          count,
          label: count === 1 ? t('account.page') : t('account.pagesPlural'),
        })
      )
    } catch (err) {
      console.error(err)
      showToast(t('layout.exportFailed'))
    }
  }

  const importTextFile = useCallback(
    async (file) => {
      const lower = file.name.toLowerCase()
      if (
        !lower.endsWith('.md') &&
        !lower.endsWith('.txt') &&
        !lower.endsWith('.markdown') &&
        !lower.endsWith('.text')
      ) {
        showToast(t('layout.importUnsupported'))
        return
      }
      try {
        const text = await file.text()
        const title = titleFromFilename(file.name)
        importPage({ title, content: text })
        showToast(t('layout.imported', { title }))
      } catch (err) {
        console.error(err)
        showToast(t('layout.importFailed'))
      }
    },
    [importPage, showToast, t]
  )

  // Drag a single .md/.txt file anywhere to import it as a page. Any file drop
  // outside the editor is captured so the browser never navigates to the file.
  useEffect(() => {
    const onDragOver = (e) => {
      if (Array.from(e.dataTransfer?.types || []).includes('Files')) e.preventDefault()
    }
    const onDrop = (e) => {
      const files = Array.from(e.dataTransfer?.files || [])
      if (files.length === 0) return
      // The editor already handled this drop (for example an image).
      if (e.defaultPrevented) return
      e.preventDefault()
      if (files.length !== 1) {
        showToast(t('layout.dropOneFile'))
        return
      }
      const file = files[0]
      if (file.type.startsWith('image/')) return
      const lower = file.name.toLowerCase()
      if (
        lower.endsWith('.md') ||
        lower.endsWith('.txt') ||
        lower.endsWith('.markdown') ||
        lower.endsWith('.text')
      ) {
        void importTextFile(file)
      } else {
        showToast(t('layout.importUnsupported'))
      }
    }
    document.addEventListener('dragover', onDragOver)
    document.addEventListener('drop', onDrop)
    return () => {
      document.removeEventListener('dragover', onDragOver)
      document.removeEventListener('drop', onDrop)
    }
  }, [importTextFile, showToast, t])

  const handleShortcutAction = useCallback(
    (id) => {
      const state = useStore.getState()
      switch (id) {
        case 'new-page':
          addPage()
          break
        case 'preview':
          togglePreviewMarkdown()
          break
        case 'share':
          openShareMenu()
          break
        case 'sidebar-toggle':
          toggleSidebar()
          break
        case 'history':
          openHistory(state.activePageId)
          break
        case 'focus-mode':
          toggleFocusMode()
          break
        case 'full-screen':
          toggleFullScreen()
          break
        case 'toggle-theme':
          toggleTheme()
          break
        case 'markdown-mode':
          state.toggleEditorMode()
          break
        case 'counter':
          state.toggleCounter()
          break
        case 'formatting-toolbar':
          state.toggleFixedToolbar()
          break
        case 'spellcheck':
          state.toggleSpellcheck()
          break
        case 'search':
          setShowSearch(true)
          break
        case 'settings': {
          const live = useStore.getState()
          if (live.previewMarkdown || live.previewSnapshot) live.exitPreview()
          if (isFocusMode) setIsFocusMode(false)
          setShowShareMenu(false)
          setShowPageMenu(false)
          setShowMoreMenu(true)
          break
        }
        case 'shortcuts':
          setShowShortcuts((v) => !v)
          break
        case 'delete-pages':
          if (state.activePageId) requestDelete(state.activePageId)
          break
        default:
          break
      }
    },
    [
      addPage,
      isFocusMode,
      openHistory,
      openShareMenu,
      requestDelete,
      toggleFocusMode,
      toggleFullScreen,
      togglePreviewMarkdown,
      toggleSidebar,
      toggleTheme,
    ]
  )

  const anyOverlayOpen =
    showMoreMenu ||
    showShareMenu ||
    showShortcuts ||
    showHistory ||
    showSearch ||
    showPageMenu ||
    showAccountModal ||
    showProfileModal ||
    Boolean(confirmDelete) ||
    Boolean(renameTarget)

  // Global keyboard shortcuts + Escape layers
  useEffect(() => {
    const onKeyDown = (e) => {
      const state = useStore.getState()
      const key = e.key.toLowerCase()
      const shift = e.shiftKey
      const mod = e.metaKey || e.ctrlKey
      const code = e.code

      if (!mod || e.altKey) return
      // A blocking dialog owns the keyboard: do not create/delete/toggle things behind it.
      if (confirmDelete || renameTarget || showAccountModal || showProfileModal) return

      const target = e.target instanceof HTMLElement ? e.target : null
      const inEditor = Boolean(
        target && (target.closest('.ProseMirror') || target.classList?.contains('editor-source'))
      )
      // Inputs outside the editor (dialogs, search, rename) keep native shortcuts.
      if (isEditableTarget(target) && !inEditor) return

      if (shift && code === 'Comma') {
        e.preventDefault()
        if (state.previewMarkdown || state.previewSnapshot) state.exitPreview()
        if (isFocusMode) setIsFocusMode(false)
        setShowShareMenu(false)
        setShowPageMenu(false)
        setShowMoreMenu((v) => !v)
        return
      }
      if (shift) {
        if (key === 'm') {
          e.preventDefault()
          state.toggleEditorMode()
          return
        }
        if (key === 'k') {
          e.preventDefault()
          toggleShortcuts()
          return
        }
        if (key === 'o') {
          e.preventDefault()
          state.addPage()
          return
        }
        if (key === 'e') {
          e.preventDefault()
          toggleTheme()
          return
        }
        if (key === 'l') {
          e.preventDefault()
          state.toggleFixedToolbar()
          showToast(
            state.showFixedToolbar ? t('layout.formattingOff') : t('layout.formattingOn')
          )
          return
        }
        if (key === 'y') {
          e.preventDefault()
          state.toggleCounter()
          return
        }
        if (key === 'f') {
          e.preventDefault()
          toggleFullScreen()
          return
        }
        if (key === 'h') {
          e.preventDefault()
          if (showHistory) setShowHistory(false)
          else openHistory(state.activePageId)
          return
        }
        if (key === 's') {
          e.preventDefault()
          toggleShareMenu()
          return
        }
        return
      }

      if (key === 'k') {
        e.preventDefault()
        setShowMoreMenu(false)
        setShowPageMenu(false)
        setShowShareMenu(false)
        setShowSearch(true)
        return
      }
      if (key === 's') {
        e.preventDefault()
        if (isFocusMode) setIsFocusMode(false)
        state.toggleSidebar()
        return
      }
      if (key === 'o') {
        e.preventDefault()
        state.addPage()
        return
      }
      if (key === 'p') {
        e.preventDefault()
        togglePreviewMarkdown()
        return
      }
      if (key === '.') {
        e.preventDefault()
        toggleFocusMode()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    confirmDelete,
    renameTarget,
    showAccountModal,
    showProfileModal,
    isFocusMode,
    openHistory,
    showHistory,
    showToast,
    toggleFocusMode,
    toggleFullScreen,
    togglePreviewMarkdown,
    toggleShortcuts,
    toggleShareMenu,
    toggleTheme,
    t,
  ])

  // Layout-owned layers join the shared Escape stack in the order they open.
  const layoutEscapeActive =
    showMoreMenu ||
    showShareMenu ||
    showPageMenu ||
    isPreviewing ||
    showHistory ||
    showShortcuts ||
    isFocusMode

  useEffect(() => {
    if (!layoutEscapeActive) return undefined
    return registerEscape(() => {
      if (showMoreMenu) {
        setShowMoreMenu(false)
        return
      }
      if (showShareMenu) {
        setShowShareMenu(false)
        return
      }
      if (showPageMenu) {
        setShowPageMenu(false)
        return
      }
      const state = useStore.getState()
      if (state.previewMarkdown || state.previewSnapshot) {
        state.exitPreview()
        return
      }
      if (showHistory) {
        setShowHistory(false)
        return
      }
      if (showShortcuts) {
        setShowShortcuts(false)
        return
      }
      if (isFocusMode) {
        setIsFocusMode(false)
        showToast(t('layout.focusOff'))
      }
    })
  }, [
    layoutEscapeActive,
    showMoreMenu,
    showShareMenu,
    showPageMenu,
    showHistory,
    showShortcuts,
    isFocusMode,
    showToast,
    t,
  ])

  // Recede the header chrome while typing on wide screens; it stays visible
  // and clickable as a faint ghost, and returns to full strength on hover,
  // focus or when the pointer approaches the top edge.
  useEffect(() => {
    if (typeof window === 'undefined') return
    const onKeyDown = (e) => {
      if (window.innerWidth < 1280) return
      const state = useStore.getState()
      if (
        state.previewMarkdown ||
        state.previewSnapshot ||
        isFocusMode ||
        showSearch ||
        showMoreMenu ||
        showShareMenu ||
        showShortcuts ||
        showHistory ||
        showPageMenu ||
        showAccountModal ||
        showProfileModal ||
        confirmDelete ||
        renameTarget
      ) {
        return
      }
      const target = e.target instanceof HTMLElement ? e.target : null
      const inEditor = Boolean(
        target && (target.closest('.ProseMirror') || target.classList?.contains('editor-source'))
      )
      if (!inEditor) return
      const typingKey =
        e.key.length === 1 || e.key === 'Backspace' || e.key === 'Enter' || e.key === 'Delete'
      if (typingKey && !e.metaKey && !e.ctrlKey && !e.altKey) setChromeHidden(true)
    }
    const onPointerMove = (e) => {
      if (e.clientY < 64) setChromeHidden(false)
    }
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('pointermove', onPointerMove)
    }
  }, [
    confirmDelete,
    isFocusMode,
    renameTarget,
    showAccountModal,
    showHistory,
    showMoreMenu,
    showPageMenu,
    showProfileModal,
    showSearch,
    showShareMenu,
    showShortcuts,
  ])

  useEffect(() => {
    if (anyOverlayOpen) setChromeHidden(false)
  }, [anyOverlayOpen])

  useEffect(() => {
    setChromeHidden(false)
    setShowPageMenu(false)
  }, [activePageId, editorMode, previewMarkdown, previewSnapshot, isSidebarOpen])

  const getWidthClass = () => {
    switch (pageWidth) {
      case 'wide':
        return 'max-w-5xl'
      case 'full':
        return 'max-w-none'
      default:
        return 'max-w-[820px]'
    }
  }

  const panelPadding = clsx(
    showHistory && !isFocusMode && 'xl:pr-[340px]',
    showShortcuts && !isFocusMode && 'xl:pr-[330px]',
    !hasSeenWelcome && !isFocusMode && 'xl:pr-[482px]'
  )

  const collapseShare = chromeHidden && !isPreviewing

  return (
    <div className="flex min-h-screen bg-[#fbfaf8] font-sans text-zinc-900 antialiased dark:bg-zinc-900 dark:text-zinc-100">
      {!isFocusMode && !isPreviewing && (
        <button
          type="button"
          data-testid="sidebar-toggle"
          aria-label={isSidebarOpen ? t('sidebar.closeSidebar') : t('sidebar.openSidebar')}
          title={`${isSidebarOpen ? t('sidebar.closeSidebar') : t('sidebar.openSidebar')} (${shortcutLabel({
            mac: ['⌘', 'S'],
            pc: ['Ctrl', 'S'],
          })})`}
          onClick={toggleSidebar}
          onFocus={() => setChromeHidden(false)}
          className={clsx(
            'fixed left-2.5 top-1.5 z-[55] md:top-[6px]',
            headerButton,
            chromeHidden
              ? 'opacity-30 hover:opacity-100 focus-visible:opacity-100'
              : 'opacity-100'
          )}
        >
          <PanelLeft size={18} strokeWidth={1.75} />
        </button>
      )}

      {!isFocusMode && isSidebarOpen && (
        <Sidebar
          onExportPage={handleExportFormat}
          onOpenHistory={openHistory}
          onRequestDelete={requestDelete}
          onOpenSearch={() => setShowSearch(true)}
          onOpenAccount={() => setShowAccountModal(true)}
          onExportAll={handleExportAll}
        />
      )}

      <div
        className={clsx(
          'flex min-h-screen min-w-0 flex-1 flex-col transition-[padding] duration-300 ease-in-out',
          !isFocusMode && isSidebarOpen && 'md:pl-[260px]',
          panelPadding
        )}
      >
        {(!isFocusMode || isPreviewing) && (
          <header
            data-testid="editor-header"
            onFocusCapture={() => setChromeHidden(false)}
            className={clsx(
              'sticky top-0 z-[52] flex h-12 shrink-0 select-none items-center gap-1 bg-[#fbfaf8]/85 px-2.5 backdrop-blur-sm transition-opacity duration-300 dark:bg-zinc-900/85',
              chromeHidden &&
                !isPreviewing &&
                'opacity-30 hover:opacity-100 focus-within:opacity-100'
            )}
          >
            {isPreviewing ? (
              <button
                type="button"
                onClick={exitPreview}
                className="flex h-7 items-center gap-2 rounded-md px-2 text-[13px] font-medium text-zinc-900 hover:bg-zinc-200/60 dark:text-zinc-50 dark:hover:bg-zinc-800"
              >
                {t('layout.exitPreview')}
                <span className="hidden text-xs font-normal text-zinc-400 sm:inline">
                  {shortcutLabel({ mac: ['⌘', 'P'], pc: ['Ctrl', 'P'] })}
                </span>
              </button>
            ) : (
              <>
                {activePage && isSidebarOpen && !isEmptyDraftPage(activePage) && (
                  <div className="relative hidden min-w-0 md:block">
                    <button
                      type="button"
                      aria-label={t('layout.pageActions')}
                      aria-haspopup="menu"
                      aria-expanded={showPageMenu}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setShowShareMenu(false)
                        setShowPageMenu((v) => !v)
                      }}
                      className="flex h-7 max-w-[min(220px,40vw)] items-center truncate rounded-md px-1.5 text-[13px] text-zinc-700 transition-colors hover:bg-zinc-200/60 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    >
                      <span className="truncate">{pageTitle}</span>
                    </button>
                    {showPageMenu && (
                      <>
                        <button
                          type="button"
                          aria-label={t('layout.closePageMenu')}
                          className="fixed inset-0 z-40 cursor-default"
                          onClick={() => setShowPageMenu(false)}
                        />
                        <div className="absolute left-0 top-full z-50 mt-1">
                          <PageMenu
                            page={activePage}
                            isPinned={Boolean(activePage.pinnedAt)}
                            onClose={() => setShowPageMenu(false)}
                            onTogglePin={() =>
                              activePage.pinnedAt
                                ? unpinPage(activePage.id)
                                : pinPage(activePage.id)
                            }
                            onRename={() =>
                              setRenameTarget({ pageId: activePage.id, title: pageTitle })
                            }
                            onHistory={() => openHistory(activePage.id)}
                            onExport={(format, page) => handleExportFormat(format, page)}
                            onDelete={() => requestDelete(activePage.id)}
                          />
                        </div>
                      </>
                    )}
                  </div>
                )}
              </>
            )}

            <div className="flex-1" />

            {!isPreviewing && (
              <div className="relative flex items-center gap-0.5">
                <button
                  type="button"
                  aria-label={t('layout.share')}
                  aria-haspopup="menu"
                  aria-expanded={showShareMenu}
                  title={`${tip('Share', '⌘⇧S', 'Ctrl+Shift+S')}`}
                  onClick={toggleShareMenu}
                  className={headerTextButton}
                  style={{
                    maxWidth: collapseShare ? 0 : 100,
                    paddingLeft: collapseShare ? 0 : 8,
                    paddingRight: collapseShare ? 0 : 8,
                    opacity: collapseShare ? 0 : 1,
                    transform: collapseShare
                      ? 'translateX(20px) scale(0.55)'
                      : 'translateX(0) scale(1)',
                    transformOrigin: 'right center',
                    pointerEvents: collapseShare ? 'none' : 'auto',
                    transition:
                      'max-width 420ms cubic-bezier(0.22,1,0.36,1), padding-left 420ms cubic-bezier(0.22,1,0.36,1), padding-right 420ms cubic-bezier(0.22,1,0.36,1), opacity 220ms ease, transform 420ms cubic-bezier(0.22,1,0.36,1)',
                  }}
                >
                  <Share size={16} strokeWidth={1.9} />
                  <span>{t('layout.share')}</span>
                </button>
                <button
                  type="button"
                  aria-label={t('layout.settings')}
                  aria-haspopup="menu"
                  aria-expanded={showMoreMenu}
                  title={tip('Settings', '⌘⇧,', 'Ctrl+Shift+,')}
                  onClick={() => {
                    setShowShareMenu(false)
                    setShowPageMenu(false)
                    setShowMoreMenu((v) => !v)
                  }}
                  className={clsx(
                    headerButton,
                    'relative z-10',
                    showMoreMenu &&
                      'bg-zinc-200/70 text-zinc-900 dark:bg-zinc-800/70 dark:text-zinc-50'
                  )}
                >
                  <MoreHorizontal size={19} />
                </button>

                {showShareMenu && (
                  <>
                    <button
                      type="button"
                      aria-label={t('layout.closeShareMenu')}
                      className="fixed inset-0 z-40 cursor-default"
                      onClick={() => setShowShareMenu(false)}
                    />
                    <div role="menu" aria-label={t('layout.share')} className={popoverMenu}>
                      <button type="button" role="menuitem" className={popoverRow} onClick={handleCopy}>
                        {t('layout.copyMarkdown')}
                      </button>
                      <div className="my-1 h-px bg-zinc-100 dark:bg-zinc-800" aria-hidden />
                      <button
                        type="button"
                        role="menuitem"
                        className={popoverRow}
                        onClick={() => activePage && handleExportFormat('md', activePage)}
                      >
                        {t('layout.downloadMarkdown')}
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className={popoverRow}
                        onClick={() => activePage && handleExportFormat('txt', activePage)}
                      >
                        {t('layout.downloadPlainText')}
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className={popoverRow}
                        onClick={() => activePage && handleExportFormat('html', activePage)}
                      >
                        {t('layout.downloadHtml')}
                      </button>
                      {activePage && (
                        <ShareLinkControls
                          page={activePage}
                          onToast={showToast}
                          onOpenAccount={() => {
                            setShowShareMenu(false)
                            setShowAccountModal(true)
                          }}
                        />
                      )}
                    </div>
                  </>
                )}

                {showMoreMenu && (
                  <>
                    <button
                      type="button"
                      aria-label={t('layout.closeSettings')}
                      className="fixed inset-0 z-40 cursor-default"
                      onClick={() => setShowMoreMenu(false)}
                    />
                    <MoreMenu
                      onClose={() => setShowMoreMenu(false)}
                      onOpenShortcuts={() => {
                        setShowShareMenu(false)
                        setShowHistory(false)
                        setShowShortcuts(true)
                      }}
                    />
                  </>
                )}
              </div>
            )}
          </header>
        )}

        <main
          id="main-content"
          data-typeface={typeface}
          data-text-size={textSize}
          data-spellcheck={spellcheck ? 'true' : 'false'}
          className={clsx(
            'mx-auto w-full px-6 pb-32 transition-[max-width,padding] duration-300 sm:px-8',
            isFocusMode ? 'pt-16' : 'pt-10',
            !isFocusMode && isSidebarOpen && 'editor-shifted',
            showFixedToolbar && !isPreviewing && 'pb-36',
            getWidthClass()
          )}
        >
          {children}
        </main>
      </div>

      {showShortcuts && !isFocusMode && (
        <ShortcutsPanel onClose={() => setShowShortcuts(false)} onAction={handleShortcutAction} />
      )}

      {showHistory && activePage && (
        <HistoryPanel
          page={activePage}
          snapshots={activeSnapshots}
          activePreviewId={previewSnapshot?.id ?? null}
          onClose={() => setShowHistory(false)}
          onSelectSnapshot={(snap) => setPreviewSnapshot(snap)}
          onSaveVersion={handleSaveVersion}
        />
      )}

      <SearchDialog open={showSearch} onClose={() => setShowSearch(false)} />

      {activePage && (
        <Counter
          key={activePage.id}
          page={activePage}
          sidebarOpen={isSidebarOpen && !isFocusMode}
          onToast={showToast}
        />
      )}

      {isFocusMode && (
        <button
          type="button"
          onClick={toggleFocusMode}
          aria-label={t('layout.focusExit')}
          className="fixed right-3 top-3 z-[55] flex h-8 items-center rounded-lg border border-zinc-200 bg-white/90 px-2.5 text-xs font-medium text-zinc-600 shadow-sm backdrop-blur-sm transition-colors hover:text-zinc-900 md:hidden dark:border-zinc-800 dark:bg-zinc-900/90 dark:text-zinc-300 dark:hover:text-zinc-50"
        >
          {t('layout.focusExit')}
        </button>
      )}

      {showAccountModal && (
        <AccountModal
          onClose={() => setShowAccountModal(false)}
          onEditProfile={() => {
            setShowAccountModal(false)
            setShowProfileModal(true)
          }}
          onExportPages={handleExportAll}
          onDeleteAll={() => {
            setShowAccountModal(false)
            setConfirmDelete({ type: 'all' })
          }}
        />
      )}

      {showProfileModal && <ProfileModal onClose={() => setShowProfileModal(false)} />}

      {confirmDelete && (
        <ConfirmDialog
          title={
            confirmDelete.type === 'all'
              ? t('layout.deleteAllTitle')
              : t('layout.deletePageTitle')
          }
          message={
            confirmDelete.type === 'all'
              ? t('layout.deleteAllMessage')
              : t('layout.deletePageMessage', { title: confirmDelete.title })
          }
          confirmLabel={t('layout.confirmDelete')}
          onCancel={() => setConfirmDelete(null)}
          onConfirm={() => {
            if (confirmDelete.type === 'all') {
              deleteAllPages()
              showToast(t('layout.allPagesDeleted'))
            } else {
              deletePage(confirmDelete.pageId)
              showToast(t('layout.pageDeleted'))
            }
            setConfirmDelete(null)
          }}
        />
      )}

      {renameTarget && (
        <PromptDialog
          title={t('layout.renameTitle')}
          label={t('layout.renameLabel')}
          initialValue={
            renameTarget.title === t('common.untitled') || renameTarget.title === 'Untitled'
              ? ''
              : renameTarget.title
          }
          placeholder={t('layout.renamePlaceholder')}
          confirmLabel={t('common.save')}
          onCancel={() => setRenameTarget(null)}
          onConfirm={(value) => {
            renamePage(renameTarget.pageId, value)
            setRenameTarget(null)
          }}
        />
      )}

      {toast && (
        <div
          role="status"
          className="fixed bottom-[calc(7rem+env(safe-area-inset-bottom))] left-1/2 z-[120] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-full border border-zinc-200 bg-white px-4 py-2 text-center text-sm break-words text-zinc-700 shadow-lg md:bottom-20 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
        >
          {toast}
        </div>
      )}

      <span className="sr-only" aria-live="polite">
        {wordCount > 0
          ? t(wordCount === 1 ? 'counter.wordsOne' : 'counter.wordsMany', { count: wordCount })
          : ''}
      </span>
    </div>
  )
}

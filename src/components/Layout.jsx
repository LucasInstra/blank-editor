import {
  ArrowUp,
  Check,
  Copy,
  Moon,
  PanelLeft,
  Search as SearchIcon,
  Settings,
  Sun,
} from 'lucide-react'
import Sidebar from './Sidebar'
import ExportDialog from './ExportDialog'
import MoreMenu from './MoreMenu'
import ShortcutsPanel from './ShortcutsPanel'
import HistoryPanel from './HistoryPanel'
import SearchDialog from './SearchDialog'
import WelcomeCard from './WelcomeCard'
import Counter from './Counter'
import PageMenu from './PageMenu'
import { ConfirmDialog, PromptDialog } from './ConfirmDialog'
import { useStore } from '../store/useStore'
import { useState, useEffect, useRef, useCallback, useSyncExternalStore } from 'react'
import clsx from 'clsx'
import { getTextStats } from '../lib/wordStats'
import { THEME_OPTIONS, optionLabel, resolveTheme } from '../lib/editorPreferences'
import { tip } from './editor/toolbarTips'
import { shortcutLabel } from '../lib/platform'
import {
  exportMarkdown,
  exportHtml,
  exportPlainText,
  exportAllPagesZip,
  titleFromFilename,
  sanitizeFilename,
} from '../lib/fileTransfer'

const WELCOME_KEY = 'blank-editor-welcome-seen'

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
  'flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-zinc-200/60 hover:text-zinc-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/30 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'

export default function Layout({ children }) {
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
  const toggleFixedToolbar = useStore((s) => s.toggleFixedToolbar)
  const editorMode = useStore((s) => s.editorMode)
  const toggleEditorMode = useStore((s) => s.toggleEditorMode)
  const pageSnapshots = useStore((s) => s.pageSnapshots)
  const addPage = useStore((s) => s.addPage)
  const deletePage = useStore((s) => s.deletePage)
  const renamePage = useStore((s) => s.renamePage)
  const pinPage = useStore((s) => s.pinPage)
  const unpinPage = useStore((s) => s.unpinPage)
  const setActivePage = useStore((s) => s.setActivePage)
  const importPage = useStore((s) => s.importPage)
  const previewMarkdown = useStore((s) => s.previewMarkdown)
  const previewSnapshot = useStore((s) => s.previewSnapshot)
  const setPreviewSnapshot = useStore((s) => s.setPreviewSnapshot)
  const exitPreview = useStore((s) => s.exitPreview)
  const toggleCounter = useStore((s) => s.toggleCounter)

  const [copied, setCopied] = useState(false)
  const [showMoreMenu, setShowMoreMenu] = useState(false)
  const [showShortcuts, setShowShortcuts] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [showSearch, setShowSearch] = useState(false)
  const [showPageMenu, setShowPageMenu] = useState(false)
  const [isFullScreen, setIsFullScreen] = useState(false)
  const [isFocusMode, setIsFocusMode] = useState(false)
  const [showExportDialog, setShowExportDialog] = useState(false)
  const [exportBusyId, setExportBusyId] = useState(null)
  const [toast, setToast] = useState(null)
  const [showGoTop, setShowGoTop] = useState(false)
  const [chromeHidden, setChromeHidden] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(null)
  const [renameTarget, setRenameTarget] = useState(null)
  const [showWelcome, setShowWelcome] = useState(() => {
    try {
      return window.localStorage.getItem(WELCOME_KEY) !== 'true'
    } catch {
      return false
    }
  })
  const importInputRef = useRef(null)
  const toastTimerRef = useRef(null)
  const copyTimerRef = useRef(null)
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
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
    }
  }, [])

  // Theme: system / light / dark
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark)
  }, [isDark])

  const toggleTheme = useCallback(() => {
    const next = isDark ? 'light' : 'dark'
    setTheme(next)
    showToast(`Theme: ${optionLabel(THEME_OPTIONS, next)}`)
  }, [isDark, setTheme, showToast])

  const dismissWelcome = useCallback(() => {
    try {
      window.localStorage.setItem(WELCOME_KEY, 'true')
    } catch {
      // ignore storage failures
    }
    setShowWelcome(false)
  }, [])

  useEffect(() => {
    const updateGoTop = () => {
      const doc = document.documentElement
      const longPage = doc.scrollHeight > window.innerHeight * 1.4
      const scrolled = window.scrollY > 360
      setShowGoTop(longPage && scrolled)
    }
    updateGoTop()
    window.addEventListener('scroll', updateGoTop, { passive: true })
    window.addEventListener('resize', updateGoTop)
    const ro = new ResizeObserver(updateGoTop)
    ro.observe(document.documentElement)
    return () => {
      window.removeEventListener('scroll', updateGoTop)
      window.removeEventListener('resize', updateGoTop)
      ro.disconnect()
    }
  }, [activePageId])

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullScreen(Boolean(document.fullscreenElement))
    }
    document.addEventListener('fullscreenchange', onFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange)
  }, [])

  const toggleFullScreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {})
    } else {
      document.exitFullscreen?.()
    }
  }, [])

  const toggleFocusMode = useCallback(() => {
    if (isFocusMode) {
      setIsFocusMode(false)
      showToast('Focus mode off')
    } else {
      setShowMoreMenu(false)
      setShowPageMenu(false)
      setIsFocusMode(true)
      showToast('Focus mode on · Esc to exit')
    }
  }, [isFocusMode, showToast])

  const handleSaveVersion = useCallback(() => {
    const id = useStore.getState().activePageId
    if (!id) return
    useStore.getState().savePageSnapshot(id, {
      source: 'manual',
      label: 'Saved version',
    })
    showToast('Version saved')
  }, [showToast])

  const openHistory = useCallback(
    (pageId) => {
      if (pageId && pageId !== useStore.getState().activePageId) {
        setActivePage(pageId)
      }
      setPreviewSnapshot(null)
      setShowMoreMenu(false)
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
    state.setPreviewSnapshot(null)
    state.setPreviewMarkdown(!state.previewMarkdown)
  }, [])

  const toggleShortcuts = useCallback(() => {
    setShowMoreMenu(false)
    setShowHistory(false)
    setShowShortcuts((v) => !v)
  }, [])

  const requestDelete = useCallback((pageId) => {
    const page = useStore.getState().pages.find((p) => p.id === pageId)
    if (!page) return
    setShowPageMenu(false)
    setConfirmDelete({ pageId, title: page.title?.trim() || 'Untitled' })
  }, [])

  const activePage = pages.find((p) => p.id === activePageId)
  const activeSnapshots = pageSnapshots[activePageId] || []
  const pageTitle = activePage?.title?.trim() || 'Untitled'
  const pageContent = activePage?.content || ''
  const wordCount = getTextStats(pageContent).wordCount

  const handleCopy = async () => {
    if (!activePageId || !activePage) return
    try {
      await navigator.clipboard.writeText(pageContent)
      setCopied(true)
      showToast('Copied to clipboard')
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
      copyTimerRef.current = setTimeout(() => setCopied(false), 2000)
    } catch (err) {
      console.error('Failed to copy!', err)
      showToast('Could not copy')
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
    const page = pageArg || useStore.getState().pages.find((p) => p.id === useStore.getState().activePageId)
    if (!page) return
    setExportBusyId(formatId)
    try {
      if (formatId === 'md') exportMarkdown(page)
      else if (formatId === 'html') exportHtml(page, pageWidth)
      else if (formatId === 'txt') exportPlainText(page)
      else if (formatId === 'jpg') await handleExportJPG(page)
      else if (formatId === 'pdf') await handleExportPDF(page)
      setShowExportDialog(false)
      showToast(`Exported as ${formatLabel(formatId)}`)
    } catch (err) {
      console.error(err)
      showToast('Export failed')
    } finally {
      setExportBusyId(null)
    }
  }

  const handleExportAll = async () => {
    try {
      const count = await exportAllPagesZip(useStore.getState().pages)
      showToast(`Exported ${count} ${count === 1 ? 'page' : 'pages'} as Markdown`)
    } catch (err) {
      console.error(err)
      showToast('Export failed')
    }
  }

  const handleImportClick = () => {
    importInputRef.current?.click()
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
        showToast('Only Markdown (.md) and text (.txt) files are supported')
        return
      }
      try {
        const text = await file.text()
        const title = titleFromFilename(file.name)
        importPage({ title, content: text })
        showToast(`Imported "${title}"`)
      } catch (err) {
        console.error(err)
        showToast('Import failed')
      }
    },
    [importPage, showToast]
  )

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) await importTextFile(file)
  }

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
        showToast('Please drop only one file at a time')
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
        showToast('Only Markdown (.md) and text (.txt) files are supported')
      }
    }
    document.addEventListener('dragover', onDragOver)
    document.addEventListener('drop', onDrop)
    return () => {
      document.removeEventListener('dragover', onDragOver)
      document.removeEventListener('drop', onDrop)
    }
  }, [importTextFile, showToast])

  const cyclePageWidth = () => {
    const widths = ['standard', 'wide', 'full']
    const nextIndex = (widths.indexOf(pageWidth) + 1) % widths.length
    useStore.getState().setPageWidth(widths[nextIndex])
  }

  const handleShortcutAction = useCallback(
    (id) => {
      const state = useStore.getState()
      switch (id) {
        case 'new-page':
          addPage()
          break
        case 'sidebar-toggle':
          toggleSidebar()
          break
        case 'preview':
          togglePreviewMarkdown()
          break
        case 'save-version':
          handleSaveVersion()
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
          toggleEditorMode()
          break
        case 'counter':
          toggleCounter()
          break
        case 'formatting-toolbar':
          toggleFixedToolbar()
          break
        case 'search':
          setShowSearch(true)
          break
        case 'settings':
          setShowMoreMenu(true)
          break
        case 'shortcuts':
          setShowShortcuts(true)
          break
        default:
          break
      }
    },
    [
      addPage,
      handleSaveVersion,
      openHistory,
      toggleCounter,
      toggleEditorMode,
      toggleFixedToolbar,
      toggleFocusMode,
      toggleFullScreen,
      togglePreviewMarkdown,
      toggleSidebar,
      toggleTheme,
    ]
  )

  const anyOverlayOpen =
    showMoreMenu ||
    showShortcuts ||
    showHistory ||
    showSearch ||
    showExportDialog ||
    showPageMenu ||
    Boolean(confirmDelete) ||
    Boolean(renameTarget) ||
    showWelcome

  // Global keyboard shortcuts + Escape layers
  useEffect(() => {
    const onKeyDown = (e) => {
      const state = useStore.getState()
      const key = e.key.toLowerCase()
      const shift = e.shiftKey
      const mod = e.metaKey || e.ctrlKey
      const code = e.code

      if (e.key === 'Escape') {
        // Dialogs (search, export, confirm, rename) close themselves.
        if (showSearch || showExportDialog || renameTarget || confirmDelete) return
        if (showMoreMenu) {
          e.preventDefault()
          setShowMoreMenu(false)
          return
        }
        if (showPageMenu) {
          e.preventDefault()
          setShowPageMenu(false)
          return
        }
        if (state.previewMarkdown || state.previewSnapshot) {
          e.preventDefault()
          state.exitPreview()
          return
        }
        if (showHistory) {
          e.preventDefault()
          setShowHistory(false)
          return
        }
        if (showShortcuts) {
          e.preventDefault()
          setShowShortcuts(false)
          return
        }
        if (isFocusMode) {
          setIsFocusMode(false)
          showToast('Focus mode off')
        }
        return
      }

      if (!mod || e.altKey) return

      const target = e.target instanceof HTMLElement ? e.target : null
      const inEditor = Boolean(
        target && (target.closest('.ProseMirror') || target.classList?.contains('editor-source'))
      )
      const allowGlobalInFields = shift ? ['o', 'f', 'e', 'k'] : ['k', 'o']
      if (isEditableTarget(target) && !inEditor && !allowGlobalInFields.includes(key)) return

      if (shift && code === 'Comma') {
        e.preventDefault()
        if (isFocusMode) setIsFocusMode(false)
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
          showToast(state.showFixedToolbar ? 'Formatting toolbar off' : 'Formatting toolbar on')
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
          handleSaveVersion()
          return
        }
        return
      }

      if (key === 'k') {
        e.preventDefault()
        setShowMoreMenu(false)
        setShowPageMenu(false)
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
    handleSaveVersion,
    isFocusMode,
    openHistory,
    renameTarget,
    showExportDialog,
    showHistory,
    showMoreMenu,
    showPageMenu,
    showSearch,
    showShortcuts,
    showToast,
    toggleFocusMode,
    toggleFullScreen,
    togglePreviewMarkdown,
    toggleShortcuts,
    toggleTheme,
  ])

  // Auto-hide header chrome while typing on wide screens; reveal near the top edge.
  useEffect(() => {
    if (typeof window === 'undefined') return
    const onKeyDown = (e) => {
      if (window.innerWidth < 1280) return
      const state = useStore.getState()
      if (
        state.previewMarkdown ||
        state.previewSnapshot ||
        isFocusMode ||
        showWelcome ||
        showSearch ||
        showMoreMenu ||
        showShortcuts ||
        showHistory ||
        showPageMenu ||
        confirmDelete ||
        renameTarget ||
        showExportDialog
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
    showExportDialog,
    showHistory,
    showMoreMenu,
    showPageMenu,
    showSearch,
    showShortcuts,
    showWelcome,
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
    showHistory && 'xl:pr-[340px]',
    showShortcuts && 'xl:pr-[320px]'
  )

  return (
    <div className="flex min-h-screen bg-[#fbfaf8] font-sans text-zinc-900 antialiased dark:bg-zinc-950 dark:text-zinc-100">
      {!isFocusMode && isSidebarOpen && (
        <Sidebar
          onExportPage={handleExportFormat}
          onOpenHistory={openHistory}
          onRequestDelete={requestDelete}
          onOpenSearch={() => setShowSearch(true)}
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
            {...(chromeHidden && !isPreviewing ? { inert: '' } : {})}
            className={clsx(
              'sticky top-0 z-40 flex h-12 shrink-0 select-none items-center gap-1 bg-[#fbfaf8]/85 px-2.5 backdrop-blur-sm transition-opacity duration-300 dark:bg-zinc-950/85',
              chromeHidden && !isPreviewing && 'pointer-events-none opacity-0'
            )}
          >
            {isPreviewing ? (
              <button
                type="button"
                onClick={exitPreview}
                className="flex h-7 items-center gap-2 rounded-md px-2 text-[13px] font-medium text-zinc-900 hover:bg-zinc-200/60 dark:text-zinc-50 dark:hover:bg-zinc-800"
              >
                Exit preview
                <span className="hidden text-xs font-normal text-zinc-400 sm:inline">
                  {shortcutLabel({ mac: ['⌘', 'P'], pc: ['Ctrl', 'P'] })}
                </span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  data-testid="sidebar-toggle"
                  aria-label={isSidebarOpen ? 'Close sidebar' : 'Open sidebar'}
                  title={`${isSidebarOpen ? 'Close sidebar' : 'Open sidebar'} (${shortcutLabel({
                    mac: ['⌘', 'S'],
                    pc: ['Ctrl', 'S'],
                  })})`}
                  onClick={toggleSidebar}
                  className={headerButton}
                >
                  <PanelLeft size={17} />
                </button>

                {activePage && (
                  <div className="relative min-w-0">
                    <button
                      type="button"
                      aria-label="Page actions"
                      aria-haspopup="menu"
                      aria-expanded={showPageMenu}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setShowPageMenu((v) => !v)}
                      className="flex h-7 max-w-[min(220px,40vw)] items-center truncate rounded-md px-1.5 text-[13px] text-zinc-700 transition-colors hover:bg-zinc-200/60 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    >
                      <span className="truncate">{pageTitle}</span>
                    </button>
                    {showPageMenu && (
                      <>
                        <button
                          type="button"
                          aria-label="Close page menu"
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
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  aria-label="Search pages"
                  title={tip('Search pages', '⌘K', 'Ctrl+K')}
                  onClick={() => {
                    setShowMoreMenu(false)
                    setShowPageMenu(false)
                    setShowSearch(true)
                  }}
                  className={headerButton}
                >
                  <SearchIcon size={17} />
                </button>
                <button
                  type="button"
                  aria-label="Toggle theme"
                  title={`${tip('Toggle theme', '⌘⇧E', 'Ctrl+Shift+E')} · ${optionLabel(THEME_OPTIONS, theme)}`}
                  onClick={toggleTheme}
                  className={headerButton}
                >
                  {isDark ? <Sun size={17} /> : <Moon size={17} />}
                </button>
                <button
                  type="button"
                  aria-label="Copy page"
                  title="Copy page as Markdown"
                  onClick={handleCopy}
                  className={headerButton}
                >
                  {copied ? (
                    <Check size={17} className="text-emerald-500" />
                  ) : (
                    <Copy size={17} />
                  )}
                </button>
                <div className="relative">
                  <button
                    type="button"
                    aria-label="Settings"
                    aria-haspopup="menu"
                    aria-expanded={showMoreMenu}
                    title={tip('Settings', '⌘⇧,', 'Ctrl+Shift+,')}
                    onClick={() => setShowMoreMenu((v) => !v)}
                    className={clsx(
                      headerButton,
                      showMoreMenu && 'bg-zinc-200/70 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100'
                    )}
                  >
                    <Settings size={17} />
                  </button>
                  {showMoreMenu && (
                    <>
                      <button
                        type="button"
                        aria-label="Close settings"
                        className="fixed inset-0 z-40 cursor-default"
                        onClick={() => setShowMoreMenu(false)}
                      />
                      <MoreMenu
                        onClose={() => setShowMoreMenu(false)}
                        onImport={handleImportClick}
                        onOpenExport={() => setShowExportDialog(true)}
                        onExportAll={handleExportAll}
                        onOpenShortcuts={() => {
                          setShowHistory(false)
                          setShowShortcuts(true)
                        }}
                        onOpenHistory={() => openHistory(activePageId)}
                        onSaveVersion={handleSaveVersion}
                        onToggleFocusMode={toggleFocusMode}
                        onToggleFullScreen={toggleFullScreen}
                        onCycleWidth={cyclePageWidth}
                        isFullScreen={isFullScreen}
                      />
                    </>
                  )}
                </div>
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
            isFocusMode ? 'pt-16' : 'pt-8',
            showFixedToolbar && !isPreviewing && 'pb-36',
            getWidthClass()
          )}
        >
          {children}
        </main>
      </div>

      <input
        ref={importInputRef}
        type="file"
        accept=".md,.txt,.markdown,.text,text/markdown,text/plain"
        className="hidden"
        onChange={handleImportFile}
      />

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

      <ExportDialog
        open={showExportDialog}
        pageTitle={pageTitle}
        onClose={() => !exportBusyId && setShowExportDialog(false)}
        onExport={(formatId) => handleExportFormat(formatId)}
        onExportAll={handleExportAll}
        busyId={exportBusyId}
      />

      <SearchDialog open={showSearch} onClose={() => setShowSearch(false)} />

      {activePage && (
        <Counter
          key={activePage.id}
          page={activePage}
          sidebarOpen={isSidebarOpen && !isFocusMode}
          onToast={showToast}
        />
      )}

      {showWelcome && <WelcomeCard onDismiss={dismissWelcome} />}

      {confirmDelete && (
        <ConfirmDialog
          title="Delete page"
          message={`Are you sure you want to delete "${confirmDelete.title}"? This can't be undone.`}
          confirmLabel="Delete"
          onCancel={() => setConfirmDelete(null)}
          onConfirm={() => {
            deletePage(confirmDelete.pageId)
            setConfirmDelete(null)
            showToast('Page deleted')
          }}
        />
      )}

      {renameTarget && (
        <PromptDialog
          title="Rename page"
          label="Page title"
          initialValue={renameTarget.title === 'Untitled' ? '' : renameTarget.title}
          placeholder="Page title"
          confirmLabel="Save"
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
          className="fixed bottom-20 left-1/2 z-[120] -translate-x-1/2 whitespace-nowrap rounded-full border border-zinc-200 bg-white px-4 py-2 text-sm text-zinc-700 shadow-lg dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
        >
          {toast}
        </div>
      )}

      {showGoTop && !isFocusMode && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="fixed bottom-14 right-4 z-30 flex h-9 w-9 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-500 shadow-md transition hover:text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
          title="Go to top"
          aria-label="Go to top"
        >
          <ArrowUp size={17} />
        </button>
      )}

      <span className="sr-only" aria-live="polite">
        {wordCount > 0 ? `${wordCount} words` : ''}
      </span>
    </div>
  )
}

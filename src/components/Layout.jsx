import {
  BookOpen,
  Check,
  Copy,
  Moon,
  MoreHorizontal,
  Search,
  Sun,
  ArrowUp,
} from 'lucide-react'
import Sidebar from './Sidebar'
import ExportDialog from './ExportDialog'
import MoreMenu from './MoreMenu'
import ShortcutsDialog from './ShortcutsDialog'
import SearchDialog from './SearchDialog'
import { useStore } from '../store/useStore'
import {
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
  useSyncExternalStore,
} from 'react'
import clsx from 'clsx'
import { jsPDF } from 'jspdf'
import { countWordsFromMarkdown } from '../lib/markdown'
import {
  THEME_OPTIONS,
  cycleOption,
  optionLabel,
  resolveTheme,
} from '../lib/editorPreferences'
import { tip } from './editor/toolbarTips'
import {
  exportMarkdown,
  exportHtml,
  exportPlainText,
  titleFromFilename,
  sanitizeFilename,
  capturePageJpeg,
} from '../lib/fileTransfer'
import { version as appVersion } from '../../package.json'

function subscribeSystemTheme(callback) {
  const mq = window.matchMedia('(prefers-color-scheme: dark)')
  mq.addEventListener('change', callback)
  return () => mq.removeEventListener('change', callback)
}

function getSystemPrefersDark() {
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

export default function Layout({ children }) {
  const {
    isSidebarOpen,
    toggleSidebar,
    activePageId,
    pages,
    showCounter,
    pageWidth,
    setPageWidth,
    theme,
    setTheme,
    typeface,
    textSize,
    spellcheck,
    selectedWordCount,
    importPage,
    pageSnapshots,
    restorePageSnapshot,
  } = useStore()
  const [copied, setCopied] = useState(false)
  const [showMoreMenu, setShowMoreMenu] = useState(false)
  const [showShortcuts, setShowShortcuts] = useState(false)
  const [showSearch, setShowSearch] = useState(false)
  const [isFullScreen, setIsFullScreen] = useState(false)
  const [isFocusMode, setIsFocusMode] = useState(false)
  const [showExportDialog, setShowExportDialog] = useState(false)
  const [exportBusyId, setExportBusyId] = useState(null)
  const [toast, setToast] = useState(null)
  const [showGoTop, setShowGoTop] = useState(false)
  const importInputRef = useRef(null)
  const toastTimerRef = useRef(null)
  const prefersDark = useSyncExternalStore(
    subscribeSystemTheme,
    getSystemPrefersDark,
    () => false
  )
  const isDark = resolveTheme(theme, prefersDark)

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

  const cycleTheme = useCallback(() => {
    const next = cycleOption(THEME_OPTIONS, useStore.getState().theme)
    setTheme(next)
    showToast(`Theme: ${optionLabel(THEME_OPTIONS, next)}`)
  }, [setTheme, showToast])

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

  const handleRestoreSnapshot = useCallback(
    (snapshotId) => {
      if (!activePageId) return
      restorePageSnapshot(activePageId, snapshotId)
      showToast('Version restored')
    },
    [activePageId, restorePageSnapshot, showToast]
  )

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e) => {
      if (!(e.metaKey || e.ctrlKey)) return
      const key = e.key.toLowerCase()
      const shift = e.shiftKey
      const state = useStore.getState()

      if (shift && key === 'm') {
        e.preventDefault()
        state.toggleEditorMode()
        return
      }
      if (shift && key === 'k') {
        e.preventDefault()
        setShowMoreMenu(false)
        setShowShortcuts(true)
        return
      }
      if (shift && key === 'o') {
        e.preventDefault()
        state.addPage()
        return
      }
      if (shift && key === 'e') {
        e.preventDefault()
        cycleTheme()
        return
      }
      if (shift && key === 'l') {
        e.preventDefault()
        state.toggleBubbleToolbar()
        showToast(state.showBubbleToolbar ? 'Bubble toolbar off' : 'Bubble toolbar on')
        return
      }
      if (shift && key === 'y') {
        e.preventDefault()
        state.toggleCounter()
        return
      }
      if (shift && key === 'f') {
        e.preventDefault()
        toggleFullScreen()
        return
      }
      if (shift && key === 's') return
      if (key === 'k') {
        e.preventDefault()
        setShowMoreMenu(false)
        setShowSearch(true)
        return
      }
      if (key === '.') {
        e.preventDefault()
        toggleFocusMode()
        return
      }
      if (key === 's') {
        e.preventDefault()
        handleSaveVersion()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [cycleTheme, handleSaveVersion, showToast, toggleFocusMode, toggleFullScreen])

  // Esc exits focus mode (unless a dialog is open and handling it)
  useEffect(() => {
    if (!isFocusMode) return
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      if (showExportDialog || showShortcuts || showSearch) return
      setIsFocusMode(false)
      showToast('Focus mode off')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isFocusMode, showExportDialog, showShortcuts, showSearch, showToast])

  const activePage = pages.find((p) => p.id === activePageId)
  const wordCount = countWordsFromMarkdown(activePage?.content || '')
  const counterLabel =
    selectedWordCount > 0
      ? `${selectedWordCount} / ${wordCount} words`
      : `${wordCount} words`
  const pageContent = activePage?.content || ''
  const pageSizeLabel = useMemo(
    () => formatByteSize(new TextEncoder().encode(pageContent).length),
    [pageContent]
  )
  const activeSnapshots = pageSnapshots[activePageId] || []

  const handleCopy = async () => {
    if (!activePageId) return
    const page = pages.find((p) => p.id === activePageId)
    if (page && page.content) {
      try {
        await navigator.clipboard.writeText(page.content)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      } catch (err) {
        console.error('Failed to copy!', err)
      }
    }
  }

  const captureExportJpeg = async () => {
    if (!activePage) return null
    return capturePageJpeg(activePage, pageWidth)
  }

  const handleExportJPG = async () => {
    try {
      const captured = await captureExportJpeg()
      if (!captured) return
      const link = document.createElement('a')
      link.href = captured.dataUrl
      link.download = `${sanitizeFilename(activePage?.title)}.jpg`
      link.click()
    } catch (err) {
      console.error('Export Failed', err)
      throw err
    }
  }

  const handleExportPDF = async () => {
    try {
      const captured = await captureExportJpeg()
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

      // jsPDF has practical page-size limits; scale down if needed, keep aspect ratio.
      const MAX_MM = 5000
      const scale = Math.min(1, MAX_MM / Math.max(widthMm, heightMm))
      widthMm *= scale
      heightMm *= scale

      const pdf = new jsPDF({
        orientation: widthMm > heightMm ? 'landscape' : 'portrait',
        unit: 'mm',
        format: [widthMm, heightMm],
        compress: true,
      })

      pdf.addImage(captured.dataUrl, 'JPEG', 0, 0, widthMm, heightMm, undefined, 'FAST')
      pdf.save(`${sanitizeFilename(activePage?.title)}.pdf`)
    } catch (err) {
      console.error('PDF Export Failed', err)
      throw err
    }
  }

  const handleExportFormat = async (formatId) => {
    if (!activePage) return
    setExportBusyId(formatId)
    try {
      if (formatId === 'md') exportMarkdown(activePage)
      else if (formatId === 'html') exportHtml(activePage, pageWidth)
      else if (formatId === 'txt') exportPlainText(activePage)
      else if (formatId === 'jpg') await handleExportJPG()
      else if (formatId === 'pdf') await handleExportPDF()
      setShowExportDialog(false)
      showToast(
        `Exported as ${
          formatId === 'md'
            ? 'Markdown'
            : formatId === 'html'
              ? 'HTML'
              : formatId === 'txt'
                ? 'text'
                : formatId.toUpperCase()
        }`
      )
    } catch (err) {
      console.error(err)
      showToast('Export failed')
    } finally {
      setExportBusyId(null)
    }
  }

  const handleImportClick = () => {
    importInputRef.current?.click()
  }

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    const lower = file.name.toLowerCase()
    if (
      !lower.endsWith('.md') &&
      !lower.endsWith('.txt') &&
      !lower.endsWith('.markdown') &&
      !lower.endsWith('.text')
    ) {
      showToast('Use a .md or .txt file')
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
  }

  const cyclePageWidth = () => {
    const widths = ['standard', 'wide', 'full']
    const nextIndex = (widths.indexOf(pageWidth) + 1) % widths.length
    setPageWidth(widths[nextIndex])
  }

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

  return (
    <div className="flex min-h-screen bg-white font-sans text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      {!isFocusMode && <Sidebar />}

      <div className="relative flex-1 transition-all duration-300 ease-in-out">
        {/* Top chrome: sidebar · search · toolbar · actions - always one line */}
        {!isFocusMode && (
          <div className="pointer-events-none fixed left-4 right-4 top-4 z-50 flex items-center gap-3">
            <div className="pointer-events-auto flex shrink-0 items-center gap-1">
              <button
                onClick={toggleSidebar}
                className="group rounded-md bg-white/50 p-2 text-zinc-500 backdrop-blur-sm transition-colors hover:text-zinc-900 dark:bg-zinc-950/50 dark:hover:text-zinc-100"
                title="Toggle sidebar"
                aria-label="Toggle sidebar"
              >
                <BookOpen
                  size={20}
                  className={clsx(
                    'transition-transform group-hover:scale-105',
                    isSidebarOpen && 'text-zinc-900 dark:text-zinc-100'
                  )}
                />
              </button>
              <button
                onClick={() => {
                  setShowMoreMenu(false)
                  setShowSearch(true)
                }}
                className="rounded-md bg-white/50 p-2 text-zinc-500 backdrop-blur-sm transition-colors hover:text-zinc-900 dark:bg-zinc-950/50 dark:hover:text-zinc-100"
                title={tip('Search pages', '⌘K', 'Ctrl+K')}
                aria-label="Search pages"
              >
                <Search size={18} />
              </button>
            </div>

            <div
              id="fixed-toolbar-slot"
              className="pointer-events-auto flex min-h-10 min-w-0 flex-1 items-center justify-center"
            />

            <div className="pointer-events-auto flex shrink-0 items-center gap-1 rounded-md border border-zinc-200/50 bg-white/50 p-1 shadow-sm backdrop-blur-sm dark:border-zinc-800/50 dark:bg-zinc-950/50">
              {showCounter && (
                <div className="mr-1 border-r border-zinc-200 px-3 text-xs font-medium tabular-nums text-zinc-500 dark:border-zinc-800">
                  {counterLabel}
                </div>
              )}
              <button
                onClick={cycleTheme}
                className="rounded-md p-2 text-zinc-400 transition-colors hover:text-zinc-600 dark:hover:text-zinc-300"
                title={`${tip('Theme', '⌘⇧E', 'Ctrl+Shift+E')} · ${optionLabel(THEME_OPTIONS, theme)}`}
                aria-label="Toggle theme"
              >
                {isDark ? <Sun size={18} /> : <Moon size={18} />}
              </button>
              <button
                onClick={handleCopy}
                className="relative rounded-md p-2 text-zinc-400 transition-colors hover:text-zinc-600 dark:hover:text-zinc-300"
                title="Copy to clipboard"
                aria-label="Copy to clipboard"
              >
                {copied ? <Check size={18} className="text-green-500" /> : <Copy size={18} />}
              </button>

              <div className="relative">
                <button
                  onClick={() => setShowMoreMenu(!showMoreMenu)}
                  className={clsx(
                    'rounded-md p-2 text-zinc-400 transition-colors hover:text-zinc-600 dark:hover:text-zinc-300',
                    showMoreMenu &&
                      'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'
                  )}
                  title="Settings"
                  aria-label="Settings"
                  aria-haspopup="menu"
                  aria-expanded={showMoreMenu}
                >
                  <MoreHorizontal size={18} />
                </button>

                {showMoreMenu && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setShowMoreMenu(false)}
                    />
                    <MoreMenu
                      onClose={() => setShowMoreMenu(false)}
                      onImport={handleImportClick}
                      onOpenExport={() => setShowExportDialog(true)}
                      onOpenShortcuts={() => setShowShortcuts(true)}
                      onSaveVersion={handleSaveVersion}
                      onRestoreSnapshot={handleRestoreSnapshot}
                      onToggleFocusMode={toggleFocusMode}
                      onToggleFullScreen={toggleFullScreen}
                      onCycleWidth={cyclePageWidth}
                      isFullScreen={isFullScreen}
                      activeSnapshots={activeSnapshots}
                    />
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        <main
          id="main-content"
          data-typeface={typeface}
          data-text-size={textSize}
          data-spellcheck={spellcheck ? 'true' : 'false'}
          className={clsx(
            'mx-auto min-h-screen px-8 pb-12 pt-24 transition-all duration-300',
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

      <ExportDialog
        open={showExportDialog}
        pageTitle={activePage?.title || 'Untitled page'}
        onClose={() => !exportBusyId && setShowExportDialog(false)}
        onExport={handleExportFormat}
        busyId={exportBusyId}
      />

      <ShortcutsDialog open={showShortcuts} onClose={() => setShowShortcuts(false)} />
      <SearchDialog open={showSearch} onClose={() => setShowSearch(false)} />

      {toast && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-[110] -translate-x-1/2 rounded-full border border-zinc-200 bg-white px-4 py-2 text-sm text-zinc-700 shadow-lg dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
        >
          {toast}
        </div>
      )}

      {showGoTop && !isFocusMode && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="fixed bottom-10 right-4 z-50 flex h-10 w-10 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-500 shadow-md transition hover:text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
          title="Go to top"
          aria-label="Go to top"
        >
          <ArrowUp size={18} />
        </button>
      )}

      {!isFocusMode && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed bottom-3 right-3 z-40 select-none text-[11px] tabular-nums text-zinc-400 dark:text-zinc-600"
        >
          {pageSizeLabel}
          <span className="mx-1.5 text-zinc-300 dark:text-zinc-700">·</span>v{appVersion}
        </div>
      )}
    </div>
  )
}

function formatByteSize(bytes) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`
  if (bytes < 1024 * 1024) {
    const kb = bytes / 1024
    return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`
  }
  const mb = bytes / (1024 * 1024)
  return `${mb < 10 ? mb.toFixed(2) : mb.toFixed(1)} MB`
}

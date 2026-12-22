import { useEffect, useMemo, useRef, useState } from 'react'
import { Pencil } from 'lucide-react'
import { useStore } from '../../store/useStore'
import {
  htmlHasRichFormatting,
  htmlToMarkdown,
  normalizePastedMarkdown,
  titleFromMarkdown,
  unwrapWholeDocumentMarkdownFence,
} from '../../lib/markdown'
import { tokenizeMarkdown } from '../../lib/markdownSyntax'
import {
  findMarkdownLinkAt,
  getMarkdownFormatState,
  insertMarkdownLink,
  toggleBlockMarkdown,
  toggleInlineMarkdown,
} from '../../lib/markdownEditing'
import {
  compressImageFileToDataUrl,
  imageFilesFromDataTransfer,
  markdownImageSnippet,
} from '../../lib/imageCompress'
import { LARGE_EDIT_CHARS, SNAPSHOT_IDLE_MS } from '../../lib/pageHistory'
import { getPlainTextStats } from '../../lib/wordStats'
import { registerEscape } from '../../lib/escapeStack'
import { useT } from '../../lib/i18n'
import {
  breakPageHistoryGroup,
  recordPageHistory,
  redoPageHistory,
  undoPageHistory,
} from '../../lib/pageUndoHistory'
import {
  findMarkdownImages,
  removeMarkdownImage,
  replaceMarkdownImage,
} from '../../lib/markdownImages'
import ImageEditorDialog from './ImageEditorDialog'
import LinkDialog from './LinkDialog'
import MarkdownToolbar from './MarkdownToolbar'

export default function MarkdownEditor({ pageId, content, syncVersion = 0 }) {
  const t = useT()
  const spellcheck = useStore((s) => s.spellcheck)
  const showFixedToolbar = useStore((s) => s.showFixedToolbar)
  const externalContentVersion = useStore((s) => s.externalContentVersion)
  const updatePage = useStore((s) => s.updatePage)
  const savePageSnapshot = useStore((s) => s.savePageSnapshot)
  const undoModeSwitch = useStore((s) => s.undoModeSwitch)
  const redoModeSwitch = useStore((s) => s.redoModeSwitch)
  const hideSidebarIfFullWidth = useStore((s) => s.hideSidebarIfFullWidth)
  const setSelectedWordCount = useStore((s) => s.setSelectedWordCount)
  const setSelectedCharacterCount = useStore((s) => s.setSelectedCharacterCount)
  const textareaRef = useRef(null)
  const idleTimerRef = useRef(null)
  const lastContentRef = useRef(content || '')
  const tabEscapeRef = useRef(false)
  const escapeUnregisterRef = useRef(null)
  const [editingImage, setEditingImage] = useState(null)
  const [linkDialog, setLinkDialog] = useState(null)
  const [selectionPos, setSelectionPos] = useState({ start: 0, end: 0 })
  const fenceCleanupPageRef = useRef(null)
  const safeContent = content || ''
  const images = useMemo(() => findMarkdownImages(safeContent), [safeContent])
  const highlightTokens = useMemo(() => tokenizeMarkdown(safeContent), [safeContent])
  const formatState = useMemo(
    () => getMarkdownFormatState(safeContent, selectionPos.start, selectionPos.end),
    [safeContent, selectionPos]
  )

  const livePage = () => useStore.getState().pages.find((p) => p.id === pageId)
  const liveContent = () => livePage()?.content || ''

  const persist = (newContent, { snapshotLabel } = {}) => {
    const page = livePage()
    if (!page) return
    const updates = { content: newContent }
    if (!page.isCustomTitle) {
      updates.title = titleFromMarkdown(newContent)
    }
    updatePage(pageId, updates)

    const delta = Math.abs(newContent.length - lastContentRef.current.length)
    lastContentRef.current = newContent

    if (snapshotLabel) {
      savePageSnapshot(pageId, { source: 'auto', label: snapshotLabel })
    } else if (delta >= LARGE_EDIT_CHARS) {
      savePageSnapshot(pageId, { source: 'auto', label: 'After large edit' })
    }

    if (idleTimerRef.current) clearTimeout(idleTimerRef.current)
    idleTimerRef.current = setTimeout(() => {
      idleTimerRef.current = null
      savePageSnapshot(pageId, { source: 'auto', label: 'Auto save' })
    }, SNAPSHOT_IDLE_MS)
  }

  const currentSelection = () => {
    const node = textareaRef.current
    return {
      start: node?.selectionStart ?? selectionPos.start,
      end: node?.selectionEnd ?? selectionPos.end,
    }
  }

  const recordBeforeEdit = (previousMarkdown, selection, coalesce = false) => {
    recordPageHistory(
      pageId,
      { markdown: previousMarkdown, markdownSelection: selection },
      { coalesce }
    )
  }

  const restoreHistoryEntry = (entry) => {
    if (!entry) return false
    const value = entry.markdown ?? ''
    persist(value)
    const saved = entry.markdownSelection
    const start = Math.max(0, Math.min(value.length, saved?.start ?? value.length))
    const end = Math.max(start, Math.min(value.length, saved?.end ?? start))
    setSelectionPos({ start, end })
    requestAnimationFrame(() => {
      const node = textareaRef.current
      if (!node) return
      node.focus()
      node.selectionStart = start
      node.selectionEnd = end
    })
    return true
  }

  const undoTextEdit = () => {
    const current = liveContent()
    const entry = undoPageHistory(pageId, {
      markdown: current,
      markdownSelection: currentSelection(),
    })
    return entry ? restoreHistoryEntry(entry) : false
  }

  const redoTextEdit = () => {
    const current = liveContent()
    const entry = redoPageHistory(pageId, {
      markdown: current,
      markdownSelection: currentSelection(),
    })
    return entry ? restoreHistoryEntry(entry) : false
  }

  const applyEditResult = (result, snapshotLabel, beforeSelection) => {
    const current = liveContent()
    if (!result || result.value === current) return
    recordPageHistory(pageId, {
      markdown: current,
      markdownSelection: beforeSelection || currentSelection(),
    })
    persist(result.value, snapshotLabel ? { snapshotLabel } : undefined)
    setSelectionPos({ start: result.selectionStart, end: result.selectionEnd })
    requestAnimationFrame(() => {
      const node = textareaRef.current
      if (!node) return
      node.focus()
      node.selectionStart = result.selectionStart
      node.selectionEnd = result.selectionEnd
    })
  }

  const openLinkDialog = (start, end) => {
    const current = liveContent()
    const existing = findMarkdownLinkAt(current, start, end)
    if (existing) {
      setLinkDialog({
        start: existing.start,
        end: existing.end,
        selected: existing.text,
        href: existing.href,
        existing: true,
      })
      return
    }
    setLinkDialog({
      start,
      end,
      selected: current.slice(start, end),
      href: '',
      existing: false,
    })
  }

  const handleLinkApply = ({ text, href, selectedStart, selectedEnd }) => {
    const current = liveContent()
    const result = insertMarkdownLink(current, selectedStart, selectedEnd, text, href)
    applyEditResult(result, undefined, { start: selectedStart, end: selectedEnd })
  }

  const handleLinkRemove = () => {
    if (!linkDialog || !linkDialog.existing) return
    const current = liveContent()
    const next = current.slice(0, linkDialog.start) + linkDialog.selected + current.slice(linkDialog.end)
    applyEditResult(
      {
        value: next,
        selectionStart: linkDialog.start,
        selectionEnd: linkDialog.start + linkDialog.selected.length,
      },
      undefined,
      { start: linkDialog.start, end: linkDialog.end }
    )
  }

  const runCommand = (command) => {
    const el = textareaRef.current
    const current = el?.value ?? liveContent()
    const start = el?.selectionStart ?? selectionPos.start
    const end = el?.selectionEnd ?? selectionPos.end
    if (command === 'link') {
      openLinkDialog(start, end)
      return
    }
    let result = null
    switch (command) {
      case 'bold':
        result = toggleInlineMarkdown(current, start, end, '**')
        break
      case 'italic':
        result = toggleInlineMarkdown(current, start, end, '*')
        break
      case 'underline':
        result = toggleInlineMarkdown(current, start, end, '++')
        break
      case 'strike':
        result = toggleInlineMarkdown(current, start, end, '~~')
        break
      case 'code':
        result = toggleInlineMarkdown(current, start, end, '`')
        break
      case 'h1':
        result = toggleBlockMarkdown(current, start, end, 'heading', 1)
        break
      case 'h2':
        result = toggleBlockMarkdown(current, start, end, 'heading', 2)
        break
      case 'h3':
        result = toggleBlockMarkdown(current, start, end, 'heading', 3)
        break
      case 'bulletList':
        result = toggleBlockMarkdown(current, start, end, 'bullet')
        break
      case 'orderedList':
        result = toggleBlockMarkdown(current, start, end, 'ordered')
        break
      case 'blockquote':
        result = toggleBlockMarkdown(current, start, end, 'quote')
        break
      default:
        return
    }
    applyEditResult(result, undefined, { start, end })
  }

  const insertAtCursor = (snippet, snapshotLabel) => {
    const el = textareaRef.current
    const page = livePage()
    if (!el || !page) return
    const current = page.content || ''
    const start = Math.min(el.selectionStart ?? current.length, current.length)
    const end = Math.min(el.selectionEnd ?? current.length, current.length)
    const before = current.slice(0, start)
    const after = current.slice(end)
    const needsLead = before.length > 0 && !/\n\n$/.test(before)
    const needsTrail = after.length > 0 && !/^\n\n/.test(after)
    const block = (needsLead ? '\n\n' : '') + snippet + (needsTrail ? '\n\n' : '')
    const next = before + block + after
    recordBeforeEdit(current, { start, end })
    persist(next, { snapshotLabel })
    requestAnimationFrame(() => {
      const node = textareaRef.current
      if (!node) return
      const pos = Math.min(before.length + block.length, liveContent().length)
      node.selectionStart = node.selectionEnd = pos
      node.focus()
    })
  }

  const insertImageFiles = async (files) => {
    const parts = []
    for (const file of files) {
      try {
        const src = await compressImageFileToDataUrl(file)
        if (useStore.getState().activePageId !== pageId) return
        const alt = (file.name || 'image').replace(/\.[^.]+$/, '')
        parts.push(markdownImageSnippet(src, alt))
      } catch (err) {
        console.error('Image insert failed', err)
      }
    }
    if (parts.length && useStore.getState().activePageId === pageId) {
      insertAtCursor(parts.join('\n\n'), 'After image')
    }
  }

  const handleChange = (e) => {
    const next = e.target.value
    const prev = liveContent()
    if (next !== prev) {
      const inputType = e.nativeEvent?.inputType || ''
      const isDiscrete =
        inputType === 'deleteByCut' ||
        inputType === 'insertFromPaste' ||
        inputType === 'insertFromDrop'
      const caretAfter = e.target.selectionStart
      const diff = next.length - prev.length
      const prevCaret = Math.max(0, Math.min(prev.length, caretAfter - diff))
      recordBeforeEdit(prev, { start: prevCaret, end: prevCaret }, !isDiscrete)
    }
    setSelectedWordCount(0)
    setSelectedCharacterCount(0)
    setSelectionPos({ start: e.target.selectionStart, end: e.target.selectionEnd })
    persist(next)
  }

  const reportSelection = (el) => {
    if (!el) return
    const { selectionStart, selectionEnd, value } = el
    setSelectionPos({ start: selectionStart, end: selectionEnd })
    if (selectionStart === selectionEnd) {
      setSelectedWordCount(0)
      setSelectedCharacterCount(0)
      return
    }
    const selectedText = value.slice(selectionStart, selectionEnd)
    const stats = getPlainTextStats(selectedText)
    setSelectedWordCount(stats.wordCount)
    setSelectedCharacterCount(stats.characterCount)
  }

  const handleKeyDown = (e) => {
    // Esc then Tab lets keyboard users move focus out of the textarea.
    if (e.key === 'Escape') {
      tabEscapeRef.current = true
      return
    }
    if (e.key === 'Tab' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      if (tabEscapeRef.current) {
        tabEscapeRef.current = false
        return
      }
      const el = e.currentTarget
      const current = el.value
      const start = el.selectionStart
      const end = el.selectionEnd
      if (start !== end) {
        // Indent/outdent every line touched by the selection instead of replacing it.
        e.preventDefault()
        const selStart = start === 0 ? 0 : current.lastIndexOf('\n', start - 1) + 1
        const nextBreak = current.indexOf('\n', end)
        const selEnd = nextBreak === -1 ? current.length : nextBreak
        const block = current.slice(selStart, selEnd)
        const lines = block
          .split('\n')
          .map((line) =>
            e.shiftKey ? (line.startsWith('  ') ? line.slice(2) : line) : `  ${line}`
          )
        const nextBlock = lines.join('\n')
        const next = current.slice(0, selStart) + nextBlock + current.slice(selEnd)
        recordBeforeEdit(current, { start, end })
        persist(next)
        requestAnimationFrame(() => {
          el.selectionStart = selStart
          el.selectionEnd = selStart + nextBlock.length
        })
        return
      }
      if (e.shiftKey) {
        const lineStart = start === 0 ? 0 : current.lastIndexOf('\n', start - 1) + 1
        if (current.slice(lineStart, lineStart + 2) !== '  ') return
        e.preventDefault()
        const next = current.slice(0, lineStart) + current.slice(lineStart + 2)
        recordBeforeEdit(current, { start, end })
        persist(next)
        requestAnimationFrame(() => {
          el.selectionStart = el.selectionEnd = Math.max(lineStart, start - 2)
        })
        return
      }
      e.preventDefault()
      const next = current.slice(0, start) + '  ' + current.slice(end)
      recordBeforeEdit(current, { start, end })
      persist(next)
      requestAnimationFrame(() => {
        el.selectionStart = el.selectionEnd = start + 2
      })
      return
    }
    tabEscapeRef.current = false
    if ((e.metaKey || e.ctrlKey) && e.altKey && !e.shiftKey) {
      const headingKeys = { Digit1: 'h1', Digit2: 'h2', Digit3: 'h3' }
      if (headingKeys[e.code]) {
        e.preventDefault()
        runCommand(headingKeys[e.code])
        return
      }
    }
    if ((e.metaKey || e.ctrlKey) && !e.altKey) {
      const keyLower = e.key.toLowerCase()
      if (!e.shiftKey) {
        const inlineKeys = { b: 'bold', i: 'italic', u: 'underline', e: 'code' }
        if (inlineKeys[keyLower]) {
          e.preventDefault()
          runCommand(inlineKeys[keyLower])
          return
        }
      } else {
        if (keyLower === 'x') {
          e.preventDefault()
          runCommand('strike')
          return
        }
        if (keyLower === 'u') {
          e.preventDefault()
          runCommand('link')
          return
        }
        const blockKeys = {
          Digit7: 'orderedList',
          Digit8: 'bulletList',
          Digit9: 'blockquote',
        }
        if (blockKeys[e.code]) {
          e.preventDefault()
          runCommand(blockKeys[e.code])
          return
        }
      }
    }
    if ((e.metaKey || e.ctrlKey) && !e.altKey) {
      const keyLower = e.key.toLowerCase()
      if (!e.shiftKey && keyLower === 'y') {
        e.preventDefault()
        if (!redoTextEdit()) redoModeSwitch()
        return
      }
      if (keyLower === 'z') {
        e.preventDefault()
        if (e.shiftKey) {
          if (!redoTextEdit()) redoModeSwitch()
          return
        }
        if (useStore.getState().modeSwitchPending && undoModeSwitch()) return
        if (!undoTextEdit()) undoModeSwitch()
        return
      }
    }
  }

  const handlePaste = (e) => {
    const files = imageFilesFromDataTransfer(e.clipboardData)
    if (files.length) {
      e.preventDefault()
      void insertImageFiles(files)
      return
    }

    const plain = e.clipboardData?.getData('text/plain') || ''
    const html = e.clipboardData?.getData('text/html') || ''
    // Pasting raw Markdown source (editors, code blocks, chat answers) must
    // keep it verbatim; only convert HTML that actually has rich formatting.
    let md = ''
    if (plain && (!html.trim() || !htmlHasRichFormatting(html))) {
      md = normalizePastedMarkdown(plain)
    } else if (html.trim()) {
      md = normalizePastedMarkdown(htmlToMarkdown(html))
    }
    if (!md) return
    e.preventDefault()
    const el = e.target
    const current = el.value ?? liveContent()
    const start = el.selectionStart
    const end = el.selectionEnd
    const next = current.slice(0, start) + md + current.slice(end)
    recordBeforeEdit(current, { start, end })
    persist(next, md.length >= LARGE_EDIT_CHARS ? { snapshotLabel: 'After paste' } : undefined)
    const pos = start + md.length
    setSelectionPos({ start: pos, end: pos })
    requestAnimationFrame(() => {
      el.selectionStart = el.selectionEnd = pos
      el.focus()
    })
  }

  const handleDrop = (e) => {
    const files = imageFilesFromDataTransfer(e.dataTransfer)
    if (!files.length) return
    e.preventDefault()
    void insertImageFiles(files)
  }

  const resolveImageTarget = (current, target) => {
    const currentImages = findMarkdownImages(current)
    return (
      currentImages.find((img) => img.start === target.start && img.raw === target.raw) ||
      currentImages.find((img) => img.src === target.src) ||
      null
    )
  }

  const handleApplyImageEdit = (dataUrl, dims) => {
    const target = editingImage
    setEditingImage(null)
    if (!target || !dataUrl) return
    const current = liveContent()
    const match = resolveImageTarget(current, target)
    if (!match) return
    const next = replaceMarkdownImage(current, match, dataUrl, target.alt, dims)
    if (next !== current) {
      recordPageHistory(pageId, { markdown: current, markdownSelection: currentSelection() })
      persist(next, { snapshotLabel: 'After image edit' })
    }
  }

  const handleRemoveImageEdit = () => {
    const target = editingImage
    setEditingImage(null)
    if (!target) return
    const current = liveContent()
    const match = resolveImageTarget(current, target)
    if (!match) return
    const next = removeMarkdownImage(current, match)
    if (next !== current) {
      recordPageHistory(pageId, { markdown: current, markdownSelection: currentSelection() })
      persist(next, { snapshotLabel: 'After image edit' })
    }
  }

  useEffect(() => {
    lastContentRef.current = content || ''
  }, [pageId, syncVersion, externalContentVersion]) // eslint-disable-line react-hooks/exhaustive-deps

  // Clean up notes saved with an accidental whole-document ```markdown fence
  // without mutating CRLF-only documents on mount.
  useEffect(() => {
    if (fenceCleanupPageRef.current === pageId) return
    fenceCleanupPageRef.current = pageId
    const current = liveContent()
    const unwrapped = unwrapWholeDocumentMarkdownFence(current.replace(/\r\n?/g, '\n'))
    if (unwrapped !== null && unwrapped !== current) {
      persist(unwrapped, { snapshotLabel: 'Removed Markdown code fence' })
    }
  }, [pageId]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.focus()
    }
  }, [pageId])

  useEffect(() => {
    return () => {
      escapeUnregisterRef.current?.()
      escapeUnregisterRef.current = null
      breakPageHistoryGroup(pageId)
      if (idleTimerRef.current) {
        clearTimeout(idleTimerRef.current)
        idleTimerRef.current = null
        if (useStore.getState().pages.some((p) => p.id === pageId)) {
          useStore.getState().savePageSnapshot(pageId, { source: 'auto', label: 'Auto save' })
        }
      }
      setSelectedWordCount(0)
      setSelectedCharacterCount(0)
    }
  }, [pageId, setSelectedWordCount, setSelectedCharacterCount])

  return (
    <>
      {images.length > 0 && (
        <div
          data-export-hide="true"
          className="mb-5 flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-2 dark:border-zinc-800 dark:bg-zinc-900/60"
        >
          <span className="px-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {t('image.embeddedList')}
          </span>
          {images.map((img, index) => (
            <button
              key={`${img.start}-${index}`}
              type="button"
              aria-label={`${t('image.edit')}${img.alt ? `: ${img.alt}` : ''}`}
              title={`${t('image.edit')}${img.alt ? `: ${img.alt}` : ''}`}
              onClick={() => setEditingImage(img)}
              className="group relative h-16 w-16 overflow-hidden rounded-lg border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-800"
            >
              <img src={img.src} alt={img.alt} className="h-full w-full object-cover" />
              <span className="absolute inset-0 flex items-center justify-center bg-black/25 text-white transition group-hover:bg-black/45 group-hover:text-white group-focus-visible:bg-black/45 group-focus-visible:text-white sm:bg-black/0 sm:text-transparent">
                <Pencil size={15} />
              </span>
            </button>
          ))}
        </div>
      )}
      <div className="relative">
        <pre
          aria-hidden="true"
          data-testid="markdown-highlight"
          className="editor-source markdown-highlight pointer-events-none relative z-0 m-0 min-h-[60vh] w-full select-none whitespace-pre-wrap break-words p-0 text-zinc-800 dark:text-zinc-200"
        >
          {highlightTokens.length > 0 ? (
            highlightTokens.map((token, index) => (
              <span key={index} className={token.className || undefined}>
                {token.text}
              </span>
            ))
          ) : (
            <span className="text-zinc-400 dark:text-zinc-500">
              {t('editor.placeholderMarkdown')}
            </span>
          )}
          {safeContent.endsWith('\n') ? <br /> : null}
        </pre>
        <textarea
          ref={textareaRef}
          data-testid="markdown-source"
          value={safeContent}
          title={t('editor.editorSourceTitle')}
          onChange={handleChange}
          onPaste={handlePaste}
          onDrop={handleDrop}
          onKeyDown={handleKeyDown}
          onSelect={(e) => reportSelection(e.currentTarget)}
          onBlur={() => {
            escapeUnregisterRef.current?.()
            escapeUnregisterRef.current = null
            tabEscapeRef.current = false
            setSelectedWordCount(0)
            setSelectedCharacterCount(0)
          }}
          onFocus={() => {
            escapeUnregisterRef.current?.()
            escapeUnregisterRef.current = registerEscape(() => {
              tabEscapeRef.current = true
            })
            hideSidebarIfFullWidth()
          }}
          spellCheck={spellcheck}
          className="editor-source markdown-source-input absolute inset-0 z-10 block h-full w-full resize-none overflow-hidden border-none bg-transparent p-0 focus:outline-none focus:ring-0"
        />
      </div>
      {showFixedToolbar && <MarkdownToolbar state={formatState} onCommand={runCommand} />}
      {linkDialog && (
        <LinkDialog
          markdown={{
            selected: linkDialog.selected,
            start: linkDialog.start,
            end: linkDialog.end,
            href: linkDialog.href,
            existing: linkDialog.existing,
            onApply: handleLinkApply,
            onRemove: handleLinkRemove,
          }}
          onClose={() => setLinkDialog(null)}
        />
      )}
      {editingImage && (
        <ImageEditorDialog
          key={`${editingImage.start}-${editingImage.end}`}
          src={editingImage.src}
          alt={editingImage.alt}
          onClose={() => setEditingImage(null)}
          onApply={handleApplyImageEdit}
          onRemove={handleRemoveImageEdit}
        />
      )}
    </>
  )
}

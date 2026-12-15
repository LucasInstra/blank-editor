import { useEffect, useMemo, useRef, useState } from 'react'
import { Pencil } from 'lucide-react'
import { useStore } from '../../store/useStore'
import {
  countWordsFromPlainText,
  htmlHasRichFormatting,
  htmlToMarkdown,
  titleFromMarkdown,
} from '../../lib/markdown'
import {
  compressImageFileToDataUrl,
  imageFilesFromDataTransfer,
  markdownImageSnippet,
} from '../../lib/imageCompress'
import { LARGE_EDIT_CHARS, SNAPSHOT_IDLE_MS } from '../../lib/pageHistory'
import { getPlainTextStats } from '../../lib/wordStats'
import { registerEscape } from '../../lib/escapeStack'
import {
  findMarkdownImages,
  removeMarkdownImage,
  replaceMarkdownImage,
} from '../../lib/markdownImages'
import ImageEditorDialog from './ImageEditorDialog'

export default function MarkdownEditor({ pageId, content }) {
  const spellcheck = useStore((s) => s.spellcheck)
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
  const images = useMemo(() => findMarkdownImages(content || ''), [content])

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
        const alt = (file.name || 'image').replace(/\.[^.]+$/, '')
        parts.push(markdownImageSnippet(src, alt))
      } catch (err) {
        console.error('Image insert failed', err)
      }
    }
    if (parts.length) insertAtCursor(parts.join('\n\n'), 'After image')
  }

  const handleChange = (e) => {
    setSelectedWordCount(0)
    setSelectedCharacterCount(0)
    persist(e.target.value)
  }

  const reportSelection = (el) => {
    if (!el) return
    const { selectionStart, selectionEnd, value } = el
    if (selectionStart === selectionEnd) {
      setSelectedWordCount(0)
      setSelectedCharacterCount(0)
      return
    }
    const selectedText = value.slice(selectionStart, selectionEnd)
    setSelectedWordCount(countWordsFromPlainText(selectedText))
    setSelectedCharacterCount(getPlainTextStats(selectedText).characterCount)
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
        const selStart = current.lastIndexOf('\n', start - 1) + 1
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
        persist(next)
        requestAnimationFrame(() => {
          el.selectionStart = selStart
          el.selectionEnd = selStart + nextBlock.length
        })
        return
      }
      if (e.shiftKey) {
        const lineStart = current.lastIndexOf('\n', start - 1) + 1
        if (current.slice(lineStart, lineStart + 2) !== '  ') return
        e.preventDefault()
        const next = current.slice(0, lineStart) + current.slice(lineStart + 2)
        persist(next)
        requestAnimationFrame(() => {
          el.selectionStart = el.selectionEnd = Math.max(lineStart, start - 2)
        })
        return
      }
      e.preventDefault()
      const next = current.slice(0, start) + '  ' + current.slice(end)
      persist(next)
      requestAnimationFrame(() => {
        el.selectionStart = el.selectionEnd = start + 2
      })
      return
    }
    tabEscapeRef.current = false
    if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return
    if (e.shiftKey) {
      if (redoModeSwitch()) e.preventDefault()
      return
    }
    if (useStore.getState().modeSwitchPending && undoModeSwitch()) {
      e.preventDefault()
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
      md = plain.replace(/\r\n?/g, '\n')
    } else if (html.trim()) {
      md = htmlToMarkdown(html)
    }
    if (!md) return
    e.preventDefault()
    const el = e.target
    const current = el.value ?? liveContent()
    const start = el.selectionStart
    const end = el.selectionEnd
    const next = current.slice(0, start) + md + current.slice(end)
    persist(next, md.length >= LARGE_EDIT_CHARS ? { snapshotLabel: 'After paste' } : undefined)
    requestAnimationFrame(() => {
      const pos = start + md.length
      el.selectionStart = el.selectionEnd = pos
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

  const handleApplyImageEdit = (dataUrl) => {
    const target = editingImage
    setEditingImage(null)
    if (!target || !dataUrl) return
    const current = liveContent()
    const match = resolveImageTarget(current, target)
    if (!match) return
    const next = replaceMarkdownImage(current, match, dataUrl, target.alt)
    if (next !== current) persist(next, { snapshotLabel: 'After image edit' })
  }

  const handleRemoveImageEdit = () => {
    const target = editingImage
    setEditingImage(null)
    if (!target) return
    const current = liveContent()
    const match = resolveImageTarget(current, target)
    if (!match) return
    const next = removeMarkdownImage(current, match)
    if (next !== current) persist(next, { snapshotLabel: 'After image edit' })
  }

  useEffect(() => {
    lastContentRef.current = content || ''
  }, [pageId]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      textareaRef.current.style.height = textareaRef.current.scrollHeight + 'px'
    }
  }, [content])

  useEffect(() => {
    textareaRef.current?.focus()
  }, [pageId])

  useEffect(() => {
    return () => {
      escapeUnregisterRef.current?.()
      escapeUnregisterRef.current = null
      if (idleTimerRef.current) {
        // Flush a pending auto snapshot when switching pages or leaving the editor.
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
            Images
          </span>
          {images.map((img, index) => (
            <button
              key={`${img.start}-${index}`}
              type="button"
              aria-label={`Edit image${img.alt ? `: ${img.alt}` : ''}`}
              title={`Edit image${img.alt ? `: ${img.alt}` : ''}`}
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
      <textarea
        ref={textareaRef}
        value={content}
        title="Tab indents; press Esc then Tab to move focus"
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
        placeholder="Start writing..."
        spellCheck={spellcheck}
        className="editor-source min-h-[60vh] w-full resize-none border-none bg-transparent p-0 text-zinc-800 caret-blue-500 placeholder:text-zinc-300 focus:outline-none focus:ring-0 dark:text-zinc-200 dark:placeholder:text-zinc-600"
      />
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

import { useEffect, useRef } from 'react'
import { useStore } from '../../store/useStore'
import {
  countWordsFromPlainText,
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

export default function MarkdownEditor({ pageId, content, isCustomTitle }) {
  const updatePage = useStore((s) => s.updatePage)
  const savePageSnapshot = useStore((s) => s.savePageSnapshot)
  const undoModeSwitch = useStore((s) => s.undoModeSwitch)
  const redoModeSwitch = useStore((s) => s.redoModeSwitch)
  const hideSidebarIfFullWidth = useStore((s) => s.hideSidebarIfFullWidth)
  const spellcheck = useStore((s) => s.spellcheck)
  const setSelectedWordCount = useStore((s) => s.setSelectedWordCount)
  const setSelectedCharacterCount = useStore((s) => s.setSelectedCharacterCount)
  const textareaRef = useRef(null)
  const idleTimerRef = useRef(null)
  const lastContentRef = useRef(content || '')
  const tabEscapeRef = useRef(false)

  const persist = (newContent, { snapshotLabel } = {}) => {
    const updates = { content: newContent }
    if (!isCustomTitle) {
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
    const start = el?.selectionStart ?? content.length
    const end = el?.selectionEnd ?? content.length
    const before = content.slice(0, start)
    const after = content.slice(end)
    const needsLead = before.length > 0 && !/\n\n$/.test(before)
    const needsTrail = after.length > 0 && !/^\n\n/.test(after)
    const block =
      (needsLead ? '\n\n' : '') + snippet + (needsTrail ? '\n\n' : '')
    const next = before + block + after
    persist(next, { snapshotLabel })
    requestAnimationFrame(() => {
      if (!el) return
      const pos = before.length + block.length
      el.selectionStart = el.selectionEnd = pos
      el.focus()
    })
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
      const el = e.currentTarget
      const start = el.selectionStart
      const end = el.selectionEnd
      if (start !== end) {
        // Indent/outdent every line touched by the selection instead of replacing it.
        e.preventDefault()
        const selStart = content.lastIndexOf('\n', start - 1) + 1
        const nextBreak = content.indexOf('\n', end)
        const selEnd = nextBreak === -1 ? content.length : nextBreak
        const block = content.slice(selStart, selEnd)
        const lines = block
          .split('\n')
          .map((line) =>
            e.shiftKey ? (line.startsWith('  ') ? line.slice(2) : line) : `  ${line}`
          )
        const nextBlock = lines.join('\n')
        const next = content.slice(0, selStart) + nextBlock + content.slice(selEnd)
        persist(next)
        requestAnimationFrame(() => {
          el.selectionStart = selStart
          el.selectionEnd = selStart + nextBlock.length
        })
        return
      }
      if (e.shiftKey) {
        const lineStart = content.lastIndexOf('\n', start - 1) + 1
        if (content.slice(lineStart, lineStart + 2) !== '  ') return
        e.preventDefault()
        const next = content.slice(0, lineStart) + content.slice(lineStart + 2)
        persist(next)
        requestAnimationFrame(() => {
          el.selectionStart = el.selectionEnd = Math.max(lineStart, start - 2)
        })
        return
      }
      if (tabEscapeRef.current) {
        tabEscapeRef.current = false
        return
      }
      e.preventDefault()
      const next = content.slice(0, start) + '  ' + content.slice(end)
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
      void (async () => {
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
      })()
      return
    }

    const html = e.clipboardData?.getData('text/html')
    if (!html || !html.trim()) return
    const md = htmlToMarkdown(html)
    if (!md) return
    e.preventDefault()
    const el = e.target
    const start = el.selectionStart
    const end = el.selectionEnd
    const next = content.slice(0, start) + md + content.slice(end)
    persist(next, md.length >= LARGE_EDIT_CHARS ? { snapshotLabel: 'After paste' } : undefined)
    requestAnimationFrame(() => {
      const pos = start + md.length
      el.selectionStart = el.selectionEnd = pos
    })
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
    <textarea
      ref={textareaRef}
      value={content}
      title="Tab indents; press Esc then Tab to move focus"
      onChange={handleChange}
      onPaste={handlePaste}
      onKeyDown={handleKeyDown}
      onSelect={(e) => reportSelection(e.currentTarget)}
      onBlur={() => {
        setSelectedWordCount(0)
        setSelectedCharacterCount(0)
      }}
      onFocus={hideSidebarIfFullWidth}
      placeholder="Start writing..."
      spellCheck={spellcheck}
      className="editor-source min-h-[60vh] w-full resize-none border-none bg-transparent p-0 text-zinc-800 caret-blue-500 placeholder:text-zinc-300 focus:outline-none focus:ring-0 dark:text-zinc-200 dark:placeholder:text-zinc-600"
    />
  )
}

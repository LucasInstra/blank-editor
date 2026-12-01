import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useEditor, EditorContent } from '@tiptap/react'
import { useStore } from '../../store/useStore'
import { editorExtensions } from './extensions'
import { countWordsFromPlainText, titleFromMarkdown } from '../../lib/markdown'
import { LARGE_EDIT_CHARS, SNAPSHOT_IDLE_MS } from '../../lib/pageHistory'
import { filterSlashCommands, getSlashState } from '../../lib/slashCommands'
import FixedToolbar from './FixedToolbar'
import BubbleToolbar from './BubbleToolbar'
import SlashMenu from './SlashMenu'

export default function RichTextEditor({ pageId, content, isCustomTitle }) {
  const updatePage = useStore((s) => s.updatePage)
  const savePageSnapshot = useStore((s) => s.savePageSnapshot)
  const showFixedToolbar = useStore((s) => s.showFixedToolbar)
  const showBubbleToolbar = useStore((s) => s.showBubbleToolbar)
  const hideSidebarIfFullWidth = useStore((s) => s.hideSidebarIfFullWidth)
  const externalContentVersion = useStore((s) => s.externalContentVersion)
  const spellcheck = useStore((s) => s.spellcheck)
  const setSelectedWordCount = useStore((s) => s.setSelectedWordCount)
  const isCustomTitleRef = useRef(isCustomTitle)
  const pageIdRef = useRef(pageId)
  const applyingExternalContent = useRef(false)
  const lastMarkdownRef = useRef(content || '')
  const idleTimerRef = useRef(null)
  const dismissedSlashRef = useRef(null)
  const [slash, setSlash] = useState(null)

  useEffect(() => {
    isCustomTitleRef.current = isCustomTitle
  }, [isCustomTitle])

  useEffect(() => {
    pageIdRef.current = pageId
  }, [pageId])

  const editor = useEditor({
    extensions: editorExtensions,
    content: content || '',
    contentType: 'markdown',
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class:
          'prose-editor w-full min-h-[60vh] text-zinc-800 dark:text-zinc-200 focus:outline-none',
      },
    },
  })

  useEffect(() => {
    if (!editor) return

    const persistMarkdown = () => {
      if (applyingExternalContent.current) return
      const markdown = editor.getMarkdown()
      const id = pageIdRef.current
      const page = useStore.getState().pages.find((p) => p.id === id)
      if (page?.content === markdown) return

      const prev = lastMarkdownRef.current
      const delta = Math.abs(markdown.length - prev.length)
      lastMarkdownRef.current = markdown

      const updates = { content: markdown }
      if (!isCustomTitleRef.current) {
        updates.title = titleFromMarkdown(markdown)
      }
      updatePage(id, updates)

      if (delta >= LARGE_EDIT_CHARS) {
        savePageSnapshot(id, { source: 'auto', label: 'After large edit' })
      }

      if (idleTimerRef.current) clearTimeout(idleTimerRef.current)
      idleTimerRef.current = setTimeout(() => {
        const current = useStore.getState().pages.find((p) => p.id === id)
        if (!current) return
        savePageSnapshot(id, { source: 'auto', label: 'Auto save' })
      }, SNAPSHOT_IDLE_MS)
    }

    editor.on('update', persistMarkdown)
    return () => {
      editor.off('update', persistMarkdown)
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current)
    }
  }, [editor, updatePage, savePageSnapshot])

  useEffect(() => {
    if (!editor) return
    const onFocus = () => {
      hideSidebarIfFullWidth()
    }
    editor.on('focus', onFocus)
    return () => {
      editor.off('focus', onFocus)
    }
  }, [editor, hideSidebarIfFullWidth])

  // Spellcheck preference
  useEffect(() => {
    if (!editor) return
    const dom = editor.view.dom
    dom.setAttribute('spellcheck', spellcheck ? 'true' : 'false')
  }, [editor, spellcheck])

  // Selected words count for the counter ("3 / 120 words")
  useEffect(() => {
    if (!editor) return
    const reportSelection = () => {
      const { from, to, empty } = editor.state.selection
      if (empty) {
        setSelectedWordCount(0)
        return
      }
      const text = editor.state.doc.textBetween(from, to, ' ')
      setSelectedWordCount(countWordsFromPlainText(text))
    }
    const clearSelection = () => setSelectedWordCount(0)
    editor.on('selectionUpdate', reportSelection)
    editor.on('blur', clearSelection)
    return () => {
      editor.off('selectionUpdate', reportSelection)
      editor.off('blur', clearSelection)
      clearSelection()
    }
  }, [editor, setSelectedWordCount])

  // Slash command detection
  useEffect(() => {
    if (!editor) return
    const syncSlash = () => {
      const info = getSlashState(editor.state)
      const key = info ? `${info.from}:${info.to}:${info.query}` : null
      if (!info || key === dismissedSlashRef.current) {
        setSlash((prev) => (prev === null ? prev : null))
        return
      }
      setSlash((prev) => {
        if (
          prev &&
          prev.from === info.from &&
          prev.to === info.to &&
          prev.query === info.query
        ) {
          return prev
        }
        return { ...info, index: 0 }
      })
    }
    const onBlur = () => setSlash(null)
    editor.on('transaction', syncSlash)
    editor.on('blur', onBlur)
    return () => {
      editor.off('transaction', syncSlash)
      editor.off('blur', onBlur)
    }
  }, [editor])

  const slashQuery = slash?.query ?? ''
  const slashResults = useMemo(
    () => (slash ? filterSlashCommands(slashQuery) : []),
    [slash, slashQuery]
  )

  const runSlashCommand = useCallback(
    (command) => {
      if (!editor) return
      const info = getSlashState(editor.state)
      if (!info) {
        setSlash(null)
        return
      }
      dismissedSlashRef.current = null
      editor.chain().focus().deleteRange({ from: info.from, to: info.to }).run()
      const chain = editor.chain().focus()
      switch (command.id) {
        case 'heading1':
          chain.toggleHeading({ level: 1 }).run()
          break
        case 'heading2':
          chain.toggleHeading({ level: 2 }).run()
          break
        case 'heading3':
          chain.toggleHeading({ level: 3 }).run()
          break
        case 'bulletList':
          chain.toggleBulletList().run()
          break
        case 'orderedList':
          chain.toggleOrderedList().run()
          break
        case 'taskList':
          chain.toggleTaskList().run()
          break
        case 'blockquote':
          chain.toggleBlockquote().run()
          break
        case 'codeBlock':
          chain.toggleCodeBlock().run()
          break
        case 'horizontalRule':
          chain.setHorizontalRule().run()
          break
        case 'table':
          chain.insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
          break
        default:
          break
      }
      setSlash(null)
    },
    [editor]
  )

  const handleSlashHover = useCallback((index) => {
    setSlash((prev) => (prev ? { ...prev, index } : prev))
  }, [])

  // Slash menu keyboard navigation (captured before the editor handles keys)
  useEffect(() => {
    if (!editor || !slash) return
    const dom = editor.view.dom
    const count = slashResults.length
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        dismissedSlashRef.current = `${slash.from}:${slash.to}:${slash.query}`
        setSlash(null)
        return
      }
      if (count === 0) return
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        e.stopPropagation()
        setSlash((prev) =>
          prev ? { ...prev, index: (prev.index + 1) % count } : prev
        )
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        e.stopPropagation()
        setSlash((prev) =>
          prev ? { ...prev, index: (prev.index - 1 + count) % count } : prev
        )
        return
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault()
        e.stopPropagation()
        const command = slashResults[Math.min(slash.index, count - 1)]
        if (command) runSlashCommand(command)
      }
    }
    dom.addEventListener('keydown', onKeyDown, true)
    return () => dom.removeEventListener('keydown', onKeyDown, true)
  }, [editor, slash, slashResults, runSlashCommand])

  useEffect(() => {
    if (!editor) return
    const current = editor.getMarkdown()
    const next = content || ''
    if (next === current) return
    applyingExternalContent.current = true
    lastMarkdownRef.current = next
    editor.commands.setContent(next, { contentType: 'markdown' })
    queueMicrotask(() => {
      applyingExternalContent.current = false
    })
  }, [pageId, editor, externalContentVersion]) // eslint-disable-line react-hooks/exhaustive-deps -- external restores + page change

  useEffect(() => {
    lastMarkdownRef.current = content || ''
  }, [pageId]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!editor) return
    const frame = requestAnimationFrame(() => {
      editor.commands.focus('end')
    })
    return () => cancelAnimationFrame(frame)
  }, [pageId, editor])

  if (!editor) return null

  return (
    <div className="relative">
      {showFixedToolbar && <FixedToolbar editor={editor} />}
      {showBubbleToolbar && <BubbleToolbar editor={editor} />}
      <EditorContent editor={editor} />
      <SlashMenu
        editor={editor}
        slash={slash}
        results={slashResults}
        onHover={handleSlashHover}
        onSelect={runSlashCommand}
      />
    </div>
  )
}

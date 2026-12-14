import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useEditor, EditorContent } from '@tiptap/react'
import { useStore } from '../../store/useStore'
import { editorExtensions } from './extensions'
import { countWordsFromPlainText, titleFromMarkdown } from '../../lib/markdown'
import { getPlainTextStats } from '../../lib/wordStats'
import { LARGE_EDIT_CHARS, SNAPSHOT_IDLE_MS } from '../../lib/pageHistory'
import { filterSlashCommands, getSlashState } from '../../lib/slashCommands'
import { getEmojiResults, getEmojiTriggerState, pushRecentEmoji } from '../../lib/emoji'
import { registerEscape } from '../../lib/escapeStack'
import FixedToolbar from './FixedToolbar'
import SlashMenu from './SlashMenu'
import EmojiPicker from './EmojiPicker'
import LinkDialog from './LinkDialog'

const SLASH_HINT_KEY = 'blank-editor-slash-hint'

export default function RichTextEditor({ pageId, content, isCustomTitle, syncVersion = 0 }) {
  const updatePage = useStore((s) => s.updatePage)
  const savePageSnapshot = useStore((s) => s.savePageSnapshot)
  const showFixedToolbar = useStore((s) => s.showFixedToolbar)
  const hideSidebarIfFullWidth = useStore((s) => s.hideSidebarIfFullWidth)
  const externalContentVersion = useStore((s) => s.externalContentVersion)
  const spellcheck = useStore((s) => s.spellcheck)
  const setSelectedWordCount = useStore((s) => s.setSelectedWordCount)
  const setSelectedCharacterCount = useStore((s) => s.setSelectedCharacterCount)
  const isCustomTitleRef = useRef(isCustomTitle)
  const pageIdRef = useRef(pageId)
  const applyingExternalContent = useRef(false)
  const lastMarkdownRef = useRef(content || '')
  const idleTimerRef = useRef(null)
  const dismissedSlashRef = useRef(null)
  const dismissedEmojiRef = useRef(null)
  const [slash, setSlash] = useState(null)
  const [emoji, setEmoji] = useState(null)
  const [linkOpen, setLinkOpen] = useState(false)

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
          'prose-editor w-full min-h-[60vh] text-zinc-800 dark:text-zinc-200 caret-blue-500 focus:outline-none',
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
        idleTimerRef.current = null
        const current = useStore.getState().pages.find((p) => p.id === id)
        if (!current) return
        savePageSnapshot(id, { source: 'auto', label: 'Auto save' })
      }, SNAPSHOT_IDLE_MS)
    }

    editor.on('update', persistMarkdown)
    return () => {
      editor.off('update', persistMarkdown)
      if (idleTimerRef.current) {
        // Flush a pending auto snapshot when switching pages or leaving the editor.
        clearTimeout(idleTimerRef.current)
        idleTimerRef.current = null
        const id = pageIdRef.current
        if (useStore.getState().pages.some((p) => p.id === id)) {
          useStore.getState().savePageSnapshot(id, { source: 'auto', label: 'Auto save' })
        }
      }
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

  // Open the link dialog from toolbars or Mod-Shift-U
  useEffect(() => {
    const onEditLink = () => setLinkOpen(true)
    window.addEventListener('blank:edit-link', onEditLink)
    return () => window.removeEventListener('blank:edit-link', onEditLink)
  }, [])

  // Spellcheck preference
  useEffect(() => {
    if (!editor) return
    const dom = editor.view.dom
    dom.setAttribute('spellcheck', spellcheck ? 'true' : 'false')
  }, [editor, spellcheck])

  // Selected words/characters count for the counter ("3 / 120 words")
  useEffect(() => {
    if (!editor) return
    const reportSelection = () => {
      const { from, to, empty } = editor.state.selection
      if (empty) {
        setSelectedWordCount(0)
        setSelectedCharacterCount(0)
        return
      }
      const text = editor.state.doc.textBetween(from, to, ' ')
      setSelectedWordCount(countWordsFromPlainText(text))
      setSelectedCharacterCount(getPlainTextStats(text).characterCount)
    }
    const clearSelection = () => {
      setSelectedWordCount(0)
      setSelectedCharacterCount(0)
    }
    editor.on('selectionUpdate', reportSelection)
    editor.on('blur', clearSelection)
    return () => {
      editor.off('selectionUpdate', reportSelection)
      editor.off('blur', clearSelection)
      clearSelection()
    }
  }, [editor, setSelectedWordCount, setSelectedCharacterCount])

  // Slash command and emoji trigger detection
  useEffect(() => {
    if (!editor) return
    const syncMenus = () => {
      const emojiInfo = getEmojiTriggerState(editor.state)
      if (emojiInfo) {
        setSlash((prev) => (prev === null ? prev : null))
        const key = `${emojiInfo.from}:${emojiInfo.to}:${emojiInfo.query}`
        if (key === dismissedEmojiRef.current) {
          setEmoji((prev) => (prev === null ? prev : null))
          return
        }
        setEmoji((prev) => {
          if (
            prev &&
            prev.from === emojiInfo.from &&
            prev.to === emojiInfo.to &&
            prev.query === emojiInfo.query
          ) {
            return prev
          }
          return { ...emojiInfo, index: 0 }
        })
        return
      }
      setEmoji((prev) => (prev === null ? prev : null))

      const info = getSlashState(editor.state)
      const key = info ? `${info.from}:${info.to}:${info.query}` : null
      if (!info || key === dismissedSlashRef.current) {
        setSlash((prev) => (prev === null ? prev : null))
        return
      }
      try {
        window.localStorage.setItem(SLASH_HINT_KEY, '1')
      } catch {
        // ignore storage failures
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
    const onBlur = () => {
      setSlash(null)
      setEmoji(null)
    }
    editor.on('transaction', syncMenus)
    editor.on('blur', onBlur)
    return () => {
      editor.off('transaction', syncMenus)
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
        case 'blockquote':
          chain.toggleBlockquote().run()
          break
        case 'horizontalRule':
          chain.setHorizontalRule().run()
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

  const insertEmoji = useCallback(
    (item) => {
      if (!editor || !emoji) return
      const info = getEmojiTriggerState(editor.state) || emoji
      dismissedEmojiRef.current = null
      editor
        .chain()
        .focus()
        .insertContentAt({ from: info.from, to: info.to }, item.emoji)
        .run()
      pushRecentEmoji(item.emoji)
      setEmoji(null)
    },
    [editor, emoji]
  )

  const handleEmojiHover = useCallback((index) => {
    setEmoji((prev) => (prev ? { ...prev, index } : prev))
  }, [])

  // The open popups join the Escape stack above focus mode and any side panel.
  useEffect(() => {
    if (!editor || !slash) return undefined
    return registerEscape(() => {
      dismissedSlashRef.current = `${slash.from}:${slash.to}:${slash.query}`
      setSlash(null)
    })
  }, [editor, slash])

  useEffect(() => {
    if (!editor || !emoji) return undefined
    return registerEscape(() => {
      dismissedEmojiRef.current = `${emoji.from}:${emoji.to}:${emoji.query}`
      setEmoji(null)
    })
  }, [editor, emoji])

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

  // Emoji picker keyboard navigation
  useEffect(() => {
    if (!editor || !emoji) return
    const dom = editor.view.dom
    const onKeyDown = (e) => {
      const results = getEmojiResults(emoji.query)
      const count = results.length
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        dismissedEmojiRef.current = `${emoji.from}:${emoji.to}:${emoji.query}`
        setEmoji(null)
        return
      }
      if (count === 0) return
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        e.stopPropagation()
        setEmoji((prev) => (prev ? { ...prev, index: (prev.index + 1) % count } : prev))
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        e.stopPropagation()
        setEmoji((prev) =>
          prev ? { ...prev, index: (prev.index - 1 + count) % count } : prev
        )
        return
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault()
        e.stopPropagation()
        insertEmoji(results[Math.min(emoji.index, count - 1)])
      }
    }
    dom.addEventListener('keydown', onKeyDown, true)
    return () => dom.removeEventListener('keydown', onKeyDown, true)
  }, [editor, emoji, insertEmoji])

  useEffect(() => {
    if (!editor) return
    const current = editor.getMarkdown()
    const next = content || ''
    if (next === current) return
    applyingExternalContent.current = true
    lastMarkdownRef.current = next
    // Sync external content (page change, restore, cross-tab) without emitting an
    // update or pushing a history entry, otherwise Mod-Z would swallow mode undo.
    editor
      .chain()
      .setMeta('addToHistory', false)
      .setContent(next, { contentType: 'markdown', emitUpdate: false })
      .run()
    queueMicrotask(() => {
      applyingExternalContent.current = false
    })
  }, [pageId, editor, externalContentVersion, syncVersion]) // eslint-disable-line react-hooks/exhaustive-deps -- external restores, cross-tab sync + page change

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
      <EditorContent editor={editor} />
      <SlashMenu
        editor={editor}
        slash={slash}
        results={slashResults}
        onHover={handleSlashHover}
        onSelect={runSlashCommand}
      />
      {emoji && (
        <EmojiPicker
          editor={editor}
          emojiState={emoji}
          onHover={handleEmojiHover}
          onSelect={insertEmoji}
        />
      )}
      {linkOpen && <LinkDialog editor={editor} onClose={() => setLinkOpen(false)} />}
    </div>
  )
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useEditor, EditorContent } from '@tiptap/react'
import { useStore } from '../../store/useStore'
import { editorExtensions } from './extensions'
import { titleFromMarkdown } from '../../lib/markdown'
import { getPlainTextStats } from '../../lib/wordStats'
import { LARGE_EDIT_CHARS, SNAPSHOT_IDLE_MS } from '../../lib/pageHistory'
import { filterSlashCommands, getSlashState } from '../../lib/slashCommands'
import { getEmojiResults, getEmojiTriggerState, pushRecentEmoji } from '../../lib/emoji'
import { registerEscape } from '../../lib/escapeStack'
import {
  breakPageHistoryGroup,
  recordPageHistory,
  redoPageHistory,
  undoPageHistory,
} from '../../lib/pageUndoHistory'
import FixedToolbar from './FixedToolbar'
import SlashMenu from './SlashMenu'
import EmojiPicker from './EmojiPicker'
import LinkDialog from './LinkDialog'
import ImageEditorDialog from './ImageEditorDialog'
import ImageContextToolbar from './ImageContextToolbar'
import { applyEditorImageOffsets } from '../../lib/imageOffset'

const SLASH_HINT_KEY = 'blank-editor-slash-hint'
const EMOJI_COLS = 8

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
  const historyHandlerRef = useRef(null)
  const [slash, setSlash] = useState(null)
  const [emoji, setEmoji] = useState(null)
  const [linkOpen, setLinkOpen] = useState(false)
  const [imageEdit, setImageEdit] = useState(null)
  const [imageSelection, setImageSelection] = useState(null)
  const [imagePointerY, setImagePointerY] = useState(null)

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
          'prose-editor w-full min-w-0 max-w-full min-h-[60vh] text-zinc-800 dark:text-zinc-200 caret-blue-500 focus:outline-none [overflow-wrap:anywhere] [&_.tableWrapper]:max-w-full [&_.tableWrapper]:overflow-x-auto [&_.tableWrapper]:overscroll-x-contain',
      },
      handleKeyDown: (_view, event) => {
        if (historyHandlerRef.current && historyHandlerRef.current(event)) return true
        return false
      },
    },
  })

  useEffect(() => {
    if (!editor) return

    const updateStoreForMarkdown = (markdown, prev) => {
      const id = pageIdRef.current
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

    const persistMarkdown = (payload) => {
      if (applyingExternalContent.current) return
      const markdown = editor.getMarkdown()
      const id = pageIdRef.current
      const page = useStore.getState().pages.find((p) => p.id === id)
      if (page?.content === markdown) return

      const prev = lastMarkdownRef.current
      if (prev !== markdown) {
        const transaction = payload?.transaction
        const beforeSelection = transaction?.before?.selection || editor.state.selection
        const uiEvent = transaction?.getMeta?.('uiEvent')
        const pasteLike = Boolean(
          transaction?.getMeta?.('paste') ||
            transaction?.getMeta?.('drop') ||
            uiEvent === 'paste' ||
            uiEvent === 'drop'
        )
        const steps = transaction?.steps || []
        const singleReplace =
          steps.length === 1 &&
          Boolean(steps[0]?.slice) &&
          typeof steps[0]?.from === 'number'
        const insertedSize = singleReplace ? (steps[0]?.slice?.content?.size ?? Infinity) : Infinity
        const isTyping =
          !pasteLike &&
          (uiEvent === 'input' || (uiEvent == null && singleReplace && insertedSize <= 2))
        recordPageHistory(
          id,
          {
            markdown: prev,
            richSelection: { from: beforeSelection.from, to: beforeSelection.to },
          },
          { coalesce: isTyping }
        )
      }
      updateStoreForMarkdown(markdown, prev)
    }

    const applyHistoryEntry = (entry) => {
      if (!entry) return false
      const id = pageIdRef.current
      const page = useStore.getState().pages.find((p) => p.id === id)
      if (!page) return false
      const markdown = entry.markdown ?? ''
      const prev = lastMarkdownRef.current
      applyingExternalContent.current = true
      try {
        editor
          .chain()
          .setMeta('addToHistory', false)
          .setContent(markdown, { contentType: 'markdown', emitUpdate: false })
          .run()
        updateStoreForMarkdown(markdown, prev)
        const size = editor.state.doc.content.size
        const saved = entry.richSelection
        if (saved && typeof saved.from === 'number') {
          const from = Math.max(0, Math.min(size, saved.from))
          const to = Math.max(from, Math.min(size, saved.to ?? from))
          editor.chain().setMeta('addToHistory', false).setTextSelection({ from, to }).run()
        } else {
          editor.commands.focus('end')
        }
      } finally {
        applyingExternalContent.current = false
      }
      return true
    }

    const currentHistorySnapshot = () => ({
      markdown: editor.getMarkdown(),
      richSelection: {
        from: editor.state.selection.from,
        to: editor.state.selection.to,
      },
    })

    const handleHistoryKey = (event) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return false
      const key = event.key.toLowerCase()
      const isUndo = key === 'z' && !event.shiftKey
      const isRedo = (key === 'z' && event.shiftKey) || (key === 'y' && !event.shiftKey)
      if (!isUndo && !isRedo) return false
      event.preventDefault()
      const id = pageIdRef.current
      const state = useStore.getState()
      if (isUndo) {
        if (
          state.modeSwitchPending &&
          state.modeSwitchPendingPageId === state.activePageId &&
          state.undoModeSwitch()
        ) {
          return true
        }
        const entry = undoPageHistory(id, currentHistorySnapshot())
        if (entry) {
          applyHistoryEntry(entry)
          return true
        }
        state.undoModeSwitch()
        return true
      }
      const entry = redoPageHistory(id, currentHistorySnapshot())
      if (entry) {
        applyHistoryEntry(entry)
        return true
      }
      state.redoModeSwitch()
      return true
    }
    historyHandlerRef.current = handleHistoryKey

    editor.on('update', persistMarkdown)
    return () => {
      historyHandlerRef.current = null
      breakPageHistoryGroup(pageIdRef.current)
      editor.off('update', persistMarkdown)
      if (idleTimerRef.current) {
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

  const openImageEditorFor = useCallback((pos, attrs) => {
    if (!attrs?.src) return
    setImageEdit({ pos, src: attrs.src, alt: attrs.alt || '' })
  }, [])

  const openSelectedImage = useCallback(
    (explicitPos) => {
      if (!editor || editor.isDestroyed) return
      const { selection, doc } = editor.state
      if (typeof explicitPos === 'number') {
        const node = doc.nodeAt(explicitPos)
        if (node?.type?.name === 'image') {
          openImageEditorFor(explicitPos, node.attrs)
          return
        }
      }
      if (selection?.node?.type?.name === 'image') {
        openImageEditorFor(selection.from, selection.node.attrs)
      }
    },
    [editor, openImageEditorFor]
  )

  useEffect(() => {
    const onEditImage = (event) => openSelectedImage(event?.detail?.pos)
    window.addEventListener('blank:edit-image', onEditImage)
    return () => window.removeEventListener('blank:edit-image', onEditImage)
  }, [openSelectedImage])

  // Track the selected image node so the contextual toolbar follows it.
  useEffect(() => {
    if (!editor) return undefined
    const syncImageSelection = () => {
      const selection = editor.state.selection
      if (selection?.node?.type?.name === 'image') {
        setImageSelection((previous) =>
          previous?.pos === selection.from ? previous : { pos: selection.from }
        )
      } else {
        setImageSelection((previous) => (previous ? null : previous))
      }
    }
    const onImageSelect = (event) => {
      const pos = event?.detail?.pos
      if (typeof pos === 'number') {
        setImageSelection({ pos })
      } else {
        syncImageSelection()
      }
    }
    syncImageSelection()
    editor.on('selectionUpdate', syncImageSelection)
    editor.on('transaction', syncImageSelection)
    window.addEventListener('blank:image-select', onImageSelect)
    return () => {
      editor.off('selectionUpdate', syncImageSelection)
      editor.off('transaction', syncImageSelection)
      window.removeEventListener('blank:image-select', onImageSelect)
    }
  }, [editor])

  useEffect(() => {
    if (!imageSelection) return undefined
    const onPointerDown = (event) => {
      const target = event.target
      if (!(target instanceof Element)) return
      if (target.closest('.ProseMirror') || target.closest('[data-image-toolbar]')) return
      setImageSelection(null)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => document.removeEventListener('pointerdown', onPointerDown, true)
  }, [imageSelection])

  // Keep horizontal image offsets laid out across width changes and edits.
  // Only re-scan observed image DOM nodes when the document actually changes.
  useEffect(() => {
    if (!editor) return undefined
    let frame = null
    let observer = null
    const observed = new Set()
    let hasImages = false

    const apply = () => {
      frame = null
      if (!hasImages || editor.isDestroyed) return
      applyEditorImageOffsets(editor)
      window.dispatchEvent(new CustomEvent('blank:image-layout'))
    }

    const scheduleLayout = () => {
      if (!hasImages || frame != null) return
      frame = requestAnimationFrame(apply)
    }

    const syncObservedImages = () => {
      if (editor.isDestroyed) return
      const nextObserved = new Set()
      let foundAny = false
      editor.state.doc.descendants((node, pos) => {
        if (node.type.name !== 'image') return true
        foundAny = true
        if (!observer) return true
        const dom = editor.view.nodeDOM(pos)
        const container = dom?.matches?.('[data-resize-container]')
          ? dom
          : dom?.closest?.('[data-resize-container]') || dom?.querySelector?.('[data-resize-container]')
        const wrapper = container?.querySelector?.('[data-resize-wrapper]')
        if (container) nextObserved.add(container)
        if (wrapper) nextObserved.add(wrapper)
        return true
      })
      hasImages = foundAny
      if (observer) {
        for (const el of observed) {
          if (!nextObserved.has(el)) {
            observer.unobserve(el)
            observed.delete(el)
          }
        }
        for (const el of nextObserved) {
          if (!observed.has(el)) {
            observer.observe(el)
            observed.add(el)
          }
        }
      }
      if (hasImages) scheduleLayout()
    }

    const onTransaction = ({ transaction }) => {
      if (transaction?.docChanged) syncObservedImages()
    }

    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(scheduleLayout)
      observer.observe(editor.view.dom)
    }
    syncObservedImages()
    editor.on('transaction', onTransaction)
    window.addEventListener('resize', scheduleLayout)
    return () => {
      if (frame != null) cancelAnimationFrame(frame)
      editor.off('transaction', onTransaction)
      window.removeEventListener('resize', scheduleLayout)
      observer?.disconnect()
      observed.clear()
    }
  }, [editor])

  const saveImageSnapshot = () => {
    const id = pageIdRef.current
    if (useStore.getState().pages.some((p) => p.id === id)) {
      useStore.getState().savePageSnapshot(id, {
        source: 'auto',
        label: 'After image edit',
      })
    }
  }

  const findImageNode = (state, target) => {
    let pos = target.pos
    let node = state.doc.nodeAt(pos)
    if (node?.type?.name === 'image' && node.attrs.src === target.src) {
      return { pos, node }
    }
    let fallback = null
    state.doc.descendants((candidate, candidatePos) => {
      if (fallback) return false
      if (candidate.type.name === 'image' && candidate.attrs.src === target.src) {
        fallback = { pos: candidatePos, node: candidate }
        return false
      }
      return true
    })
    return fallback
  }

  const replaceImageSrc = (target, nextSrc, nextDims) => {
    if (!editor || editor.isDestroyed) return false
    const { state, view } = editor
    const found = findImageNode(state, target)
    if (!found) return false
    const nextAttrs = {
      ...found.node.attrs,
      src: nextSrc,
    }
    if (nextDims && Number.isFinite(nextDims.width) && Number.isFinite(nextDims.height)) {
      if (found.node.attrs.width || found.node.attrs.height) {
        const displayW = Math.min(Number(found.node.attrs.width) || nextDims.width, nextDims.width)
        const ratio = nextDims.height / Math.max(1, nextDims.width)
        nextAttrs.width = Math.max(64, Math.round(displayW))
        nextAttrs.height = Math.max(40, Math.round(nextAttrs.width * ratio))
      }
    }
    const tr = state.tr.setNodeMarkup(found.pos, undefined, nextAttrs)
    view.dispatch(tr)
    view.focus()
    return true
  }

  const removeImage = (target) => {
    if (!editor || editor.isDestroyed) return false
    const { state, view } = editor
    const found = findImageNode(state, target)
    if (!found) return false
    const tr = state.tr.delete(found.pos, found.pos + found.node.nodeSize)
    view.dispatch(tr)
    view.focus()
    return true
  }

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
      const stats = getPlainTextStats(text)
      setSelectedWordCount(stats.wordCount)
      setSelectedCharacterCount(stats.characterCount)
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

  const slashOpen = Boolean(slash)
  const slashQuery = slash?.query ?? ''
  const slashResults = useMemo(
    () => (slashOpen ? filterSlashCommands(slashQuery) : []),
    [slashOpen, slashQuery]
  )

  const runSlashCommand = useCallback(
    (command) => {
      if (!editor || editor.isDestroyed) return
      const info = getSlashState(editor.state)
      if (!info) {
        setSlash(null)
        return
      }
      dismissedSlashRef.current = null
      const chain = editor.chain().focus().deleteRange({ from: info.from, to: info.to })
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
          chain.run()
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
      if (!editor || editor.isDestroyed || !emoji) return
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

  // Emoji picker 2D grid keyboard navigation (8 columns)
  useEffect(() => {
    if (!editor || !emoji) return
    const dom = editor.view.dom
    const onKeyDown = (e) => {
      const results = getEmojiResults(emoji.query)
      const count = results.length
      if (count === 0) return
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        e.stopPropagation()
        setEmoji((prev) => (prev ? { ...prev, index: (prev.index + 1) % count } : prev))
        return
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        e.stopPropagation()
        setEmoji((prev) => (prev ? { ...prev, index: (prev.index - 1 + count) % count } : prev))
        return
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        e.stopPropagation()
        setEmoji((prev) => {
          if (!prev) return prev
          const next = prev.index + EMOJI_COLS
          return { ...prev, index: next < count ? next : prev.index % EMOJI_COLS }
        })
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        e.stopPropagation()
        setEmoji((prev) => {
          if (!prev) return prev
          const next = prev.index - EMOJI_COLS
          if (next >= 0) return { ...prev, index: next }
          const col = prev.index % EMOJI_COLS
          const lastRowStart = Math.floor((count - 1) / EMOJI_COLS) * EMOJI_COLS
          const wrapped = lastRowStart + col < count ? lastRowStart + col : lastRowStart - EMOJI_COLS + col
          return { ...prev, index: Math.max(0, Math.min(count - 1, wrapped)) }
        })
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
    try {
      // Sync external content (page change, restore, cross-tab) without emitting an
      // update or pushing a history entry, otherwise Mod-Z would swallow mode undo.
      editor
        .chain()
        .setMeta('addToHistory', false)
        .setContent(next, { contentType: 'markdown', emitUpdate: false })
        .run()
    } finally {
      applyingExternalContent.current = false
    }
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
    <div
      className="relative"
      onPointerDownCapture={(event) => {
        const target = event.target
        if (!(target instanceof Element)) return
        if (target.closest('[data-image-toolbar]')) return
        if (target.closest('[data-resize-container], img')) {
          setImagePointerY(event.clientY)
        }
      }}
    >
      {showFixedToolbar && <FixedToolbar editor={editor} />}
      <EditorContent editor={editor} />
      {imageSelection && !imageEdit && !linkOpen && (
        <ImageContextToolbar
          key={imageSelection.pos}
          editor={editor}
          pos={imageSelection.pos}
          pointerY={imagePointerY}
        />
      )}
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
      {imageEdit && (
        <ImageEditorDialog
          key={imageEdit.pos}
          src={imageEdit.src}
          alt={imageEdit.alt}
          onClose={() => setImageEdit(null)}
          onApply={(dataUrl, dims) => {
            const changed = replaceImageSrc(imageEdit, dataUrl, dims)
            setImageEdit(null)
            if (changed) saveImageSnapshot()
          }}
          onRemove={() => {
            const removed = removeImage(imageEdit)
            setImageEdit(null)
            if (removed) saveImageSnapshot()
          }}
        />
      )}
    </div>
  )
}

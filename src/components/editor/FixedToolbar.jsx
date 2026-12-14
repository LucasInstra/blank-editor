import { useRef } from 'react'
import {
  Bold,
  ClipboardPaste,
  Code,
  Code2,
  Heading1,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Italic,
  Link2,
  List,
  ListOrdered,
  ListTodo,
  Minus,
  Quote,
  Redo2,
  Strikethrough,
  Table,
  Trash2,
  Underline,
  Undo2,
  BetweenHorizontalStart,
  BetweenHorizontalEnd,
  BetweenVerticalStart,
  BetweenVerticalEnd,
} from 'lucide-react'
import { useEditorState } from '@tiptap/react'
import clsx from 'clsx'
import { tip } from './toolbarTips'
import { pasteWithoutFormatting } from './pastePlain'
import { compressImageFileToDataUrl } from '../../lib/imageCompress'
import { useStore } from '../../store/useStore'

function ToolButton({ onClick, active, title, children, disabled, testId }) {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-label={title}
      title={title}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={clsx(
        'p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:pointer-events-none',
        active && 'bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100'
      )}
    >
      {children}
    </button>
  )
}

function Divider() {
  return <div className="mx-1 h-5 w-px shrink-0 self-center bg-zinc-200 dark:bg-zinc-800" aria-hidden />
}

export default function FixedToolbar({ editor }) {
  const fileInputRef = useRef(null)
  const state = useEditorState({
    editor,
    selector: ({ editor: ed }) => {
      if (!ed) {
        return {
          bold: false,
          italic: false,
          underline: false,
          strike: false,
          code: false,
          link: false,
          h1: false,
          h2: false,
          h3: false,
          bulletList: false,
          orderedList: false,
          taskList: false,
          blockquote: false,
          codeBlock: false,
          canUndo: false,
          canRedo: false,
          inTable: false,
        }
      }
      return {
        bold: ed.isActive('bold'),
        italic: ed.isActive('italic'),
        underline: ed.isActive('underline'),
        strike: ed.isActive('strike'),
        code: ed.isActive('code'),
        link: ed.isActive('link'),
        h1: ed.isActive('heading', { level: 1 }),
        h2: ed.isActive('heading', { level: 2 }),
        h3: ed.isActive('heading', { level: 3 }),
        bulletList: ed.isActive('bulletList'),
        orderedList: ed.isActive('orderedList'),
        taskList: ed.isActive('taskList'),
        blockquote: ed.isActive('blockquote'),
        codeBlock: ed.isActive('codeBlock'),
        canUndo: ed.can().undo(),
        canRedo: ed.can().redo(),
        inTable: ed.isActive('table'),
      }
    },
  })

  if (!editor) return null

  const insertTable = () => {
    editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
  }

  const insertImageFromFile = async (file) => {
    if (!file || !file.type.startsWith('image/')) return
    try {
      const src = await compressImageFileToDataUrl(file)
      const alt = (file.name || 'image').replace(/\.[^.]+$/, '')
      editor.chain().focus().setImage({ src, alt }).run()
      const pageId = useStore.getState().activePageId
      if (pageId) {
        useStore.getState().savePageSnapshot(pageId, {
          source: 'auto',
          label: 'After image',
        })
      }
    } catch (err) {
      console.error('Image insert failed', err)
    }
  }

  const insertImageFromUrl = () => {
    const url = window.prompt('Image URL')
    if (!url?.trim()) return
    editor.chain().focus().setImage({ src: url.trim() }).run()
  }

  const openLinkDialog = () => {
    window.dispatchEvent(new CustomEvent('blank:edit-link'))
  }

  const inTable = state?.inTable

  return (
    <div
      data-export-hide="true"
      data-testid="formatting-toolbar"
      role="toolbar"
      aria-label="Formatting"
      className="fixed bottom-5 left-1/2 z-40 flex max-w-[calc(100vw-1rem)] -translate-x-1/2 flex-nowrap items-center gap-0.5 overflow-x-auto rounded-xl border border-zinc-200 bg-white/95 p-1 shadow-lg backdrop-blur-sm dark:border-zinc-800 dark:bg-zinc-900/95"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          void insertImageFromFile(file)
        }}
      />
      <ToolButton
        title={tip('Undo', '⌘Z', 'Ctrl+Z')}
        disabled={!state?.canUndo}
        onClick={() => editor.chain().focus().undo().run()}
      >
        <Undo2 size={16} />
      </ToolButton>
      <ToolButton
        title={tip('Redo', '⌘⇧Z', 'Ctrl+Shift+Z')}
        disabled={!state?.canRedo}
        onClick={() => editor.chain().focus().redo().run()}
      >
        <Redo2 size={16} />
      </ToolButton>
      <ToolButton
        title={tip('Paste without formatting', '⌘⇧V', 'Ctrl+Shift+V')}
        onClick={() => {
          void pasteWithoutFormatting(editor)
        }}
      >
        <ClipboardPaste size={16} />
      </ToolButton>

      <Divider />

      <ToolButton
        testId="format-bold"
        title={tip('Bold', '⌘B', 'Ctrl+B')}
        active={state?.bold}
        onClick={() => editor.chain().focus().toggleBold().run()}
      >
        <Bold size={16} />
      </ToolButton>
      <ToolButton
        testId="format-italic"
        title={tip('Italic', '⌘I', 'Ctrl+I')}
        active={state?.italic}
        onClick={() => editor.chain().focus().toggleItalic().run()}
      >
        <Italic size={16} />
      </ToolButton>
      <ToolButton
        testId="format-underline"
        title={tip('Underline', '⌘U', 'Ctrl+U')}
        active={state?.underline}
        onClick={() => editor.chain().focus().toggleUnderline().run()}
      >
        <Underline size={16} />
      </ToolButton>
      <ToolButton
        testId="format-strike"
        title={tip('Strikethrough', '⌘⇧X', 'Ctrl+Shift+X')}
        active={state?.strike}
        onClick={() => editor.chain().focus().toggleStrike().run()}
      >
        <Strikethrough size={16} />
      </ToolButton>
      <ToolButton
        testId="format-code"
        title={tip('Inline code', '⌘E', 'Ctrl+E')}
        active={state?.code}
        onClick={() => editor.chain().focus().toggleCode().run()}
      >
        <Code size={16} />
      </ToolButton>
      <ToolButton
        testId="format-link"
        title={tip('Link', '⌘⇧U', 'Ctrl+Shift+U')}
        active={state?.link}
        onClick={openLinkDialog}
      >
        <Link2 size={16} />
      </ToolButton>

      <Divider />

      <ToolButton
        title={tip('Heading 1', '⌘⌥1', 'Ctrl+Alt+1')}
        active={state?.h1}
        onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
      >
        <Heading1 size={16} />
      </ToolButton>
      <ToolButton
        title={tip('Heading 2', '⌘⌥2', 'Ctrl+Alt+2')}
        active={state?.h2}
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
      >
        <Heading2 size={16} />
      </ToolButton>
      <ToolButton
        title={tip('Heading 3', '⌘⌥3', 'Ctrl+Alt+3')}
        active={state?.h3}
        onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
      >
        <Heading3 size={16} />
      </ToolButton>

      <Divider />

      <ToolButton
        title={tip('Bulleted list', '⌘⇧8', 'Ctrl+Shift+8')}
        active={state?.bulletList}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      >
        <List size={16} />
      </ToolButton>
      <ToolButton
        title={tip('Numbered list', '⌘⇧7', 'Ctrl+Shift+7')}
        active={state?.orderedList}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
      >
        <ListOrdered size={16} />
      </ToolButton>
      <ToolButton
        title="Task list"
        active={state?.taskList}
        onClick={() => editor.chain().focus().toggleTaskList().run()}
      >
        <ListTodo size={16} />
      </ToolButton>
      <ToolButton
        title={tip('Quote', '⌘⇧9', 'Ctrl+Shift+9')}
        active={state?.blockquote}
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
      >
        <Quote size={16} />
      </ToolButton>
      <ToolButton
        title="Code block"
        active={state?.codeBlock}
        onClick={() => editor.chain().focus().toggleCodeBlock().run()}
      >
        <Code2 size={16} />
      </ToolButton>

      <Divider />

      <ToolButton title="Insert image from file" onClick={() => fileInputRef.current?.click()}>
        <ImageIcon size={16} />
      </ToolButton>
      <ToolButton title="Insert image from URL" onClick={insertImageFromUrl}>
        <Link2 size={16} />
      </ToolButton>
      <ToolButton title="Insert table" onClick={insertTable}>
        <Table size={16} />
      </ToolButton>
      {inTable && (
        <>
          <Divider />
          <ToolButton
            title="Add column before"
            onClick={() => editor.chain().focus().addColumnBefore().run()}
          >
            <BetweenVerticalStart size={16} />
          </ToolButton>
          <ToolButton
            title="Add column after"
            onClick={() => editor.chain().focus().addColumnAfter().run()}
          >
            <BetweenVerticalEnd size={16} />
          </ToolButton>
          <ToolButton
            title="Add row before"
            onClick={() => editor.chain().focus().addRowBefore().run()}
          >
            <BetweenHorizontalStart size={16} />
          </ToolButton>
          <ToolButton
            title="Add row after"
            onClick={() => editor.chain().focus().addRowAfter().run()}
          >
            <BetweenHorizontalEnd size={16} />
          </ToolButton>
          <ToolButton
            title="Delete column"
            onClick={() => editor.chain().focus().deleteColumn().run()}
          >
            <Minus size={16} className="rotate-90" />
          </ToolButton>
          <ToolButton title="Delete row" onClick={() => editor.chain().focus().deleteRow().run()}>
            <Minus size={16} />
          </ToolButton>
          <ToolButton title="Delete table" onClick={() => editor.chain().focus().deleteTable().run()}>
            <Trash2 size={16} />
          </ToolButton>
        </>
      )}
    </div>
  )
}

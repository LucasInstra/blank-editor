import { useRef } from 'react'
import {
  Heading1, Heading2, Heading3, List, ListOrdered, ListTodo,
  Quote, Code2, Table, Undo2, Redo2, ClipboardPaste, Image as ImageIcon, Link2,
  BetweenHorizontalStart, BetweenHorizontalEnd,
  BetweenVerticalStart, BetweenVerticalEnd,
  Trash2, Minus,
} from 'lucide-react'
import { useEditorState } from '@tiptap/react'
import clsx from 'clsx'
import { tip } from './toolbarTips'
import { pasteWithoutFormatting } from './pastePlain'
import { compressImageFileToDataUrl } from '../../lib/imageCompress'
import { useStore } from '../../store/useStore'

function ToolButton({ onClick, active, title, children, disabled }) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={clsx(
        'p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 dark:hover:text-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:pointer-events-none',
        active && 'bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100'
      )}
    >
      {children}
    </button>
  )
}

function Divider() {
  return <div className="mx-1 h-5 w-px self-center bg-zinc-200 dark:bg-zinc-800" aria-hidden />
}

export default function FixedToolbar({ editor }) {
  const fileInputRef = useRef(null)
  const state = useEditorState({
    editor,
    selector: ({ editor: ed }) => {
      if (!ed) {
        return {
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

  const inTable = state?.inTable

  const toolbar = (
    <div
      data-export-hide="true"
      className="fixed left-1/2 top-4 z-50 flex max-w-[calc(100vw-18rem)] flex-nowrap items-center gap-0.5 overflow-x-auto rounded-md border border-zinc-200/50 bg-white/90 p-1 shadow-sm backdrop-blur-sm dark:border-zinc-800/50 dark:bg-zinc-950/90"
      style={{ transform: 'translateX(-50%)' }}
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
        title="Bullet list"
        active={state?.bulletList}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      >
        <List size={16} />
      </ToolButton>
      <ToolButton
        title="Ordered list"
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
        title="Blockquote"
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
          <ToolButton
            title="Delete row"
            onClick={() => editor.chain().focus().deleteRow().run()}
          >
            <Minus size={16} />
          </ToolButton>
          <ToolButton
            title="Delete table"
            onClick={() => editor.chain().focus().deleteTable().run()}
          >
            <Trash2 size={16} />
          </ToolButton>
        </>
      )}
    </div>
  )

  return toolbar
}

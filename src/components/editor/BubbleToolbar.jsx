import { useCallback, useMemo } from 'react'
import { BubbleMenu } from '@tiptap/react/menus'
import { useEditorState } from '@tiptap/react'
import {
  Bold, Italic, Strikethrough, Code, Link as LinkIcon, Underline, Highlighter, Trash2,
} from 'lucide-react'
import clsx from 'clsx'
import { tip } from './toolbarTips'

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

const bubbleMenuOptions = { placement: 'top', offset: 8 }

export default function BubbleToolbar({ editor }) {
  const active = useEditorState({
    editor,
    selector: ({ editor: ed }) => {
      if (!ed) {
        return {
          bold: false,
          italic: false,
          underline: false,
          strike: false,
          highlight: false,
          code: false,
          link: false,
          image: false,
        }
      }
      return {
        bold: ed.isActive('bold'),
        italic: ed.isActive('italic'),
        underline: ed.isActive('underline'),
        strike: ed.isActive('strike'),
        highlight: ed.isActive('highlight'),
        code: ed.isActive('code'),
        link: ed.isActive('link'),
        image: ed.isActive('image'),
      }
    },
  })

  const options = useMemo(() => bubbleMenuOptions, [])

  const shouldShow = useCallback(({ editor: ed, state }) => {
    if (!ed || !ed.isEditable) return false
    if (ed.isActive('image')) return true
    const { empty } = state.selection
    if (empty) return false
    // Keep text bubble for ranges; skip other node selections.
    if (state.selection.node && !ed.isActive('image')) return false
    return true
  }, [])

  if (!editor) return null

  const setLink = () => {
    const prev = editor.getAttributes('link').href
    const url = window.prompt('URL', prev || 'https://')
    if (url === null) return
    if (url === '') {
      editor.chain().focus().extendMarkRange('link').unsetLink().run()
      return
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run()
  }

  const deleteImage = () => {
    if (!editor.isActive('image')) return
    editor.chain().focus().deleteSelection().run()
  }

  return (
    <BubbleMenu
      editor={editor}
      options={options}
      shouldShow={shouldShow}
      className="flex items-center gap-0.5 rounded-lg border border-zinc-200 bg-white p-1 shadow-lg dark:border-zinc-800 dark:bg-zinc-900"
      data-export-hide="true"
    >
      {active?.image ? (
        <ToolButton title="Delete image" onClick={deleteImage}>
          <Trash2 size={16} />
        </ToolButton>
      ) : (
        <>
          <ToolButton
            title={tip('Bold', '⌘B', 'Ctrl+B')}
            active={active?.bold}
            onClick={() => editor.chain().focus().toggleBold().run()}
          >
            <Bold size={16} />
          </ToolButton>
          <ToolButton
            title={tip('Italic', '⌘I', 'Ctrl+I')}
            active={active?.italic}
            onClick={() => editor.chain().focus().toggleItalic().run()}
          >
            <Italic size={16} />
          </ToolButton>
          <ToolButton
            title={tip('Underline', '⌘U', 'Ctrl+U')}
            active={active?.underline}
            onClick={() => editor.chain().focus().toggleUnderline().run()}
          >
            <Underline size={16} />
          </ToolButton>
          <ToolButton
            title={tip('Strikethrough', '⌘⇧S', 'Ctrl+Shift+S')}
            active={active?.strike}
            onClick={() => editor.chain().focus().toggleStrike().run()}
          >
            <Strikethrough size={16} />
          </ToolButton>
          <ToolButton
            title={tip('Highlight', '⌘⇧H', 'Ctrl+Shift+H')}
            active={active?.highlight}
            onClick={() => editor.chain().focus().toggleHighlight().run()}
          >
            <Highlighter size={16} />
          </ToolButton>
          <ToolButton
            title={tip('Inline code', '⌘E', 'Ctrl+E')}
            active={active?.code}
            onClick={() => editor.chain().focus().toggleCode().run()}
          >
            <Code size={16} />
          </ToolButton>
          <ToolButton
            title="Link"
            active={active?.link}
            onClick={setLink}
          >
            <LinkIcon size={16} />
          </ToolButton>
        </>
      )}
    </BubbleMenu>
  )
}

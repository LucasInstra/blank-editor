import {
  Code,
  Heading1,
  Heading2,
  Heading3,
  Link2,
  List,
  ListOrdered,
  SlidersHorizontal,
  TextQuote,
} from 'lucide-react'
import { useEditorState } from '@tiptap/react'
import clsx from 'clsx'
import { tip } from './toolbarTips'

function ToolButton({ onClick, active, title, children, testId }) {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-label={title}
      title={title}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={clsx(
        'flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-sm text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 dark:hover:text-zinc-50 md:px-2.5',
        active && 'bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-50'
      )}
    >
      {children}
    </button>
  )
}

function Group({ children }) {
  return <div className="flex items-center gap-0.5">{children}</div>
}

function Divider() {
  return (
    <div
      className="mx-1 h-5 w-px shrink-0 bg-zinc-200 md:mx-1.5 dark:bg-zinc-600"
      aria-hidden
    />
  )
}

export default function FixedToolbar({ editor }) {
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
          image: false,
          h1: false,
          h2: false,
          h3: false,
          bulletList: false,
          orderedList: false,
          blockquote: false,
        }
      }
      return {
        bold: ed.isActive('bold'),
        italic: ed.isActive('italic'),
        underline: ed.isActive('underline'),
        strike: ed.isActive('strike'),
        code: ed.isActive('code'),
        link: ed.isActive('link'),
        image: ed.state.selection?.node?.type?.name === 'image' || ed.isActive('image'),
        h1: ed.isActive('heading', { level: 1 }),
        h2: ed.isActive('heading', { level: 2 }),
        h3: ed.isActive('heading', { level: 3 }),
        bulletList: ed.isActive('bulletList'),
        orderedList: ed.isActive('orderedList'),
        blockquote: ed.isActive('blockquote'),
      }
    },
  })

  if (!editor) return null

  const openLinkDialog = () => {
    window.dispatchEvent(new CustomEvent('blank:edit-link'))
  }

  return (
    <div
      data-export-hide="true"
      data-testid="formatting-toolbar"
      role="toolbar"
      aria-label="Formatting"
      style={{ left: 'calc(50% + var(--editor-shift, 0px))' }}
      className="fixed bottom-4 left-1/2 z-40 flex max-w-[calc(100vw-1rem)] -translate-x-1/2 flex-nowrap items-center gap-0.5 overflow-x-auto rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-black shadow-[0_4px_20px_rgba(0,0,0,0.08)] md:gap-1 md:px-3 md:py-2 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:shadow-[0_4px_20px_rgba(0,0,0,0.35)]"
    >
      <Group>
        <ToolButton
          testId="format-bold"
          title={tip('Bold', '⌘B', 'Ctrl+B')}
          active={state?.bold}
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <strong className="font-bold">B</strong>
        </ToolButton>
        <ToolButton
          testId="format-italic"
          title={tip('Italic', '⌘I', 'Ctrl+I')}
          active={state?.italic}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <em className="italic">I</em>
        </ToolButton>
        <ToolButton
          testId="format-underline"
          title={tip('Underline', '⌘U', 'Ctrl+U')}
          active={state?.underline}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
        >
          <u>U</u>
        </ToolButton>
        <ToolButton
          testId="format-strike"
          title={tip('Strikethrough', '⌘⇧X', 'Ctrl+Shift+X')}
          active={state?.strike}
          onClick={() => editor.chain().focus().toggleStrike().run()}
        >
          <s>S</s>
        </ToolButton>
        <ToolButton
          testId="format-code"
          title={tip('Code', '⌘E', 'Ctrl+E')}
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
        {state?.image && (
          <ToolButton
            testId="format-edit-image"
            title="Edit image"
            onClick={() => window.dispatchEvent(new CustomEvent('blank:edit-image'))}
          >
            <SlidersHorizontal size={16} />
          </ToolButton>
        )}
      </Group>

      <Divider />

      <Group>
        <ToolButton
          testId="format-heading"
          title={tip('Heading 1', '⌘⌥1', 'Ctrl+Alt+1')}
          active={state?.h1}
          onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
        >
          <Heading1 size={16} />
        </ToolButton>
        <ToolButton
          testId="format-heading-2"
          title={tip('Heading 2', '⌘⌥2', 'Ctrl+Alt+2')}
          active={state?.h2}
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        >
          <Heading2 size={16} />
        </ToolButton>
        <ToolButton
          testId="format-heading-3"
          title={tip('Heading 3', '⌘⌥3', 'Ctrl+Alt+3')}
          active={state?.h3}
          onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
        >
          <Heading3 size={16} />
        </ToolButton>
      </Group>

      <Divider />

      <Group>
        <ToolButton
          testId="format-ordered-list"
          title={tip('Numbered list', '⌘⇧7', 'Ctrl+Shift+7')}
          active={state?.orderedList}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        >
          <ListOrdered size={16} />
        </ToolButton>
        <ToolButton
          testId="format-bullet-list"
          title={tip('Bulleted list', '⌘⇧8', 'Ctrl+Shift+8')}
          active={state?.bulletList}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          <List size={16} />
        </ToolButton>
        <ToolButton
          testId="format-blockquote"
          title={tip('Quote', '⌘⇧9', 'Ctrl+Shift+9')}
          active={state?.blockquote}
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
        >
          <TextQuote size={16} />
        </ToolButton>
      </Group>
    </div>
  )
}

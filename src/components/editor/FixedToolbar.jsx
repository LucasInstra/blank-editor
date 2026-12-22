import { useEditorState } from '@tiptap/react'
import FormattingToolbarBase from './FormattingToolbarBase'

const EMPTY_STATE = {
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
  blockquote: false,
}

export default function FixedToolbar({ editor }) {
  const state = useEditorState({
    editor,
    selector: ({ editor: ed }) => {
      if (!ed) return EMPTY_STATE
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
        blockquote: ed.isActive('blockquote'),
      }
    },
  })

  if (!editor) return null

  const onCommand = (command) => {
    switch (command) {
      case 'bold':
        editor.chain().focus().toggleBold().run()
        break
      case 'italic':
        editor.chain().focus().toggleItalic().run()
        break
      case 'underline':
        editor.chain().focus().toggleUnderline().run()
        break
      case 'strike':
        editor.chain().focus().toggleStrike().run()
        break
      case 'code':
        editor.chain().focus().toggleCode().run()
        break
      case 'link':
        window.dispatchEvent(new CustomEvent('blank:edit-link'))
        break
      case 'h1':
        editor.chain().focus().toggleHeading({ level: 1 }).run()
        break
      case 'h2':
        editor.chain().focus().toggleHeading({ level: 2 }).run()
        break
      case 'h3':
        editor.chain().focus().toggleHeading({ level: 3 }).run()
        break
      case 'orderedList':
        editor.chain().focus().toggleOrderedList().run()
        break
      case 'bulletList':
        editor.chain().focus().toggleBulletList().run()
        break
      case 'blockquote':
        editor.chain().focus().toggleBlockquote().run()
        break
      default:
        break
    }
  }

  return <FormattingToolbarBase state={state} onCommand={onCommand} />
}

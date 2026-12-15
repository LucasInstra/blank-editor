import StarterKit from '@tiptap/starter-kit'
import { Markdown } from '@tiptap/markdown'
import Link from '@tiptap/extension-link'
import Placeholder from '@tiptap/extension-placeholder'
import Underline from '@tiptap/extension-underline'
import Strike from '@tiptap/extension-strike'
import Highlight from '@tiptap/extension-highlight'
import { Table } from '@tiptap/extension-table'
import TableRow from '@tiptap/extension-table-row'
import TableCell from '@tiptap/extension-table-cell'
import TableHeader from '@tiptap/extension-table-header'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import Image from '@tiptap/extension-image'
import { Extension } from '@tiptap/core'
import { pasteWithoutFormatting } from './pastePlain'
import { ImagePasteDrop } from './imagePasteDrop'
import { ModeSwitchHistory } from './modeSwitchHistory'

const PastePlainShortcut = Extension.create({
  name: 'pastePlainShortcut',
  addKeyboardShortcuts() {
    return {
      'Mod-Shift-v': () => {
        void pasteWithoutFormatting(this.editor)
        return true
      },
    }
  },
})

// Strikethrough on Mod-Shift-X (Mod-Shift-S opens Share, Mod-Shift-H opens History).
const StrikeShortcut = Strike.extend({
  addKeyboardShortcuts() {
    return {
      'Mod-Shift-x': () => this.editor.commands.toggleStrike(),
    }
  },
})

// The Highlight extension ships with Mod-Shift-H, which opens Version history.
const HighlightNoShortcut = Highlight.extend({
  addKeyboardShortcuts() {
    return {}
  },
})

function escapeHtmlAttr(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

// Images with an explicit display size are stored as <img width height> in
// Markdown; unsized images keep standard ![alt](src) syntax.
const ResizableImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      align: {
        default: 'left',
        parseHTML: (element) => {
          const value = element.getAttribute('data-align')
          return value === 'center' || value === 'right' ? value : 'left'
        },
        renderHTML: (attributes) => {
          const align = attributes.align
          return align === 'center' || align === 'right' ? { 'data-align': align } : {}
        },
      },
    }
  },
  renderMarkdown(node) {
    const src = node?.attrs?.src ?? ''
    const alt = node?.attrs?.alt ?? ''
    const title = node?.attrs?.title ?? ''
    const width = node?.attrs?.width
    const height = node?.attrs?.height
    const align = node?.attrs?.align
    const hasAlign = align === 'center' || align === 'right'
    if (width || height || hasAlign) {
      const attrs = [`src="${escapeHtmlAttr(src)}"`, `alt="${escapeHtmlAttr(alt)}"`]
      if (width) attrs.push(`width="${Math.round(Number(width))}"`)
      if (height) attrs.push(`height="${Math.round(Number(height))}"`)
      if (hasAlign) attrs.push(`data-align="${align}"`)
      if (title) attrs.push(`title="${escapeHtmlAttr(title)}"`)
      return `<img ${attrs.join(' ')} />`
    }
    return title ? `![${alt}](${src} "${title}")` : `![${alt}](${src})`
  },
}).configure({
  allowBase64: true,
  inline: false,
  resize: {
    enabled: true,
    directions: ['top-left', 'top-right', 'bottom-left', 'bottom-right'],
    minWidth: 64,
    minHeight: 40,
    alwaysPreserveAspectRatio: true,
  },
})

const FormattingShortcuts = Extension.create({
  name: 'formattingShortcuts',
  priority: 1000,
  addKeyboardShortcuts() {
    return {
      'Mod-Shift-9': () => this.editor.commands.toggleBlockquote(),
      'Mod-Shift-u': () => {
        window.dispatchEvent(new CustomEvent('blank:edit-link'))
        return true
      },
    }
  },
})

// Stable list: re-creating extensions every render reconfigures TipTap and can loop.
// Code blocks, tables, task lists and highlight stay enabled so Markdown imported
// from files round-trips through the rich-text editor without losing content.
export const editorExtensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3, 4, 5, 6] },
    link: false,
    underline: false,
    strike: false,
    undoRedo: {
      depth: 100,
      newGroupDelay: 500,
    },
  }),
  Markdown,
  Link.configure({
    openOnClick: false,
    autolink: true,
    defaultProtocol: 'https',
  }),
  Underline,
  StrikeShortcut,
  HighlightNoShortcut.configure({ multicolor: false }),
  Placeholder.configure({
    placeholder: () => {
      try {
        return window.localStorage.getItem('blank-editor-slash-hint') === '1'
          ? 'Start writing...'
          : 'Start writing, or type / for commands'
      } catch {
        return 'Start writing...'
      }
    },
  }),
  Table.configure({ resizable: false }),
  TableRow,
  TableHeader,
  TableCell,
  TaskList,
  TaskItem.configure({ nested: true }),
  ResizableImage,
  ImagePasteDrop,
  ModeSwitchHistory,
  PastePlainShortcut,
  FormattingShortcuts,
]

export function createEditorExtensions() {
  return editorExtensions
}

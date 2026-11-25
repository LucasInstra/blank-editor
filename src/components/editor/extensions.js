import StarterKit from '@tiptap/starter-kit'
import { Markdown } from '@tiptap/markdown'
import Link from '@tiptap/extension-link'
import Placeholder from '@tiptap/extension-placeholder'
import Underline from '@tiptap/extension-underline'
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

// Stable list — re-creating extensions every render reconfigures TipTap and can loop.
export const editorExtensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3, 4, 5, 6] },
    link: false,
    underline: false,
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
  Highlight.extend({
    addKeyboardShortcuts() {
      return {
        'Mod-Shift-h': () => this.editor.commands.toggleHighlight(),
      }
    },
  }).configure({ multicolor: false }),
  Placeholder.configure({
    placeholder: 'Start writing...',
  }),
  Table.configure({ resizable: false }),
  TableRow,
  TableHeader,
  TableCell,
  TaskList,
  TaskItem.configure({ nested: true }),
  Image.configure({
    allowBase64: true,
    inline: false,
  }),
  ImagePasteDrop,
  ModeSwitchHistory,
  PastePlainShortcut,
]

export function createEditorExtensions() {
  return editorExtensions
}

import StarterKit from '@tiptap/starter-kit'
import { Markdown } from '@tiptap/markdown'
import Link from '@tiptap/extension-link'
import Placeholder from '@tiptap/extension-placeholder'
import Underline from '@tiptap/extension-underline'
import Strike from '@tiptap/extension-strike'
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
export const editorExtensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    link: false,
    underline: false,
    strike: false,
    codeBlock: false,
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
  Image.configure({
    allowBase64: true,
    inline: false,
  }),
  ImagePasteDrop,
  ModeSwitchHistory,
  PastePlainShortcut,
  FormattingShortcuts,
]

export function createEditorExtensions() {
  return editorExtensions
}

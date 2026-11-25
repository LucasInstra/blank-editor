import { Extension } from '@tiptap/core'
import { useStore } from '../../store/useStore'

/** When TipTap history is empty, ⌘Z / ⌘⇧Z undoes or redoes a mode switch. */
export const ModeSwitchHistory = Extension.create({
  name: 'modeSwitchHistory',
  priority: 1010,

  addKeyboardShortcuts() {
    return {
      'Mod-z': () => {
        if (this.editor.can().undo()) {
          return this.editor.commands.undo()
        }
        return useStore.getState().undoModeSwitch()
      },
      'Mod-Shift-z': () => {
        if (this.editor.can().redo()) {
          return this.editor.commands.redo()
        }
        return useStore.getState().redoModeSwitch()
      },
      'Mod-y': () => {
        if (this.editor.can().redo()) {
          return this.editor.commands.redo()
        }
        return useStore.getState().redoModeSwitch()
      },
    }
  },
})

import { Extension } from '@tiptap/core'
import { useStore } from '../../store/useStore'

/** Pending mode-switch undo wins over editor history, then falls back to it. */
export const ModeSwitchHistory = Extension.create({
  name: 'modeSwitchHistory',
  priority: 1010,

  addKeyboardShortcuts() {
    return {
      'Mod-z': () => {
        const state = useStore.getState()
        if (
          state.modeSwitchPending &&
          state.modeSwitchPendingPageId === state.activePageId &&
          state.undoModeSwitch()
        ) {
          return true
        }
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

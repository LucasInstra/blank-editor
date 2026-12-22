import { Extension } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import {
  compressImageFileToDataUrl,
  imageFilesFromDataTransfer,
} from '../../lib/imageCompress'
import { useStore } from '../../store/useStore'

async function insertCompressedImages(editor, files) {
  const pageId = useStore.getState().activePageId
  let insertedCount = 0
  for (const file of files) {
    try {
      const src = await compressImageFileToDataUrl(file)
      if (!editor || editor.isDestroyed) return
      if (pageId && useStore.getState().activePageId !== pageId) return
      const alt = (file.name || 'image').replace(/\.[^.]+$/, '')
      editor.chain().focus().setImage({ src, alt }).run()
      insertedCount += 1
    } catch (err) {
      console.error('Image insert failed', err)
    }
  }
  if (insertedCount > 0 && pageId && useStore.getState().activePageId === pageId) {
    useStore.getState().savePageSnapshot(pageId, {
      source: 'auto',
      label: 'After image',
    })
  }
}

/** Paste / drop image files into the rich-text editor (compress → data URL). */
export const ImagePasteDrop = Extension.create({
  name: 'imagePasteDrop',

  addProseMirrorPlugins() {
    const editor = this.editor
    return [
      new Plugin({
        key: new PluginKey('imagePasteDrop'),
        props: {
          handlePaste(_view, event) {
            const files = imageFilesFromDataTransfer(event.clipboardData)
            if (!files.length) return false
            event.preventDefault()
            void insertCompressedImages(editor, files)
            return true
          },
          handleDrop(_view, event) {
            const files = imageFilesFromDataTransfer(event.dataTransfer)
            if (!files.length) return false
            event.preventDefault()
            void insertCompressedImages(editor, files)
            return true
          },
        },
      }),
    ]
  },
})

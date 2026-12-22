import { useCallback, useEffect } from 'react'
import { titleFromFilename } from '../lib/fileTransfer'

function isSupportedTextFile(filename) {
  const lower = String(filename || '').toLowerCase()
  return (
    lower.endsWith('.md') ||
    lower.endsWith('.txt') ||
    lower.endsWith('.markdown') ||
    lower.endsWith('.text')
  )
}

/** Drag a single .md/.txt file anywhere to import it as a new page. */
export function useFileDropImport({ importPage, showToast, t }) {
  const importTextFile = useCallback(
    async (file) => {
      if (!isSupportedTextFile(file.name)) {
        showToast(t('layout.importUnsupported'))
        return
      }
      try {
        const text = await file.text()
        const title = titleFromFilename(file.name)
        importPage({ title, content: text })
        showToast(t('layout.imported', { title }))
      } catch (err) {
        console.error(err)
        showToast(t('layout.importFailed'))
      }
    },
    [importPage, showToast, t]
  )

  useEffect(() => {
    const onDragOver = (e) => {
      if (Array.from(e.dataTransfer?.types || []).includes('Files')) e.preventDefault()
    }
    const onDrop = (e) => {
      const files = Array.from(e.dataTransfer?.files || [])
      if (files.length === 0) return
      if (e.defaultPrevented) return
      e.preventDefault()
      if (files.length !== 1) {
        showToast(t('layout.dropOneFile'))
        return
      }
      const file = files[0]
      if (file.type.startsWith('image/')) return
      if (isSupportedTextFile(file.name)) {
        void importTextFile(file)
      } else {
        showToast(t('layout.importUnsupported'))
      }
    }
    document.addEventListener('dragover', onDragOver)
    document.addEventListener('drop', onDrop)
    return () => {
      document.removeEventListener('dragover', onDragOver)
      document.removeEventListener('drop', onDrop)
    }
  }, [importTextFile, showToast, t])
}

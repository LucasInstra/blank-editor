import { useCallback } from 'react'
import { useStore } from '../store/useStore'
import {
  exportAllPagesZip,
  exportHtml,
  exportMarkdown,
  exportPlainText,
  sanitizeFilename,
} from '../lib/fileTransfer'

function downloadDataUrl(filename, dataUrl) {
  const link = document.createElement('a')
  link.href = dataUrl
  link.download = filename
  document.body.appendChild(link)
  try {
    link.click()
  } finally {
    if (link.parentNode) link.parentNode.removeChild(link)
  }
}

export function usePageExport({ pageWidth, language, t, showToast, onCloseShare }) {
  const captureExportJpeg = useCallback(
    async (page) => {
      if (!page) return null
      const { capturePageJpeg } = await import('../lib/captureImage')
      return capturePageJpeg(page, pageWidth)
    },
    [pageWidth]
  )

  const handleExportJPG = useCallback(
    async (page) => {
      const captured = await captureExportJpeg(page)
      if (!captured) throw new Error('Image capture failed')
      downloadDataUrl(`${sanitizeFilename(page?.title)}.jpg`, captured.dataUrl)
    },
    [captureExportJpeg]
  )

  const handleExportPDF = useCallback(
    async (page) => {
      const captured = await captureExportJpeg(page)
      if (!captured) throw new Error('Image capture failed')
      const img = await new Promise((resolve, reject) => {
        const image = new Image()
        image.onload = () => resolve(image)
        image.onerror = reject
        image.src = captured.dataUrl
      })

      // Use mm + true image aspect so jsPDF does not clip (unit:"px" often crops on the right).
      const PX_TO_MM = 25.4 / 96
      let widthMm = (img.naturalWidth / captured.pixelRatio) * PX_TO_MM
      let heightMm = (img.naturalHeight / captured.pixelRatio) * PX_TO_MM
      const MAX_MM = 5000
      const scale = Math.min(1, MAX_MM / Math.max(widthMm, heightMm))
      widthMm *= scale
      heightMm *= scale
      const { jsPDF } = await import('jspdf')
      const pdf = new jsPDF({
        orientation: widthMm > heightMm ? 'landscape' : 'portrait',
        unit: 'mm',
        format: [widthMm, heightMm],
        compress: true,
      })
      pdf.addImage(captured.dataUrl, 'JPEG', 0, 0, widthMm, heightMm, undefined, 'FAST')
      pdf.save(`${sanitizeFilename(page?.title)}.pdf`)
    },
    [captureExportJpeg]
  )

  const formatLabel = useCallback(
    (formatId) => {
      const key = `format.${formatId}`
      const translated = t(key)
      return translated === key ? formatId.toUpperCase() : translated
    },
    [t]
  )

  const handleExportFormat = useCallback(
    async (formatId, pageArg) => {
      const page =
        pageArg ||
        useStore.getState().pages.find((p) => p.id === useStore.getState().activePageId)
      if (!page) return
      try {
        if (formatId === 'md') exportMarkdown(page)
        else if (formatId === 'html') exportHtml(page, pageWidth, language)
        else if (formatId === 'txt') exportPlainText(page)
        else if (formatId === 'jpg') await handleExportJPG(page)
        else if (formatId === 'pdf') await handleExportPDF(page)
        onCloseShare?.()
        showToast(t('layout.exportedAs', { format: formatLabel(formatId) }))
      } catch (err) {
        console.error(err)
        showToast(t('layout.exportFailed'))
      }
    },
    [formatLabel, handleExportJPG, handleExportPDF, language, onCloseShare, pageWidth, showToast, t]
  )

  const handleExportAll = useCallback(async () => {
    try {
      const count = await exportAllPagesZip(useStore.getState().pages)
      if (count === 0) {
        showToast(t('sidebar.emptyPages'))
        return
      }
      showToast(
        t('layout.exportedPages', {
          count,
          label: count === 1 ? t('account.page') : t('account.pagesPlural'),
        })
      )
    } catch (err) {
      console.error(err)
      showToast(t('layout.exportFailed'))
    }
  }, [showToast, t])

  return { handleExportFormat, handleExportAll }
}

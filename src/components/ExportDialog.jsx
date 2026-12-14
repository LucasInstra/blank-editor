import { useEffect } from 'react'
import {
  FileCode2, FileType, FileText, Image as ImageIcon, FileOutput, X,
} from 'lucide-react'
import clsx from 'clsx'

const FORMATS = [
  {
    id: 'md',
    label: 'Markdown',
    ext: '.md',
    description: 'Portable source — best for editing elsewhere',
    icon: FileCode2,
  },
  {
    id: 'html',
    label: 'HTML',
    ext: '.html',
    description: 'Standalone page you can open in any browser',
    icon: FileType,
  },
  {
    id: 'txt',
    label: 'Plain text',
    ext: '.txt',
    description: 'Markdown source as a simple text file',
    icon: FileText,
  },
  {
    id: 'jpg',
    label: 'Image',
    ext: '.jpg',
    description: 'Snapshot of the current page view',
    icon: ImageIcon,
  },
  {
    id: 'pdf',
    label: 'PDF',
    ext: '.pdf',
    description: 'Printable document from the page view',
    icon: FileOutput,
  },
]

export default function ExportDialog({ open, pageTitle, onClose, onExport, onExportAll, busyId }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close export"
        className="absolute inset-0 bg-zinc-950/40 backdrop-blur-[2px] animate-in fade-in duration-150"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-dialog-title"
        className="relative w-full max-w-md rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 animate-in fade-in zoom-in-95 duration-150 origin-bottom sm:origin-center"
      >
        <div className="flex items-start justify-between gap-3 border-b border-zinc-100 px-5 py-4 dark:border-zinc-800">
          <div>
            <h2 id="export-dialog-title" className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
              Export
            </h2>
            <p className="mt-0.5 text-sm text-zinc-500 dark:text-zinc-400 truncate max-w-[16rem]">
              {pageTitle || 'Untitled page'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            title="Close"
          >
            <X size={18} />
          </button>
        </div>

        <ul className="p-2">
          {FORMATS.map((format) => {
            const Icon = format.icon
            const busy = busyId === format.id
            return (
              <li key={format.id}>
                <button
                  type="button"
                  disabled={!!busyId}
                  onClick={() => onExport(format.id)}
                  className={clsx(
                    'flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition-colors',
                    'hover:bg-zinc-50 dark:hover:bg-zinc-800/80',
                    'disabled:opacity-60 disabled:pointer-events-none',
                    busy && 'bg-zinc-50 dark:bg-zinc-800/80'
                  )}
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                    <Icon size={18} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        {format.label}
                      </span>
                      <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                        {format.ext}
                      </span>
                    </span>
                    <span className="mt-0.5 block text-xs text-zinc-500 dark:text-zinc-400">
                      {busy ? 'Exporting…' : format.description}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
        {onExportAll && (
          <div className="border-t border-zinc-100 px-3 py-2.5 dark:border-zinc-800">
            <button
              type="button"
              disabled={!!busyId}
              onClick={() => {
                onClose()
                onExportAll()
              }}
              className="flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm text-zinc-600 transition-colors hover:bg-zinc-50 hover:text-zinc-900 disabled:opacity-60 dark:text-zinc-300 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100"
            >
              <FileOutput size={15} />
              Export all pages as Markdown (.zip)
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

import { useEffect } from 'react'
import { ChevronRight, Download, X } from 'lucide-react'
import { useStore } from '../store/useStore'

const rowButton =
  'flex w-full items-center justify-between rounded-md py-2.5 text-left text-sm font-medium text-zinc-700 transition-colors hover:text-zinc-950 dark:text-zinc-100 dark:hover:text-white'

export default function AccountModal({ onClose, onEditProfile, onExportPages, onDeleteAll }) {
  const pageCount = useStore((s) => s.pages.length)

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Account"
    >
      <button
        type="button"
        aria-label="Close account"
        className="absolute inset-0 bg-zinc-950/40 backdrop-blur-[1px] dark:bg-black/60"
        onClick={onClose}
      />
      <div className="relative w-full max-w-[460px] overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-3.5 dark:border-zinc-800">
          <h2 className="text-[15px] font-semibold text-zinc-900 dark:text-zinc-50">Account</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account"
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X size={17} />
          </button>
        </div>
        <div className="px-5 py-3">
          <div className="flex items-center justify-between py-2.5 text-sm">
            <span className="font-medium text-zinc-700 dark:text-zinc-100">Storage</span>
            <span className="text-zinc-400 dark:text-zinc-500">This browser</span>
          </div>
          <div className="flex items-center justify-between py-2.5 text-sm">
            <span className="font-medium text-zinc-700 dark:text-zinc-100">Pages</span>
            <span className="text-zinc-400 dark:text-zinc-500">
              {pageCount} {pageCount === 1 ? 'page' : 'pages'}
            </span>
          </div>

          <div className="my-2 h-px bg-zinc-100 dark:bg-zinc-800" aria-hidden />

          <button type="button" onClick={onEditProfile} className={rowButton}>
            <span>Edit profile</span>
            <ChevronRight size={16} className="text-zinc-400 dark:text-zinc-500" />
          </button>
          <button type="button" onClick={onExportPages} className={rowButton}>
            <span>Export pages</span>
            <Download size={16} className="text-zinc-400 dark:text-zinc-500" />
          </button>

          <div className="my-2 h-px bg-zinc-100 dark:bg-zinc-800" aria-hidden />

          <button
            type="button"
            onClick={onDeleteAll}
            className="flex w-full items-center py-2.5 text-left text-sm font-medium text-red-600 transition-colors hover:text-red-500 dark:text-red-400 dark:hover:text-red-300"
          >
            Delete all pages
          </button>
        </div>
      </div>
    </div>
  )
}

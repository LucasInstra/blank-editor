import { X } from 'lucide-react'

/** Right-side drawer that sits beside the editor without covering it. */
export default function RightPanel({ title, onClose, children, width = 340, footer = null }) {
  return (
    <aside
      className="fixed right-0 top-0 z-[70] flex h-full max-w-[calc(100vw-1rem)] flex-col border-l border-zinc-200 bg-white shadow-[-8px_0_30px_rgba(0,0,0,0.06)] dark:border-zinc-800 dark:bg-zinc-950"
      style={{ width }}
      role="dialog"
      aria-label={title}
    >
      <div className="flex items-center justify-between px-4 py-3.5">
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{title}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={`Close ${title}`}
          className="rounded-md p-1.5 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
        >
          <X size={16} />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">{children}</div>
      {footer}
    </aside>
  )
}

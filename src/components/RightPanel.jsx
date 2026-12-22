import { useEffect, useId, useRef } from 'react'
import { X } from 'lucide-react'
import { useT } from '../lib/i18n'

/** Right-side drawer that sits beside the editor without covering it on xl screens. */
export default function RightPanel({ title, onClose, children, width = 330, footer = null }) {
  const t = useT()
  const titleId = useId()
  const panelRef = useRef(null)

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      panelRef.current?.focus?.()
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  return (
    <>
      <button
        type="button"
        aria-label={t('panel.close', { title })}
        onClick={onClose}
        className="fixed inset-0 z-[69] bg-black/25 xl:hidden"
      />
      <aside
        ref={panelRef}
        tabIndex={-1}
        className="fixed right-0 top-0 z-[70] flex h-full max-w-[calc(100vw-1rem)] flex-col border-l border-zinc-200 bg-white shadow-[-8px_0_30px_rgba(0,0,0,0.06)] outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-none"
        style={{ width }}
        role="dialog"
        aria-labelledby={titleId}
      >
        <div className="flex items-center justify-between px-5 pb-2 pt-4">
          <h2 id={titleId} className="text-[15px] font-semibold text-zinc-900 dark:text-zinc-50">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('panel.close', { title })}
            className="-mr-1 rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X size={17} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">{children}</div>
        {footer}
      </aside>
    </>
  )
}

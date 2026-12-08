import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { SHORTCUT_GROUPS } from '../lib/shortcuts'
import { isApplePlatform } from '../lib/platform'

function Keys({ keys }) {
  const list = isApplePlatform() ? keys.mac : keys.pc
  return (
    <span className="flex shrink-0 items-center gap-1">
      {list.map((key, index) => (
        <kbd
          key={`${key}-${index}`}
          className="min-w-6 rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-center text-[11px] font-medium text-zinc-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400"
        >
          {key}
        </kbd>
      ))}
    </span>
  )
}

export default function ShortcutsDialog({ open, onClose }) {
  const closeRef = useRef(null)

  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    closeRef.current?.focus()
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-dialog-title"
    >
      <button
        type="button"
        aria-label="Close shortcuts"
        className="absolute inset-0 bg-zinc-950/40 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div className="relative flex max-h-[82vh] w-full max-w-sm flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-4 dark:border-zinc-800">
          <h2
            id="shortcuts-dialog-title"
            className="text-base font-semibold text-zinc-900 dark:text-zinc-50"
          >
            Shortcuts
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            title="Close"
          >
            <X size={18} />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-3">
          {SHORTCUT_GROUPS.map((group) => (
            <section key={group.title} className="pb-3 last:pb-1">
              <h3 className="pb-1.5 pt-2 text-xs font-medium text-zinc-400 dark:text-zinc-500">
                {group.title}
              </h3>
              <ul className="space-y-1">
                {group.items.map((item) => (
                  <li
                    key={item.label}
                    className="flex items-center justify-between gap-4 rounded-md px-2 py-1.5 text-sm text-zinc-700 dark:text-zinc-300"
                  >
                    <span>{item.label}</span>
                    <Keys keys={item.keys} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}

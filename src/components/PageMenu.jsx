import { useEffect, useRef, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import clsx from 'clsx'
import { useT } from '../lib/i18n'

const rowClass =
  'flex w-full items-center justify-between gap-2 rounded-md px-3 py-1.5 text-left text-sm text-zinc-600 hover:bg-zinc-100 focus:bg-zinc-100 focus:outline-none dark:text-zinc-200 dark:hover:bg-zinc-800/60 dark:focus:bg-zinc-800/60'

const DOWNLOAD_FORMATS = [
  { id: 'md', labelKey: 'format.md' },
  { id: 'html', labelKey: 'format.html' },
  { id: 'txt', labelKey: 'format.txt' },
  { id: 'jpg', labelKey: 'format.jpg' },
  { id: 'pdf', labelKey: 'format.pdf' },
]

export default function PageMenu({
  page,
  isPinned,
  onTogglePin,
  onRename,
  onHistory,
  onExport,
  onDelete,
  onClose,
  className,
  style,
  hasHistory = true,
}) {
  const t = useT()
  const [submenu, setSubmenu] = useState(null)
  const menuRef = useRef(null)

  useEffect(() => {
    const first = menuRef.current?.querySelector('[role="menuitem"]')
    if (first instanceof HTMLElement) first.focus()
  }, [])

  const handleMenuKeyDown = (e) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
    const items = Array.from(menuRef.current?.querySelectorAll('[role="menuitem"]') || [])
    if (items.length === 0) return
    e.preventDefault()
    const current = items.indexOf(document.activeElement)
    let next = 0
    if (e.key === 'ArrowDown') next = current < 0 ? 0 : (current + 1) % items.length
    else if (e.key === 'ArrowUp') next = current <= 0 ? items.length - 1 : current - 1
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = items.length - 1
    items[next]?.focus()
  }

  const downloadFormats = DOWNLOAD_FORMATS.map((format) => ({
    id: format.id,
    label: t(format.labelKey),
  }))

  const run = (fn) => {
    onClose?.()
    fn?.()
  }

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={t('pageMenu.actions')}
      style={style || { maxHeight: 'calc(100dvh - 4rem)' }}
      className={clsx(
        'z-50 w-44 overflow-y-auto overscroll-contain rounded-xl border border-zinc-200 bg-white p-1 shadow-xl dark:border-zinc-800 dark:bg-zinc-900',
        className
      )}
      onKeyDown={handleMenuKeyDown}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <button type="button" role="menuitem" className={rowClass} onClick={() => run(onTogglePin)}>
        <span>{isPinned ? t('pageMenu.unpin') : t('pageMenu.pin')}</span>
      </button>
      <button type="button" role="menuitem" className={rowClass} onClick={() => run(onRename)}>
        <span>{t('pageMenu.rename')}</span>
      </button>
      {hasHistory && (
        <button type="button" role="menuitem" className={rowClass} onClick={() => run(onHistory)}>
          <span>{t('pageMenu.history')}</span>
        </button>
      )}

      <div>
        <button
          type="button"
          role="menuitem"
          aria-expanded={submenu === 'download'}
          onClick={() => setSubmenu((v) => (v === 'download' ? null : 'download'))}
          className={rowClass}
        >
          <span>{t('pageMenu.download')}</span>
          <ChevronRight
            size={14}
            className={clsx(
              'text-zinc-500 transition-transform dark:text-zinc-400',
              submenu === 'download' && 'rotate-90'
            )}
          />
        </button>
        {submenu === 'download' && (
          <div
            role="group"
            aria-label={t('pageMenu.download')}
            className="mb-1 ml-2 mr-1 space-y-0.5 rounded-lg bg-zinc-50 p-1 dark:bg-zinc-800/60"
          >
            {downloadFormats.map((format) => (
              <button
                key={format.id}
                type="button"
                role="menuitem"
                onClick={() => run(() => onExport?.(format.id, page))}
                className="flex w-full items-center rounded-md px-2.5 py-1.5 text-left text-xs text-zinc-600 hover:bg-zinc-200/60 hover:text-zinc-900 focus:bg-zinc-200/60 focus:outline-none dark:text-zinc-300 dark:hover:bg-zinc-700/60 dark:hover:text-zinc-50"
              >
                {format.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="my-1 h-px bg-zinc-100 dark:bg-zinc-800" aria-hidden />

      <button
        type="button"
        role="menuitem"
        onClick={() => run(onDelete)}
        className="flex w-full items-center rounded-md px-3 py-1.5 text-left text-sm text-red-600 hover:bg-red-50 focus:bg-red-50 focus:outline-none dark:text-red-400 dark:hover:bg-red-950/30 dark:focus:bg-red-950/30"
      >
        {t('pageMenu.delete')}
      </button>
    </div>
  )
}

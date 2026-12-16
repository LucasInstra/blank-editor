import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import clsx from 'clsx'
import { useT } from '../lib/i18n'

const rowClass =
  'flex w-full items-center justify-between gap-2 rounded-md px-3 py-1.5 text-left text-sm text-zinc-600 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800/60'

const DOWNLOAD_FORMATS = [
  { id: 'md', label: 'Markdown' },
  { id: 'html', label: 'HTML' },
  { id: 'txt', label: 'Plain text' },
  { id: 'jpg', label: 'Image (JPG)' },
  { id: 'pdf', label: 'PDF' },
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

  const downloadFormats = DOWNLOAD_FORMATS.map((format) => ({
    ...format,
    label: t(`format.${format.id}`),
  }))

  const run = (fn) => {
    onClose?.()
    fn?.()
  }

  return (
    <div
      role="menu"
      aria-label={t('pageMenu.actions')}
      style={style || { maxHeight: 'calc(100dvh - 4rem)' }}
      className={clsx(
        'z-50 w-44 overflow-y-auto overscroll-contain rounded-xl border border-zinc-200 bg-white p-1 shadow-xl dark:border-zinc-800 dark:bg-zinc-900',
        className
      )}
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
          aria-haspopup="menu"
          aria-expanded={submenu === 'download'}
          className={rowClass}
          onClick={() => setSubmenu(submenu === 'download' ? null : 'download')}
        >
          <span className="flex-1">{t('pageMenu.download')}</span>
          <ChevronRight
            size={14}
            className={clsx('text-zinc-400 transition-transform', submenu === 'download' && 'rotate-90')}
          />
        </button>
        {submenu === 'download' && (
          <div className="mb-1 ml-2 mr-1 mt-0.5 space-y-0.5 rounded-lg bg-zinc-50 p-1 dark:bg-zinc-800/50">
            {downloadFormats.map((format) => (
              <button
                key={format.id}
                type="button"
                role="menuitem"
                className="flex w-full items-center rounded-md px-2.5 py-1.5 text-left text-sm text-zinc-600 hover:bg-white hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                onClick={() => run(() => onExport?.(format.id, page))}
              >
                <span>{format.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="my-1.5 h-px bg-zinc-100 dark:bg-zinc-800" aria-hidden />
      <button
        type="button"
        role="menuitem"
        className="flex w-full items-center rounded-md px-3 py-1.5 text-left text-sm text-red-500 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
        onClick={() => run(onDelete)}
      >
        <span>{t('pageMenu.delete')}</span>
      </button>
    </div>
  )
}

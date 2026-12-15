import { useState } from 'react'
import {
  ChevronRight,
  Download,
  FileCode2,
  FileOutput,
  FileText,
  FileType,
  History,
  Image as ImageIcon,
  Pencil,
  Pin,
  PinOff,
  Trash2,
} from 'lucide-react'
import clsx from 'clsx'

const rowClass =
  'flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'

const DOWNLOAD_FORMATS = [
  { id: 'md', label: 'Markdown', icon: FileCode2 },
  { id: 'html', label: 'HTML', icon: FileType },
  { id: 'txt', label: 'Plain text', icon: FileText },
  { id: 'jpg', label: 'Image (JPG)', icon: ImageIcon },
  { id: 'pdf', label: 'PDF', icon: FileOutput },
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
  const [submenu, setSubmenu] = useState(null)

  const run = (fn) => {
    onClose?.()
    fn?.()
  }

  return (
    <div
      role="menu"
      aria-label="Page actions"
      style={style || { maxHeight: 'calc(100dvh - 4rem)' }}
      className={clsx(
        'z-50 w-56 overflow-y-auto overscroll-contain rounded-xl border border-zinc-200 bg-white p-1 shadow-xl dark:border-zinc-800 dark:bg-zinc-900',
        className
      )}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <button type="button" role="menuitem" className={rowClass} onClick={() => run(onTogglePin)}>
        {isPinned ? <PinOff size={16} /> : <Pin size={16} />}
        <span>{isPinned ? 'Unpin' : 'Pin'}</span>
      </button>
      <button type="button" role="menuitem" className={rowClass} onClick={() => run(onRename)}>
        <Pencil size={16} />
        <span>Rename</span>
      </button>
      {hasHistory && (
        <button type="button" role="menuitem" className={rowClass} onClick={() => run(onHistory)}>
          <History size={16} />
          <span>History</span>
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
          <Download size={16} />
          <span className="flex-1">Download</span>
          <ChevronRight
            size={14}
            className={clsx('text-zinc-400 transition-transform', submenu === 'download' && 'rotate-90')}
          />
        </button>
        {submenu === 'download' && (
          <div className="mb-1 ml-7 mr-1 space-y-0.5 rounded-lg bg-zinc-50 p-1 dark:bg-zinc-800/60">
            {DOWNLOAD_FORMATS.map((format) => {
              const Icon = format.icon
              return (
                <button
                  key={format.id}
                  type="button"
                  role="menuitem"
                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm text-zinc-600 hover:bg-white hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                  onClick={() => run(() => onExport?.(format.id, page))}
                >
                  <Icon size={15} className="text-zinc-400" />
                  <span>{format.label}</span>
                </button>
              )
            })}
          </div>
        )}
      </div>
      <div className="my-1 h-px bg-zinc-100 dark:bg-zinc-800/70" aria-hidden />
      <button
        type="button"
        role="menuitem"
        className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
        onClick={() => run(onDelete)}
      >
        <Trash2 size={16} />
        <span>Delete</span>
      </button>
    </div>
  )
}

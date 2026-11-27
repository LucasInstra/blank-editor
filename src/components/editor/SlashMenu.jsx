import { createPortal } from 'react-dom'
import {
  Code2,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  ListTodo,
  Minus,
  Quote,
  Table,
} from 'lucide-react'
import clsx from 'clsx'

const ICONS = {
  heading1: Heading1,
  heading2: Heading2,
  heading3: Heading3,
  bulletList: List,
  orderedList: ListOrdered,
  taskList: ListTodo,
  blockquote: Quote,
  codeBlock: Code2,
  horizontalRule: Minus,
  table: Table,
}

const MENU_WIDTH = 300
const MENU_MAX_HEIGHT = 340

function getMenuPosition(editor, slash) {
  try {
    const coords = editor.view.coordsAtPos(slash.from)
    const left = Math.min(
      Math.max(coords.left, 12),
      Math.max(12, window.innerWidth - MENU_WIDTH - 12)
    )
    const top = Math.max(
      12,
      Math.min(coords.bottom + 8, window.innerHeight - MENU_MAX_HEIGHT)
    )
    return { top, left }
  } catch {
    return { top: 12, left: 12 }
  }
}

export default function SlashMenu({ editor, slash, results, onHover, onSelect }) {
  if (!slash) return null
  const position = getMenuPosition(editor, slash)

  return createPortal(
    <div
      data-export-hide="true"
      role="listbox"
      aria-label="Commands"
      className="fixed z-[90] max-h-80 w-[300px] overflow-y-auto rounded-xl border border-zinc-200 bg-white p-1 shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
      style={{ top: position.top, left: position.left }}
    >
      {results.length === 0 ? (
        <div className="px-3 py-6 text-center text-sm text-zinc-500">
          No matching commands
        </div>
      ) : (
        results.map((command, index) => {
          const Icon = ICONS[command.id] || List
          const active = index === slash.index
          return (
            <button
              key={command.id}
              type="button"
              role="option"
              aria-selected={active}
              onMouseEnter={() => onHover(index)}
              onMouseDown={(e) => {
                e.preventDefault()
                onSelect(command)
              }}
              className={clsx(
                'flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left',
                active && 'bg-zinc-100 dark:bg-zinc-800'
              )}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
                <Icon size={16} />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium text-zinc-900 dark:text-zinc-100">
                  {command.label}
                </span>
                <span className="block truncate text-xs text-zinc-500 dark:text-zinc-400">
                  {command.description}
                </span>
              </span>
            </button>
          )
        })
      )}
      <div className="mt-1 flex items-center gap-3 border-t border-zinc-100 px-3 py-1.5 text-[11px] text-zinc-400 dark:border-zinc-800">
        <span>↑↓ navigate</span>
        <span>↵ select</span>
        <span>esc dismiss</span>
      </div>
    </div>,
    document.body
  )
}

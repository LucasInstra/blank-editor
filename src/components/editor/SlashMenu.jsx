import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import {
  Code2,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Quote,
  Table,
} from 'lucide-react'
import clsx from 'clsx'
import { GROUP_LABELS } from '../../lib/slashCommands'

const ICONS = {
  heading1: Heading1,
  heading2: Heading2,
  heading3: Heading3,
  bulletList: List,
  orderedList: ListOrdered,
  taskList: ListChecks,
  blockquote: Quote,
  horizontalRule: Minus,
  codeBlock: Code2,
  table: Table,
}

const MENU_WIDTH = 300
const MENU_MAX_HEIGHT = 360

function getMenuPosition(editor, slash) {
  try {
    const coords = editor.view.coordsAtPos(slash.from)
    const left = Math.min(
      Math.max(coords.left, 12),
      Math.max(12, window.innerWidth - MENU_WIDTH - 12)
    )
    const below = coords.bottom + 8
    const top =
      below + MENU_MAX_HEIGHT > window.innerHeight - 12
        ? Math.max(12, coords.top - MENU_MAX_HEIGHT - 8)
        : below
    return { top, left }
  } catch {
    return { top: 12, left: 12 }
  }
}

function groupResults(results) {
  const groups = []
  for (const command of results) {
    const group = command.group || 'more'
    const last = groups[groups.length - 1]
    if (last && last.group === group) last.items.push(command)
    else groups.push({ group, label: GROUP_LABELS[group] || 'More', items: [command] })
  }
  return groups
}

export default function SlashMenu({ editor, slash, results, onHover, onSelect }) {
  const listRef = useRef(null)
  const activeIndex = slash?.index ?? -1
  const resultCount = results.length

  useEffect(() => {
    if (!slash || activeIndex < 0) return
    const list = listRef.current
    if (!list) return
    const selected = list.querySelector('[aria-selected="true"]')
    selected?.scrollIntoView({ block: 'nearest' })
  }, [slash, activeIndex, resultCount])

  if (!slash) return null
  const position = getMenuPosition(editor, slash)
  const groups = groupResults(results)
  let flatIndex = -1

  return createPortal(
    <div
      ref={listRef}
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
        groups.map((group, groupIndex) => (
          <div key={group.group}>
            {groupIndex > 0 && (
              <div className="my-1 h-px bg-zinc-100 dark:bg-zinc-800" aria-hidden />
            )}
            <div className="px-2.5 pb-0.5 pt-1 text-[11px] font-medium text-zinc-400 dark:text-zinc-500">
              {group.label}
            </div>
            {group.items.map((command) => {
              flatIndex += 1
              const index = flatIndex
              const Icon = ICONS[command.id] || List
              const active = index === slash.index
              return (
                <button
                  key={command.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onMouseMove={() => onHover(index)}
                  onMouseDown={(e) => {
                    e.preventDefault()
                    onSelect(command)
                  }}
                  className={clsx(
                    'flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left',
                    active && 'bg-zinc-100 dark:bg-zinc-800'
                  )}
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
                    <Icon size={15} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {command.label}
                    </span>
                    <span className="block truncate text-xs text-zinc-500 dark:text-zinc-400">
                      {command.description}
                    </span>
                  </span>
                  {command.shortcut && (
                    <span className="shrink-0 font-mono text-[11px] text-zinc-400">
                      {command.shortcut}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        ))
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

import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import {
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Minus,
  Quote,
} from 'lucide-react'
import clsx from 'clsx'
import { GROUP_LABELS, GROUP_LABEL_KEYS } from '../../lib/slashCommands'
import { useT } from '../../lib/i18n'

const ICONS = {
  heading1: Heading1,
  heading2: Heading2,
  heading3: Heading3,
  bulletList: List,
  orderedList: ListOrdered,
  blockquote: Quote,
  horizontalRule: Minus,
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

function groupResults(results, t) {
  const groups = []
  for (const command of results) {
    const group = command.group || 'more'
    const last = groups[groups.length - 1]
    const label = GROUP_LABEL_KEYS[group] ? t(GROUP_LABEL_KEYS[group]) : GROUP_LABELS[group] || 'More'
    if (last && last.group === group) last.items.push(command)
    else groups.push({ group, label, items: [command] })
  }
  return groups
}

export default function SlashMenu({ editor, slash, results, onHover, onSelect }) {
  const t = useT()
  const activeOptionRef = useRef(null)

  useEffect(() => {
    activeOptionRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [slash?.index, results.length])

  if (!slash) return null
  const position = getMenuPosition(editor, slash)
  const groups = groupResults(results, t)
  let flatIndex = -1

  return createPortal(
    <div
      data-export-hide="true"
      className="fixed z-[90] w-[300px] overflow-hidden rounded-xl border border-zinc-200 bg-white p-1 shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
      style={{ top: position.top, left: position.left }}
    >
      <div
        role="listbox"
        aria-label={t('editor.fixedToolbar.formatting')}
        className="max-h-72 overflow-y-auto"
      >
        {results.length === 0 ? (
          <div className="px-3 py-6 text-center text-sm text-zinc-500">
            {t('search.nothingFound')}
          </div>
        ) : (
          groups.map((group, groupIndex) => (
            <div key={group.group} role="group" aria-label={group.label}>
              {groupIndex > 0 && (
                <div className="my-1 h-px bg-zinc-100 dark:bg-zinc-800" aria-hidden />
              )}
              <div className="px-2.5 pb-0.5 pt-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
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
                    ref={active ? activeOptionRef : null}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onMouseEnter={() => onHover(index)}
                    onMouseDown={(e) => {
                      e.preventDefault()
                      onSelect(command)
                    }}
                    onClick={() => onSelect(command)}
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
                        {command.labelKey ? t(command.labelKey) : command.label}
                      </span>
                      <span className="block truncate text-xs text-zinc-500 dark:text-zinc-400">
                        {command.descriptionKey ? t(command.descriptionKey) : command.description}
                      </span>
                    </span>
                    {command.shortcut && (
                      <span className="shrink-0 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                        {command.shortcut}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          ))
        )}
      </div>
      <div className="mt-1 border-t border-zinc-100 px-3 py-1.5 text-[11px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
        {t('slash.hint')}
      </div>
    </div>,
    document.body
  )
}

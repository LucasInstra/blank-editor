import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Copy,
  Download,
  Eye,
  FileCode2,
  FilePlus,
  FileText,
  Focus,
  Hash,
  History,
  Keyboard,
  Maximize2,
  PanelLeft,
  Pilcrow,
  Search,
  Settings,
  Share2,
  SpellCheck,
  SunMoon,
} from 'lucide-react'
import clsx from 'clsx'
import { useStore } from '../store/useStore'
import { pageSearchGroups } from '../lib/searchPages'
import { filterCommandActions } from '../lib/commandPalette'
import { useModalFocus } from '../lib/useModalFocus'

const ACTION_ICONS = {
  'new-page': FilePlus,
  'duplicate-page': Copy,
  'sidebar-toggle': PanelLeft,
  history: History,
  preview: Eye,
  share: Share2,
  'export-markdown': Download,
  'focus-mode': Focus,
  'full-screen': Maximize2,
  'toggle-theme': SunMoon,
  'markdown-mode': FileCode2,
  counter: Hash,
  'formatting-toolbar': Pilcrow,
  spellcheck: SpellCheck,
  settings: Settings,
  shortcuts: Keyboard,
}

function HighlightedSnippet({ snippet }) {
  if (!snippet) return null
  const { text, matchRanges } = snippet
  if (!matchRanges || matchRanges.length === 0) {
    return <span className="line-clamp-2">{text}</span>
  }
  const parts = []
  let cursor = 0
  matchRanges.forEach((range, index) => {
    if (range.start > cursor) parts.push(text.slice(cursor, range.start))
    parts.push(
      <mark
        key={`${range.start}-${index}`}
        className="rounded-sm bg-transparent font-medium text-zinc-900 dark:text-zinc-100"
      >
        {text.slice(range.start, range.end)}
      </mark>
    )
    cursor = range.end
  })
  if (cursor < text.length) parts.push(text.slice(cursor))
  return <span className="line-clamp-2">{parts}</span>
}

function SearchDialogContent({ onClose, onAction }) {
  const pages = useStore((s) => s.pages)
  const activePageId = useStore((s) => s.activePageId)
  const setActivePage = useStore((s) => s.setActivePage)
  const [query, setQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const inputRef = useRef(null)
  const listRef = useRef(null)

  const trimmedQuery = query.trim()
  const actionOnly = trimmedQuery.startsWith('>')
  const actionQuery = actionOnly ? trimmedQuery.slice(1).trim() : trimmedQuery

  const pageGroups = useMemo(
    () =>
      actionOnly
        ? []
        : pageSearchGroups(pages, trimmedQuery, { currentPageId: activePageId }),
    [pages, trimmedQuery, activePageId, actionOnly]
  )
  const actionItems = useMemo(
    () =>
      onAction
        ? filterCommandActions(actionQuery, {
            quick: !actionOnly && trimmedQuery.length === 0,
          })
        : [],
    [actionQuery, actionOnly, trimmedQuery, onAction]
  )
  const groups = useMemo(() => {
    const next = pageGroups.map((group) => ({
      label: group.label,
      rows: group.rows.map((row) => ({
        ...row,
        type: 'page',
        rowKey: `page-${row.pageId}`,
      })),
    }))
    if (actionItems.length > 0) {
      next.push({
        label: !actionOnly && trimmedQuery.length === 0 ? 'Quick actions' : 'Actions',
        rows: actionItems.map((action) => ({
          type: 'action',
          rowKey: `action-${action.id}`,
          actionId: action.id,
          label: action.label,
        })),
      })
    }
    return next
  }, [pageGroups, actionItems, actionOnly, trimmedQuery])
  const rows = useMemo(() => groups.flatMap((group) => group.rows), [groups])
  const hasQuery = trimmedQuery.length > 0

  useEffect(() => {
    const list = listRef.current
    if (!list) return
    const selected = list.querySelector('[data-selected="true"]')
    selected?.scrollIntoView({ block: 'nearest' })
  }, [selectedIndex, rows])

  // Focus is trapped inside; first Escape clears the query, the next closes.
  const dialogRef = useModalFocus(onClose, {
    onEscape: () => {
      if (query.length > 0) {
        setQuery('')
        setSelectedIndex(0)
      } else {
        onClose()
      }
    },
  })

  const choose = (row) => {
    if (!row) return
    if (row.type === 'action') {
      onClose()
      onAction?.(row.actionId)
      return
    }
    setActivePage(row.pageId)
    onClose()
  }

  const onInputKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (rows.length) setSelectedIndex((index) => (index + 1) % rows.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (rows.length) setSelectedIndex((index) => (index - 1 + rows.length) % rows.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      choose(rows[selectedIndex])
    } else if (e.key === 'Tab') {
      e.preventDefault()
    }
  }

  let flatIndex = -1

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center px-3 pt-[max(0.75rem,12dvh)] sm:px-6 sm:pt-[12vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Search pages"
    >
      <button
        type="button"
        aria-label="Close search"
        className="absolute inset-0 bg-zinc-950/30 backdrop-blur-[1px]"
        onClick={onClose}
      />
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="relative flex max-h-[calc(88dvh-0.75rem)] w-full max-w-[36rem] flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl outline-none dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div className="flex shrink-0 items-center gap-3 border-b border-zinc-100 px-4 dark:border-zinc-800">
          <Search size={16} className="shrink-0 text-zinc-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setSelectedIndex(0)
            }}
            onKeyDown={onInputKeyDown}
            placeholder={
              actionOnly ? 'Type a command' : 'Search pages, or type > for commands'
            }
            aria-label="Search pages and commands"
            enterKeyHint="search"
            className="w-full min-w-0 bg-transparent py-3.5 text-base text-zinc-900 placeholder:text-zinc-400 focus:outline-none sm:text-sm dark:text-zinc-100"
          />
        </div>

        <div ref={listRef} className="min-h-0 max-h-[55dvh] flex-1 overflow-y-auto overscroll-contain p-1.5">
          {rows.length === 0 ? (
            <div className="px-4 py-10 text-center">
              {hasQuery ? (
                <>
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
                    Nothing found
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    {actionOnly ? 'Try another command' : 'Try another search term'}
                  </p>
                </>
              ) : (
                <>
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
                    Nothing recent yet
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">Start writing, or search above</p>
                </>
              )}
            </div>
          ) : (
            groups.map((group) => (
              <div key={group.label} className="mb-2 last:mb-0">
                <div className="px-2.5 pb-1 pt-1.5 text-[11px] font-medium text-zinc-400 dark:text-zinc-500">
                  {group.label}
                </div>
                <ul>
                  {group.rows.map((row) => {
                    flatIndex += 1
                    const index = flatIndex
                    const selected = index === selectedIndex
                    const isAction = row.type === 'action'
                    const Icon = isAction
                      ? ACTION_ICONS[row.actionId] || Search
                      : FileText
                    return (
                      <li key={row.rowKey}>
                        <button
                          type="button"
                          data-selected={selected ? 'true' : undefined}
                          onMouseEnter={() => setSelectedIndex(index)}
                          onClick={() => choose(row)}
                          className={clsx(
                            'flex w-full items-start gap-3 rounded-xl px-2.5 py-2 text-left',
                            selected
                              ? 'bg-zinc-100 dark:bg-zinc-800'
                              : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                          )}
                        >
                          <Icon size={15} className="mt-0.5 shrink-0 text-zinc-400" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                              {row.label}
                            </span>
                            {row.snippet && (
                              <span className="mt-0.5 block text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                                <HighlightedSnippet snippet={row.snippet} />
                              </span>
                            )}
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))
          )}
        </div>

        <div className="flex shrink-0 items-center gap-3 border-t border-zinc-100 px-4 py-2 text-[11px] text-zinc-400 dark:border-zinc-800">
          <span>↑↓ navigate</span>
          <span>↵ open</span>
          <span>esc close</span>
          <span className="ml-auto hidden sm:inline">&gt; commands</span>
        </div>
      </div>
    </div>
  )
}

export default function SearchDialog({ open, onClose, onAction }) {
  if (!open) return null
  return <SearchDialogContent onClose={onClose} onAction={onAction} />
}

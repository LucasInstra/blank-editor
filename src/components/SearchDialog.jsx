import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { FileText, Search } from 'lucide-react'
import clsx from 'clsx'
import { useStore } from '../store/useStore'
import { pageSearchGroups } from '../lib/searchPages'
import { useT } from '../lib/i18n'
import { useModalFocus } from '../lib/useModalFocus'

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

function SearchDialogContent({ onClose }) {
  const t = useT()
  const listboxId = useId()
  const pages = useStore((s) => s.pages)
  const activePageId = useStore((s) => s.activePageId)
  const setActivePage = useStore((s) => s.setActivePage)
  const [query, setQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const listRef = useRef(null)
  const lastPointerPosRef = useRef({ x: -1, y: -1 })

  const groups = useMemo(
    () => pageSearchGroups(pages, query, { currentPageId: activePageId }),
    [pages, query, activePageId]
  )
  const rows = useMemo(() => groups.flatMap((group) => group.rows), [groups])
  const safeIndex = rows.length > 0 ? Math.min(selectedIndex, rows.length - 1) : -1
  const activeOptionId = safeIndex >= 0 ? `${listboxId}-opt-${safeIndex}` : undefined
  const hasQuery = query.trim().length > 0

  useEffect(() => {
    const list = listRef.current
    if (!list) return
    const selected = list.querySelector('[data-selected="true"]')
    selected?.scrollIntoView({ block: 'nearest' })
  }, [safeIndex, rows])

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
    setActivePage(row.pageId)
    onClose()
  }

  const onInputKeyDown = (e) => {
    if (e.nativeEvent?.isComposing || e.isComposing || e.keyCode === 229) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (rows.length) setSelectedIndex((index) => (index + 1) % rows.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (rows.length) setSelectedIndex((index) => (index - 1 + rows.length) % rows.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (safeIndex >= 0) choose(rows[safeIndex])
    } else if (e.key === 'Tab') {
      e.preventDefault()
    }
  }

  let flatIndex = -1
  const localizeGroupLabel = (label) => {
    if (label === 'Recent') return t('search.recent')
    if (label === 'This page') return t('search.thisPage')
    if (label === 'Other pages') return t('search.otherPages')
    if (label === 'Pages') return t('search.pages')
    return label
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center px-3 pt-[max(0.75rem,12dvh)] sm:px-6 sm:pt-[12vh]"
      role="dialog"
      aria-modal="true"
      aria-label={t('search.aria')}
    >
      <button
        type="button"
        aria-label={t('search.close')}
        className="absolute inset-0 bg-zinc-950/30 backdrop-blur-[1px]"
        onClick={onClose}
      />
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="relative flex max-h-[calc(88dvh-0.75rem)] w-full max-w-[36rem] flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl outline-none dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div className="flex shrink-0 items-center gap-3 border-b border-zinc-100 px-4 dark:border-zinc-800">
          <Search size={16} className="shrink-0 text-zinc-500 dark:text-zinc-400" />
          <input
            type="text"
            role="combobox"
            aria-expanded={rows.length > 0}
            aria-controls={listboxId}
            aria-activedescendant={activeOptionId}
            aria-autocomplete="list"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setSelectedIndex(0)
            }}
            onKeyDown={onInputKeyDown}
            placeholder={t('search.placeholder')}
            aria-label={t('search.placeholder')}
            enterKeyHint="search"
            className="w-full min-w-0 bg-transparent py-3.5 text-base text-zinc-900 placeholder:text-zinc-500 focus:outline-none sm:text-sm dark:text-zinc-100 dark:placeholder:text-zinc-400"
          />
        </div>

        <div
          ref={listRef}
          id={listboxId}
          role="listbox"
          aria-label={t('search.aria')}
          className="min-h-0 max-h-[55dvh] flex-1 overflow-y-auto overscroll-contain p-1.5"
        >
          {rows.length === 0 ? (
            <div className="px-4 py-10 text-center">
              {hasQuery ? (
                <>
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
                    {t('search.nothingFound')}
                  </p>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    {t('search.tryAnother')}
                  </p>
                </>
              ) : (
                <>
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
                    {t('search.nothingRecent')}
                  </p>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    {t('search.startWriting')}
                  </p>
                </>
              )}
            </div>
          ) : (
            groups.map((group) => (
              <div
                key={group.label}
                role="group"
                aria-label={localizeGroupLabel(group.label)}
                className="mb-2 last:mb-0"
              >
                <div className="px-2.5 pb-1 pt-1.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  {localizeGroupLabel(group.label)}
                </div>
                <div className="space-y-0.5">
                  {group.rows.map((row) => {
                    flatIndex += 1
                    const index = flatIndex
                    const selected = index === safeIndex
                    const label = row.label === 'Untitled' ? t('common.untitled') : row.label
                    return (
                      <button
                        key={`${group.label}-${row.pageId}`}
                        id={`${listboxId}-opt-${index}`}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        data-selected={selected ? 'true' : undefined}
                        onMouseMove={(e) => {
                          const prev = lastPointerPosRef.current
                          if (prev.x === e.clientX && prev.y === e.clientY) return
                          lastPointerPosRef.current = { x: e.clientX, y: e.clientY }
                          setSelectedIndex(index)
                        }}
                        onClick={() => choose(row)}
                        className={clsx(
                          'flex w-full items-start gap-3 rounded-xl px-2.5 py-2 text-left',
                          selected
                            ? 'bg-zinc-100 dark:bg-zinc-800'
                            : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                        )}
                      >
                        <FileText size={15} className="mt-0.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                            {label}
                          </span>
                          {row.snippet && (
                            <span className="mt-0.5 block text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                              <HighlightedSnippet snippet={row.snippet} />
                            </span>
                          )}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="flex shrink-0 items-center gap-3 border-t border-zinc-100 px-4 py-2 text-[11px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
          <span>↑↓ {t('search.navigate')}</span>
          <span>↵ {t('search.open')}</span>
          <span>{t('search.closeKey')}</span>
        </div>
      </div>
    </div>
  )
}

export default function SearchDialog({ open, onClose }) {
  if (!open) return null
  return <SearchDialogContent onClose={onClose} />
}

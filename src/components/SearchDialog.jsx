import { useEffect, useMemo, useRef, useState } from 'react'
import { FileText, Plus, Search } from 'lucide-react'
import clsx from 'clsx'
import { useStore } from '../store/useStore'
import { pagePreview, searchPages } from '../lib/searchPages'

function SearchDialogContent({ onClose }) {
  const pages = useStore((s) => s.pages)
  const activePageId = useStore((s) => s.activePageId)
  const setActivePage = useStore((s) => s.setActivePage)
  const addPage = useStore((s) => s.addPage)
  const [query, setQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const inputRef = useRef(null)

  const results = useMemo(() => searchPages(pages, query), [pages, query])
  const hasQuery = query.trim().length > 0
  const items = useMemo(() => {
    const pageItems = results.map((page) => ({ type: 'page', page }))
    if (hasQuery) return pageItems
    return [{ type: 'new' }, ...pageItems]
  }, [results, hasQuery])

  useEffect(() => {
    const frame = requestAnimationFrame(() => inputRef.current?.focus())
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  const choose = (item) => {
    if (!item) return
    if (item.type === 'new') {
      addPage()
    } else {
      setActivePage(item.page.id)
    }
    onClose()
  }

  const onInputKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (items.length) setSelectedIndex((index) => (index + 1) % items.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (items.length) {
        setSelectedIndex((index) => (index - 1 + items.length) % items.length)
      }
    } else if (e.key === 'Enter') {
      e.preventDefault()
      choose(items[selectedIndex])
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center px-4 pt-[12vh]"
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
      <div className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center gap-3 border-b border-zinc-100 px-4 dark:border-zinc-800">
          <Search size={18} className="shrink-0 text-zinc-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setSelectedIndex(0)
            }}
            onKeyDown={onInputKeyDown}
            placeholder="Search pages"
            aria-label="Search pages"
            className="w-full bg-transparent py-3.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100"
          />
        </div>
        <div className="max-h-[55vh] overflow-y-auto p-2">
          {items.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
                Nothing found
              </p>
              <p className="mt-1 text-xs text-zinc-500">Try another search term</p>
            </div>
          ) : (
            <ul>
              {items.map((item, index) => {
                const selected = index === selectedIndex
                if (item.type === 'new') {
                  return (
                    <li key="new-page">
                      <button
                        type="button"
                        onMouseEnter={() => setSelectedIndex(index)}
                        onClick={() => choose(item)}
                        className={clsx(
                          'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm',
                          selected
                            ? 'bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100'
                            : 'text-zinc-600 dark:text-zinc-400'
                        )}
                      >
                        <Plus size={16} className="shrink-0" />
                        <span className="flex-1">New page</span>
                      </button>
                    </li>
                  )
                }
                const page = item.page
                return (
                  <li key={page.id}>
                    <button
                      type="button"
                      onMouseEnter={() => setSelectedIndex(index)}
                      onClick={() => choose(item)}
                      className={clsx(
                        'flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left',
                        selected
                          ? 'bg-zinc-100 dark:bg-zinc-800'
                          : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                      )}
                    >
                      <FileText size={16} className="mt-0.5 shrink-0 text-zinc-400" />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                            {page.title?.trim() || 'Untitled Page'}
                          </span>
                          {page.id === activePageId && (
                            <span className="shrink-0 rounded bg-zinc-200 px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 dark:bg-zinc-700 dark:text-zinc-300">
                              Current
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-zinc-500 dark:text-zinc-400">
                          {pagePreview(page)}
                        </span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
        <div className="flex items-center gap-3 border-t border-zinc-100 px-4 py-2 text-[11px] text-zinc-400 dark:border-zinc-800">
          <span>↑↓ navigate</span>
          <span>↵ open</span>
          <span>esc close</span>
        </div>
      </div>
    </div>
  )
}

export default function SearchDialog({ open, onClose }) {
  if (!open) return null
  return <SearchDialogContent onClose={onClose} />
}

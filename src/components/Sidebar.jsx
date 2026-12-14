import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Check,
  History as HistoryIcon,
  MoreHorizontal,
  Plus,
  Search,
  SlidersHorizontal,
} from 'lucide-react'
import clsx from 'clsx'
import { useStore } from '../store/useStore'
import PageMenu from './PageMenu'
import { shortcutLabel } from '../lib/platform'
import { groupPagesByDate } from '../lib/pageGroups'

const NEW_PAGE_KEYS = { mac: ['⌘', '⇧', 'O'], pc: ['Ctrl', 'Shift', 'O'] }

export default function Sidebar({
  onExportPage,
  onOpenHistory,
  onRequestDelete,
  onOpenSearch,
}) {
  const {
    pages,
    activePageId,
    addPage,
    setActivePage,
    renamePage,
    pinPage,
    unpinPage,
    reorderPages,
    isSidebarOpen,
    toggleSidebar,
    groupPagesBy,
    setGroupPagesBy,
  } = useStore()

  const [editingPageId, setEditingPageId] = useState(null)
  const [editTitle, setEditTitle] = useState('')
  const [menu, setMenu] = useState(null)
  const [displayMenuOpen, setDisplayMenuOpen] = useState(false)
  const [dragId, setDragId] = useState(null)
  const [dropTarget, setDropTarget] = useState(null)
  const inputRef = useRef(null)
  const listRef = useRef(null)

  useEffect(() => {
    if (editingPageId && inputRef.current) {
      inputRef.current.focus()
      inputRef.current.select()
    }
  }, [editingPageId])

  useEffect(() => {
    if (!menu) return
    const close = () => setMenu(null)
    window.addEventListener('resize', close)
    window.addEventListener('scroll', close, true)
    return () => {
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', close, true)
    }
  }, [menu])

  // Escape closes sidebar menus before the global ladder (preview, panels, focus).
  useEffect(() => {
    if (!menu && !displayMenuOpen) return
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      if (menu) setMenu(null)
      else setDisplayMenuOpen(false)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [menu, displayMenuOpen])

  const { pinned, unpinned } = useMemo(() => {
    const pin = []
    const rest = []
    for (const page of pages) {
      if (page.pinnedAt) pin.push(page)
      else rest.push(page)
    }
    rest.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    return { pinned: pin, unpinned: rest }
  }, [pages])

  const groupedUnpinned = useMemo(() => {
    if (groupPagesBy !== 'date') return null
    return groupPagesByDate(unpinned)
  }, [unpinned, groupPagesBy])

  const visibleIds = useMemo(
    () => [...pinned, ...unpinned].map((p) => p.id),
    [pinned, unpinned]
  )

  if (!isSidebarOpen) return null

  const startEditing = (page) => {
    setEditingPageId(page.id)
    setEditTitle(page.title || '')
  }

  const commitEditing = () => {
    if (!editingPageId) return
    renamePage(editingPageId, editTitle)
    setEditingPageId(null)
    setEditTitle('')
  }

  const cancelEditing = () => {
    setEditingPageId(null)
    setEditTitle('')
  }

  const openRowMenu = (e, page) => {
    e.stopPropagation()
    const rect = e.currentTarget.getBoundingClientRect()
    const width = 224
    const left = Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8))
    const top = Math.min(rect.bottom + 4, window.innerHeight - 320)
    setMenu({ page, left, top: Math.max(8, top) })
  }

  const handleListKeyDown = (e) => {
    if (e.target !== e.currentTarget) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
      if (visibleIds.length === 0) return
      e.preventDefault()
      const current = visibleIds.indexOf(activePageId)
      let next = current
      if (e.key === 'ArrowDown') next = current === -1 ? 0 : Math.min(visibleIds.length - 1, current + 1)
      else if (e.key === 'ArrowUp') next = current === -1 ? visibleIds.length - 1 : Math.max(0, current - 1)
      else if (e.key === 'Home') next = 0
      else if (e.key === 'End') next = visibleIds.length - 1
      if (next !== current) setActivePage(visibleIds[next])
      return
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      addPage()
      return
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && activePageId) {
      e.preventDefault()
      onRequestDelete?.(activePageId)
    }
  }

  const clearDrag = () => {
    setDragId(null)
    setDropTarget(null)
  }

  const onRowDrop = (e, targetPage) => {
    e.preventDefault()
    e.stopPropagation()
    const dragged = dragId || e.dataTransfer?.getData('text/plain')
    clearDrag()
    if (!dragged || dragged === targetPage.id) return
    const draggedPage = pages.find((p) => p.id === dragged)
    if (!draggedPage) return
    const draggedPinned = Boolean(draggedPage.pinnedAt)
    const targetPinned = Boolean(targetPage.pinnedAt)
    if (draggedPinned && targetPinned) {
      reorderPages(dragged, targetPage.id)
    } else if (draggedPinned && !targetPinned) {
      unpinPage(dragged)
    } else if (!draggedPinned && targetPinned) {
      pinPage(dragged)
    }
  }

  const renderRow = (page) => {
    const isActive = page.id === activePageId
    const isEditing = editingPageId === page.id
    return (
      <div
        key={page.id}
        id={`sidebar-page-${page.id}`}
        role="option"
        aria-selected={isActive}
        draggable={!isEditing}
        onDragStart={(e) => {
          setDragId(page.id)
          e.dataTransfer.effectAllowed = 'move'
          e.dataTransfer.setData('text/plain', page.id)
        }}
        onDragEnd={clearDrag}
        onDragOver={(e) => {
          if (!dragId) return
          const draggedPage = pages.find((p) => p.id === dragId)
          if (!draggedPage?.pinnedAt || !page.pinnedAt) return
          e.preventDefault()
          if (dropTarget !== page.id) setDropTarget(page.id)
        }}
        onDrop={(e) => onRowDrop(e, page)}
        onClick={() => {
          if (!isEditing) setActivePage(page.id)
        }}
        className={clsx(
          'group flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2 text-sm transition-colors',
          isActive
            ? 'bg-zinc-200/80 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-50'
            : 'text-zinc-600 hover:bg-zinc-200/50 dark:text-zinc-400 dark:hover:bg-zinc-800/60',
          dropTarget === page.id && dragId && dragId !== page.id && 'ring-2 ring-blue-400/70'
        )}
      >
        {isEditing ? (
          <input
            ref={inputRef}
            type="text"
            value={editTitle}
            aria-label="Page title"
            onChange={(e) => setEditTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                e.stopPropagation()
                commitEditing()
              } else if (e.key === 'Escape') {
                e.preventDefault()
                e.stopPropagation()
                cancelEditing()
              }
            }}
            onBlur={commitEditing}
            onClick={(e) => e.stopPropagation()}
            className="min-w-0 flex-1 rounded border border-zinc-300 bg-white px-1.5 py-0.5 text-xs text-zinc-900 outline-none focus:border-zinc-500 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100"
          />
        ) : (
          <span className="min-w-0 flex-1 truncate" title={page.title?.trim() || 'Untitled'}>
            {page.title?.trim() || 'Untitled'}
          </span>
        )}
        {!isEditing && (
          <button
            type="button"
            aria-label={`Page actions for ${page.title?.trim() || 'Untitled'}`}
            onClick={(e) => openRowMenu(e, page)}
            className={clsx(
              'flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-zinc-400 transition-opacity hover:bg-zinc-300/60 hover:text-zinc-700 dark:hover:bg-zinc-700 dark:hover:text-zinc-200',
              menu?.page.id === page.id
                ? 'opacity-100'
                : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100'
            )}
          >
            <MoreHorizontal size={15} />
          </button>
        )}
      </div>
    )
  }

  return (
    <>
      <button
        type="button"
        aria-label="Close sidebar"
        className="fixed inset-0 z-40 bg-black/40 md:hidden"
        onClick={toggleSidebar}
      />
      <aside
        className="fixed inset-y-0 left-0 z-50 flex w-[260px] flex-col border-r border-zinc-200 bg-[#fbfaf8] text-sm text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
        data-testid="sidebar"
      >
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-2.5 pb-2 pt-3.5">
          <div className="px-0.5">
            <button
              type="button"
              onClick={() => addPage()}
              className="group/new flex h-9 w-full items-center gap-2 rounded-lg border border-zinc-200 bg-white px-2 text-left text-sm text-zinc-600 transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800/60"
            >
              <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-blue-500 text-white">
                <Plus size={12} strokeWidth={3} />
              </span>
              <span className="min-w-0 flex-1 truncate">New page</span>
              <span className="hidden text-[11px] text-zinc-400 opacity-0 transition-opacity group-hover/new:opacity-100 md:inline">
                {shortcutLabel(NEW_PAGE_KEYS)}
              </span>
            </button>
          </div>

          {pages.length === 0 ? (
            <div>
              <div className="px-2 pb-1 text-xs text-zinc-400 dark:text-zinc-500">Pages</div>
              <p className="px-2 py-1 text-xs text-zinc-400">Your pages will appear here</p>
            </div>
          ) : (
            <div
              ref={listRef}
              role="listbox"
              aria-label="Pages"
              tabIndex={0}
              onKeyDown={handleListKeyDown}
              className="flex flex-col gap-3 rounded-md outline-none"
            >
              {(pinned.length > 0 || (dragId && unpinned.length > 0)) && (
                <section
                  onDragOver={(e) => {
                    if (dragId) e.preventDefault()
                  }}
                  onDrop={(e) => {
                    e.preventDefault()
                    const dragged =
                      dragId || e.dataTransfer?.getData('text/plain')
                    const draggedPage = pages.find((p) => p.id === dragged)
                    clearDrag()
                    if (draggedPage && !draggedPage.pinnedAt) pinPage(draggedPage.id)
                  }}
                >
                  <div className="px-2 pb-1 text-xs text-zinc-400 dark:text-zinc-500">Pinned</div>
                  {pinned.length > 0 ? (
                    <div className="space-y-px">
                      {pinned.map((page) => renderRow(page))}
                    </div>
                  ) : (
                    <div className="mx-1 rounded-lg border border-dashed border-zinc-300 px-2 py-2 text-xs text-zinc-400 dark:border-zinc-700">
                      Drop here to pin
                    </div>
                  )}
                </section>
              )}

              <section
                onDragOver={(e) => {
                  if (dragId) e.preventDefault()
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  const dragged = dragId || e.dataTransfer?.getData('text/plain')
                  const draggedPage = pages.find((p) => p.id === dragged)
                  clearDrag()
                  if (draggedPage?.pinnedAt) unpinPage(draggedPage.id)
                }}
              >
                <div className="relative flex items-center justify-between px-2 pb-1">
                  <span className="text-xs text-zinc-400 dark:text-zinc-500">Pages</span>
                  <button
                    type="button"
                    aria-label="Pages display options"
                    title="Display options"
                    onClick={() => setDisplayMenuOpen((v) => !v)}
                    className="rounded p-1 text-zinc-400 hover:bg-zinc-200/60 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                  >
                    <SlidersHorizontal size={13} />
                  </button>
                  {displayMenuOpen && (
                    <>
                      <button
                        type="button"
                        aria-label="Close display options"
                        className="fixed inset-0 z-40 cursor-default"
                        onClick={() => setDisplayMenuOpen(false)}
                      />
                      <div className="absolute right-0 top-6 z-50 w-40 rounded-xl border border-zinc-200 bg-white p-1 shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
                        <div className="px-2.5 py-1 text-[11px] font-medium uppercase tracking-wide text-zinc-400">
                          Group by
                        </div>
                        {[
                          { id: 'none', label: 'None' },
                          { id: 'date', label: 'Date' },
                        ].map((option) => (
                          <button
                            key={option.id}
                            type="button"
                            onClick={() => {
                              setGroupPagesBy(option.id)
                              setDisplayMenuOpen(false)
                            }}
                            className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-sm text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
                          >
                            <span>{option.label}</span>
                            {groupPagesBy === option.id && <Check size={14} />}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>

                {unpinned.length === 0 ? (
                  <p className="h-8 px-2 text-xs leading-8 text-zinc-400">
                    {pinned.length > 0 ? 'Drag a pin here to unpin it' : 'Your pages will appear here'}
                  </p>
                ) : groupedUnpinned ? (
                  <div className="space-y-3">
                    {groupedUnpinned.map((group) => (
                      <div key={group.label}>
                        <div className="px-2 pb-1 text-xs text-zinc-400 dark:text-zinc-500">
                          {group.label}
                        </div>
                        <div className="space-y-px">
                          {group.pages.map((page) => renderRow(page))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-px">
                    {unpinned.map((page) => renderRow(page))}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 border-t border-zinc-200/70 px-2.5 py-2.5 dark:border-zinc-800">
          <div className="min-w-0 flex-1 truncate text-xs text-zinc-400 dark:text-zinc-500">
            {pages.length} {pages.length === 1 ? 'page' : 'pages'} · saved locally
          </div>
          <button
            type="button"
            aria-label="Search"
            title={`Search (${shortcutLabel({ mac: ['⌘', 'K'], pc: ['Ctrl', 'K'] })})`}
            onClick={() => onOpenSearch?.()}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-zinc-200/60 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <Search size={16} />
          </button>
          <button
            type="button"
            aria-label="Version history"
            title="Version history"
            onClick={() => onOpenHistory?.(activePageId)}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-zinc-200/60 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <HistoryIcon size={16} />
          </button>
        </div>
      </aside>

      {menu &&
        createPortal(
          <>
            <button
              type="button"
              aria-label="Close page menu"
              className="fixed inset-0 z-[55] cursor-default"
              onClick={() => setMenu(null)}
            />
            <div className="fixed z-[56]" style={{ top: menu.top, left: menu.left }}>
              <PageMenu
                page={menu.page}
                isPinned={Boolean(menu.page.pinnedAt)}
                onClose={() => setMenu(null)}
                onTogglePin={() =>
                  menu.page.pinnedAt ? unpinPage(menu.page.id) : pinPage(menu.page.id)
                }
                onRename={() => startEditing(menu.page)}
                onHistory={() => onOpenHistory?.(menu.page.id)}
                onExport={(format, page) => onExportPage?.(format, page)}
                onDelete={() => onRequestDelete?.(menu.page.id)}
              />
            </div>
          </>,
          document.body
        )}
    </>
  )
}

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { MoreHorizontal, Plus, Search } from 'lucide-react'
import clsx from 'clsx'
import { useStore, isEmptyDraftPage } from '../store/useStore'
import { resolveAccountProfile } from '../lib/accountProfile'
import PageMenu from './PageMenu'
import { registerEscape } from '../lib/escapeStack'
import { useT } from '../lib/i18n'

const ACCOUNT_MENU_ROW =
  'flex w-full items-center rounded-md px-3 py-2 text-left text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-zinc-800/60'

export default function Sidebar({
  onExportPage,
  onOpenHistory,
  onRequestDelete,
  onOpenSearch,
  onOpenAccount,
  onExportAll,
}) {
  const t = useT()
  const pages = useStore((s) => s.pages)
  const activePageId = useStore((s) => s.activePageId)
  const addPage = useStore((s) => s.addPage)
  const setActivePage = useStore((s) => s.setActivePage)
  const renamePage = useStore((s) => s.renamePage)
  const pinPage = useStore((s) => s.pinPage)
  const unpinPage = useStore((s) => s.unpinPage)
  const reorderPages = useStore((s) => s.reorderPages)
  const isSidebarOpen = useStore((s) => s.isSidebarOpen)
  const toggleSidebar = useStore((s) => s.toggleSidebar)
  const profileName = useStore((s) => s.profileName)
  const profileAvatar = useStore((s) => s.profileAvatar)
  const accountUser = useStore((s) => s.accountUser)
  const accountProfiles = useStore((s) => s.accountProfiles)

  const [editingPageId, setEditingPageId] = useState(null)
  const [editTitle, setEditTitle] = useState('')
  const [menu, setMenu] = useState(null)
  const [accountMenu, setAccountMenu] = useState(false)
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

  // Escape closes sidebar menus and inline rename before lower layers.
  useEffect(() => {
    if (!menu && !accountMenu) return undefined
    return registerEscape(() => {
      if (menu) setMenu(null)
      else setAccountMenu(false)
    })
  }, [menu, accountMenu])

  useEffect(() => {
    if (!editingPageId) return undefined
    return registerEscape(() => {
      setEditingPageId(null)
      setEditTitle('')
    })
  }, [editingPageId])

  const pinned = []
  const unpinned = []
  for (const page of pages) {
    if (isEmptyDraftPage(page)) continue
    if (page.pinnedAt) pinned.push(page)
    else unpinned.push(page)
  }
  unpinned.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))

  const hasListedPages = pinned.length > 0 || unpinned.length > 0
  const visibleIds = [...pinned, ...unpinned].map((p) => p.id)

  if (!isSidebarOpen) return null

  const signedInProfile = resolveAccountProfile(accountUser, accountProfiles)
  const displayName = accountUser
    ? signedInProfile?.name || accountUser.login || t('common.account')
    : profileName.trim() || t('common.localProfile')
  const displayAvatar = accountUser ? signedInProfile?.avatar || null : profileAvatar || null
  const isLocalProfile = !accountUser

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

  const handleNewPage = () => {
    const active = pages.find((p) => p.id === activePageId)
    const reusesActiveDraft = isEmptyDraftPage(active)
    addPage()
    if (reusesActiveDraft) {
      requestAnimationFrame(() => {
        const target = document.querySelector(
          '.ProseMirror, textarea[data-testid="markdown-source"], textarea.editor-source'
        )
        target?.focus()
      })
    }
  }

  const openRowMenu = (e, page) => {
    e.stopPropagation()
    const rect = e.currentTarget.getBoundingClientRect()
    const width = 176
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))
    const top = Math.min(rect.bottom + 4, window.innerHeight - 240)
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
      handleNewPage()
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
            aria-label={t('sidebar.pageTitle')}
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
            className="min-w-0 flex-1 rounded border border-zinc-300 bg-white px-1.5 py-0.5 text-base text-zinc-900 outline-none focus:border-zinc-500 md:text-xs dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100"
          />
        ) : (
          <span
            className="min-w-0 flex-1 truncate"
            title={page.title?.trim() || t('sidebar.pageTitleFallback')}
          >
            {page.title?.trim() || t('sidebar.pageTitleFallback')}
          </span>
        )}
        {!isEditing && (
          <button
            type="button"
            aria-label={t('sidebar.pageActions', {
              title: page.title?.trim() || t('sidebar.pageTitleFallback'),
            })}
            onClick={(e) => openRowMenu(e, page)}
            className={clsx(
              'flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-zinc-400 transition-opacity hover:bg-zinc-300/60 hover:text-zinc-700 dark:hover:bg-zinc-700 dark:hover:text-zinc-200',
              menu?.page.id === page.id
                ? 'opacity-100'
                : 'opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 md:focus-visible:opacity-100'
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
        aria-label={t('sidebar.closeSidebar')}
        className="fixed inset-0 z-[53] bg-black/40 md:hidden"
        onClick={toggleSidebar}
      />
      <aside
        className="fixed inset-y-0 left-0 z-[54] flex w-[260px] flex-col border-r border-zinc-200 bg-[#fbfaf8] text-sm text-zinc-900 dark:border-dashed dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-50"
        data-testid="sidebar"
      >
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-3.5 pb-2 pt-12">
          <div className="px-0.5">
            <button
              type="button"
              data-testid="new-page"
              onClick={handleNewPage}
              className="group/new flex h-9 w-full items-center gap-2 rounded-lg border border-zinc-200 bg-white px-2 text-left text-sm text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-50 dark:hover:bg-zinc-800/60"
            >
              <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-blue-500 text-white">
                <Plus size={12} strokeWidth={3} />
              </span>
              <span className="min-w-0 flex-1 truncate">{t('sidebar.newPage')}</span>
            </button>
          </div>

          {!hasListedPages ? (
            <div>
              <div className="px-2 pb-1 text-xs text-zinc-400 dark:text-zinc-500">
                {t('sidebar.pages')}
              </div>
              <p className="px-2 py-1 text-xs text-zinc-400 dark:text-zinc-500">
                {t('sidebar.emptyPages')}
              </p>
            </div>
          ) : (
            <div
              ref={listRef}
              role="listbox"
              aria-label={t('sidebar.pages')}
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
                    const dragged = dragId || e.dataTransfer?.getData('text/plain')
                    const draggedPage = pages.find((p) => p.id === dragged)
                    clearDrag()
                    if (draggedPage && !draggedPage.pinnedAt) pinPage(draggedPage.id)
                  }}
                >
                  <div className="px-2 pb-1 text-xs text-zinc-400 dark:text-zinc-500">
                    {t('sidebar.pinned')}
                  </div>
                  {pinned.length > 0 ? (
                    <div className="space-y-px">{pinned.map((page) => renderRow(page))}</div>
                  ) : (
                    <div className="mx-1 rounded-lg border border-dashed border-zinc-300 px-2 py-2 text-xs text-zinc-400 dark:border-zinc-700 dark:text-zinc-500">
                      {t('sidebar.dropToPin')}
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
                <div className="px-2 pb-1 text-xs text-zinc-400 dark:text-zinc-500">
                  {t('sidebar.pages')}
                </div>
                {unpinned.length === 0 ? (
                  <p className="h-8 px-2 text-xs leading-8 text-zinc-400 dark:text-zinc-500">
                    {pinned.length > 0
                      ? t('sidebar.emptyPinnedDrop')
                      : t('sidebar.emptyPages')}
                  </p>
                ) : (
                  <div className="space-y-px">{unpinned.map((page) => renderRow(page))}</div>
                )}
              </section>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 px-3.5 py-3">
          <div className="relative min-w-0 flex-1">
            <button
              type="button"
              aria-label={t('sidebar.accountMenu')}
              aria-haspopup="menu"
              aria-expanded={accountMenu}
              onClick={() => setAccountMenu((v) => !v)}
              className="flex h-8 w-full min-w-0 items-center gap-2 rounded-md px-1 text-left text-sm text-zinc-700 transition-colors hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-zinc-800/60"
            >
              {displayAvatar ? (
                <img
                  src={displayAvatar}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="h-[22px] w-[22px] shrink-0 rounded-md object-cover"
                />
              ) : (
                <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-md bg-zinc-300 text-[11px] font-semibold text-zinc-600 dark:bg-zinc-700 dark:text-zinc-200">
                  {displayName.slice(0, 1).toUpperCase()}
                </span>
              )}
              <span className="truncate">{displayName}</span>
              {isLocalProfile && (
                <span
                  className="ml-auto shrink-0 rounded-full border border-zinc-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 dark:border-zinc-700 dark:bg-zinc-800/70 dark:text-zinc-400"
                  title={t('sidebar.localProfileHint')}
                >
                  {t('common.local')}
                </span>
              )}
            </button>
            {accountMenu && (
              <>
                <button
                  type="button"
                  aria-label={t('sidebar.closeAccountMenu')}
                  className="fixed inset-0 z-40 cursor-default"
                  onClick={() => setAccountMenu(false)}
                />
                <div
                  role="menu"
                  aria-label={t('sidebar.account')}
                  className="absolute bottom-full left-0 z-50 mb-2 w-[220px] rounded-xl border border-zinc-200 bg-white p-1 shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div className="px-3 py-2">
                    <div className="truncate text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                      {isLocalProfile ? t('common.localProfile') : displayName}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-zinc-400 dark:text-zinc-500">
                      {isLocalProfile
                        ? t('sidebar.storedBrowserOnly')
                        : accountUser?.email || `@${accountUser?.login || ''}`}
                    </div>
                  </div>
                  <div className="my-1 h-px bg-zinc-100 dark:bg-zinc-800" aria-hidden />
                  <button
                    type="button"
                    role="menuitem"
                    className={ACCOUNT_MENU_ROW}
                    onClick={() => {
                      setAccountMenu(false)
                      onOpenAccount?.()
                    }}
                  >
                    {t('sidebar.account')}
                  </button>
                  <div className="my-1 h-px bg-zinc-100 dark:bg-zinc-800" aria-hidden />
                  <button
                    type="button"
                    role="menuitem"
                    className={ACCOUNT_MENU_ROW}
                    onClick={() => {
                      setAccountMenu(false)
                      onExportAll?.()
                    }}
                  >
                    {t('sidebar.exportPages')}
                  </button>
                </div>
              </>
            )}
          </div>
          <button
            type="button"
            aria-label={t('sidebar.search')}
            title={t('sidebar.search')}
            onClick={() => onOpenSearch?.()}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-zinc-200/60 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <Search size={17} />
          </button>
        </div>
      </aside>

      {menu &&
        createPortal(
          <>
            <button
              type="button"
              aria-label={t('sidebar.closePageMenu')}
              className="fixed inset-0 z-[55] cursor-default"
              onClick={() => setMenu(null)}
            />
            <div
              className="fixed z-[56]"
              style={{
                top: menu.top,
                left: menu.left,
                maxHeight: `calc(100dvh - ${menu.top}px - 8px)`,
              }}
            >
              <PageMenu
                style={{ maxHeight: `calc(100dvh - ${menu.top}px - 8px)` }}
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

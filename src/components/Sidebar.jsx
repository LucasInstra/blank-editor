
import { Plus, Trash2, FileText, ChevronLeft, Pencil, Check, X } from 'lucide-react'
import { useState, useEffect, useRef } from 'react'
import { useStore } from '../store/useStore'
import clsx from 'clsx'

export default function Sidebar() {
  const { pages, activePageId, addPage, setActivePage, deletePage, updatePage, isSidebarOpen } = useStore()
  const [editingPageId, setEditingPageId] = useState(null)
  const [editTitle, setEditTitle] = useState('')
  const inputRef = useRef(null)

  useEffect(() => {
    if (editingPageId && inputRef.current) {
        inputRef.current.focus()
    }
  }, [editingPageId])

  const startEditing = (e, page) => {
    e.stopPropagation()
    setEditingPageId(page.id)
    setEditTitle(page.title || '')
  }

  const saveTitle = (e) => {
    e.stopPropagation() // Prevent div click
    if (!editingPageId) return
    
    updatePage(editingPageId, { 
        title: editTitle,
        isCustomTitle: true 
    })
    setEditingPageId(null)
    setEditTitle('')
  }
  
  const cancelEditing = (e) => {
    e?.stopPropagation()
    setEditingPageId(null)
    setEditTitle('')
  }

  const handleKeyDown = (e) => {
      if (e.key === 'Enter') saveTitle(e)
      if (e.key === 'Escape') cancelEditing(e)
  }

  if (!isSidebarOpen) return null

  return (
    <aside className="fixed top-16 left-4 max-h-[calc(100vh-5rem)] h-auto w-64 flex-col rounded-xl border border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-900 overflow-hidden transition-all duration-200 ease-in-out z-50">
      <div className="flex items-center justify-between p-4">
        <h1 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100">My Blank Page</h1>
      </div>

      <div className="px-3 py-2">
        <button
          onClick={addPage}
          className="flex w-full items-center justify-center gap-2 rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
        >
          <Plus size={16} />
          <span>New Page</span>
        </button>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-2">
        {pages.length === 0 && (
          <div className="p-4 text-center text-sm text-zinc-500">
            No pages yet. Create one!
          </div>
        )}
        {pages.map((page) => (
          <div
            key={page.id}
            className={clsx(
              'group flex items-center justify-between rounded-md px-3 py-2 text-sm transition-colors cursor-pointer',
              activePageId === page.id
                ? 'bg-zinc-200 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100'
                : 'text-zinc-600 hover:bg-zinc-200/50 dark:text-zinc-400 dark:hover:bg-zinc-800/50'
            )}
            onClick={() => {
                if (editingPageId !== page.id) setActivePage(page.id)
            }}
          >
            <div className="flex items-center gap-2 truncate flex-1 min-w-0">
              <FileText size={16} className="shrink-0 opacity-50" />
              {editingPageId === page.id ? (
                  <div className="flex items-center flex-1 gap-1" onClick={e => e.stopPropagation()}>
                    <input
                        ref={inputRef}
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        onKeyDown={handleKeyDown}
                        className="w-full bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded px-1 py-0.5 text-xs focus:outline-none focus:border-zinc-500"
                        onBlur={saveTitle}
                    />
                  </div>
              ) : (
                  <span className="truncate">
                    {page.title.trim() || 'Untitled Page'}
                  </span>
              )}
            </div>
            
            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                {!editingPageId && (
                    <>
                        <button
                          onClick={(e) => startEditing(e, page)}
                          className="text-zinc-400 hover:text-zinc-600 dark:text-zinc-500 dark:hover:text-zinc-300 p-1"
                          title="Rename"
                        >
                          <Pencil size={12} />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            deletePage(page.id)
                          }}
                          className="text-zinc-400 hover:text-red-500 dark:text-zinc-500 p-1"
                          title="Delete page"
                        >
                          <Trash2 size={12} />
                        </button>
                    </>
                )}
            </div>
          </div>
        ))}
      </nav>
      
      <div className="p-4 border-t border-zinc-200 dark:border-zinc-800">
         <div className="text-xs text-zinc-400">
            {pages.length} / 2 free pages (Mock)
         </div>
      </div>
    </aside>
  )
}



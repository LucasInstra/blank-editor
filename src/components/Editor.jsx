import { useStore } from '../store/useStore'
import RichTextEditor from './editor/RichTextEditor'
import MarkdownEditor from './editor/MarkdownEditor'

export default function Editor() {
  const { pages, activePageId, addPage, editorMode } = useStore()
  const activePage = pages.find((p) => p.id === activePageId)

  if (!activePage) {
    return (
      <div className="flex h-[50vh] flex-col items-center justify-center text-zinc-400">
        <p className="mb-4">No page selected</p>
        <button
          onClick={addPage}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
        >
          Create a page
        </button>
      </div>
    )
  }

  const shared = {
    pageId: activePage.id,
    content: activePage.content,
    isCustomTitle: activePage.isCustomTitle,
  }

  if (editorMode === 'markdown') {
    return <MarkdownEditor key={`md-${activePage.id}`} {...shared} />
  }

  return <RichTextEditor key={`rt-${activePage.id}`} {...shared} />
}

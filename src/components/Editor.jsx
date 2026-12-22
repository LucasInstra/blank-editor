import { useStore } from '../store/useStore'
import { useT } from '../lib/i18n'
import RichTextEditor from './editor/RichTextEditor'
import MarkdownEditor from './editor/MarkdownEditor'
import ReadOnlyPreview from './ReadOnlyPreview'
import { formatSnapshotTime } from '../lib/pageHistory'

export default function Editor({ syncVersion = 0 }) {
  const t = useT()
  const activePage = useStore((s) => s.pages.find((p) => p.id === s.activePageId) || null)
  const language = useStore((s) => s.language)
  const addPage = useStore((s) => s.addPage)
  const editorMode = useStore((s) => s.editorMode)
  const previewMarkdown = useStore((s) => s.previewMarkdown)
  const previewSnapshot = useStore((s) => s.previewSnapshot)
  const exitPreview = useStore((s) => s.exitPreview)
  const restorePageSnapshot = useStore((s) => s.restorePageSnapshot)

  if (!activePage) {
    return (
      <div className="flex h-[50vh] flex-col items-center justify-center text-zinc-500 dark:text-zinc-400">
        <p className="mb-4">{t('editor.noPage')}</p>
        <button
          type="button"
          onClick={addPage}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
        >
          {t('editor.createPage')}
        </button>
      </div>
    )
  }

  if (previewSnapshot) {
    return (
      <div>
        <div
          data-export-hide="true"
          className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm dark:border-zinc-800 dark:bg-zinc-900/60"
        >
          <span className="text-zinc-600 dark:text-zinc-300">
            {t('editor.previewVersion', {
              time: formatSnapshotTime(previewSnapshot.createdAt, language),
              label: previewSnapshot.label ? ` · ${previewSnapshot.label}` : '',
            })}
          </span>
          <span className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={exitPreview}
              className="rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-sm text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              {t('editor.backToCurrent')}
            </button>
            <button
              type="button"
              onClick={() => restorePageSnapshot(activePage.id, previewSnapshot.id)}
              className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              {t('editor.restoreVersion')}
            </button>
          </span>
        </div>
        <ReadOnlyPreview content={previewSnapshot.content} className="min-h-[60vh] cursor-text" />
      </div>
    )
  }

  if (previewMarkdown) {
    return <ReadOnlyPreview content={activePage.content} className="min-h-[60vh] cursor-text" />
  }

  const shared = {
    pageId: activePage.id,
    content: activePage.content,
    isCustomTitle: activePage.isCustomTitle,
    syncVersion,
  }

  if (editorMode === 'markdown') {
    return <MarkdownEditor key={`md-${activePage.id}`} {...shared} />
  }

  return <RichTextEditor key={`rt-${activePage.id}`} {...shared} />
}

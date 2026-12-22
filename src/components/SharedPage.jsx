import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, RefreshCw } from 'lucide-react'
import { CloudApiError, getPublicShare } from '../lib/cloudApi'
import { markdownToPreviewHtml, titleFromMarkdown } from '../lib/markdown'
import { usePlainImageOffsets } from '../lib/useImageOffsets'
import { readStoredLanguage, useStoredTheme } from '../lib/theme'
import { translate } from '../lib/i18n'
import { useStore } from '../store/useStore'

function contentStartsWithTitle(markdown, title) {
  if (!markdown || !title) return false
  const firstLine = markdown
    .split('\n')
    .map((line) => line.trim())
    .find((line) => line.length > 0)
  if (!firstLine || !/^#{1,2}\s+/.test(firstLine)) return false
  const heading = firstLine.replace(/^#{1,2}\s+/, '').replace(/\.$/, '').trim()
  return heading.toLowerCase() === title.replace(/\.$/, '').trim().toLowerCase()
}

export default function SharedPage({ slug }) {
  const storeLanguage = useStore((s) => s.language)
  const language = storeLanguage !== 'en' ? storeLanguage : readStoredLanguage()
  const t = (key, vars) => translate(language, key, vars)
  const [attempt, setAttempt] = useState(0)
  const currentKey = `${slug}:${attempt}`
  const [state, setState] = useState({ key: currentKey, status: 'loading', share: null })
  const effectiveState =
    state.key === currentKey ? state : { key: currentKey, status: 'loading', share: null }
  const articleRef = usePlainImageOffsets(effectiveState.share?.content || '')
  const html = useMemo(
    () => markdownToPreviewHtml(effectiveState.share?.content || ''),
    [effectiveState.share?.content]
  )
  useStoredTheme()

  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  useEffect(() => {
    let cancelled = false
    getPublicShare(slug)
      .then((data) => {
        if (cancelled) return
        const share = data?.share || null
        setState({ key: currentKey, status: share ? 'ready' : 'missing', share })
        const title = share
          ? share.title?.trim() || titleFromMarkdown(share.content || '').trim()
          : ''
        document.title = title || 'Padly'
        const icon = document.getElementById('app-favicon')
        if (icon) icon.setAttribute('href', title ? '/favicon-filled.svg' : '/favicon.svg')
      })
      .catch((err) => {
        if (cancelled) return
        const missing = err instanceof CloudApiError && err.status === 404
        setState({ key: currentKey, status: missing ? 'missing' : 'error', share: null })
        document.title = 'Padly'
        const icon = document.getElementById('app-favicon')
        if (icon) icon.setAttribute('href', '/favicon.svg')
      })
    return () => {
      cancelled = true
    }
  }, [slug, currentKey])

  if (effectiveState.status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fbfaf8] text-sm text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400">
        {t('shared.loading')}
      </div>
    )
  }

  if (effectiveState.status !== 'ready' || !effectiveState.share) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#fbfaf8] px-6 text-center dark:bg-zinc-900">
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          {effectiveState.status === 'missing' ? t('shared.missing') : t('shared.error')}
        </p>
        <div className="flex items-center gap-2">
          {effectiveState.status === 'error' && (
            <button
              type="button"
              onClick={() => setAttempt((n) => n + 1)}
              className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              <RefreshCw size={14} />
              {t('shared.retry')}
            </button>
          )}
          <a
            href="/"
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 px-3 py-1.5 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <ArrowLeft size={15} />
            Padly
          </a>
        </div>
      </div>
    )
  }

  const title =
    effectiveState.share.title?.trim() ||
    titleFromMarkdown(effectiveState.share.content || '').trim()
  const showStandaloneTitle =
    Boolean(title) && !contentStartsWithTitle(effectiveState.share.content, title)
  const updatedLabel = effectiveState.share.updatedAt
    ? new Date(effectiveState.share.updatedAt).toLocaleDateString(language)
    : ''

  return (
    <div className="min-h-screen bg-[#fbfaf8] text-zinc-800 antialiased dark:bg-zinc-900 dark:text-zinc-200">
      <main className="mx-auto w-full max-w-[820px] px-5 pb-16 pt-8 sm:px-8 sm:pb-24 sm:pt-20">
        <header className="mb-8 flex items-center justify-between gap-4 sm:mb-10">
          <a
            href="/"
            className="inline-flex shrink-0 items-center gap-2 text-sm font-medium text-zinc-500 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
          >
            <ArrowLeft size={15} />
            Padly
          </a>
          {updatedLabel && (
            <span className="min-w-0 truncate text-xs text-zinc-500 dark:text-zinc-400">
              {updatedLabel}
            </span>
          )}
        </header>
        {showStandaloneTitle && (
          <h1 className="mb-8 break-words text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            {title}
          </h1>
        )}
        {html ? (
          <article
            ref={articleRef}
            className="prose-editor preview-content w-full min-w-0 max-w-full break-words"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        ) : (
          <p className="text-zinc-500 dark:text-zinc-400">{t('shared.empty')}</p>
        )}
        <footer className="mt-16 border-t border-zinc-200 pt-6 dark:border-zinc-800">
          <a
            href="/"
            className="text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
          >
            {t('shared.cta')}
          </a>
        </footer>
      </main>
    </div>
  )
}

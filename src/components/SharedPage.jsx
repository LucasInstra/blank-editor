import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { CloudApiError, getPublicShare } from '../lib/cloudApi'
import { markdownToSafeHtml, titleFromMarkdown } from '../lib/markdown'
import { usePlainImageOffsets } from '../lib/useImageOffsets'
import { useT } from '../lib/i18n'
import { useStore } from '../store/useStore'

/** Keep wide tables inside a local horizontal scroller instead of widening the page. */
function wrapTables(html) {
  if (!html) return ''
  return html
    .replace(/<table(\s[^>]*)?>/gi, '<div class="w-full max-w-full overflow-x-auto">$&')
    .replace(/<\/table>/gi, '$&</div>')
}

function useSystemTheme() {
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => document.documentElement.classList.toggle('dark', media.matches)
    apply()
    media.addEventListener?.('change', apply)
    return () => media.removeEventListener?.('change', apply)
  }, [])
}

export default function SharedPage({ slug }) {
  const t = useT()
  const language = useStore((s) => s.language)
  const [state, setState] = useState({ status: 'loading', share: null })
  const articleRef = usePlainImageOffsets(state.share?.content || '')
  const html = useMemo(
    () => wrapTables(markdownToSafeHtml(state.share?.content || '')),
    [state.share?.content]
  )
  useSystemTheme()

  useEffect(() => {
    let cancelled = false
    getPublicShare(slug)
      .then((data) => {
        if (cancelled) return
        const share = data?.share || null
        setState({ status: share ? 'ready' : 'missing', share })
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
        setState({ status: missing ? 'missing' : 'error', share: null })
        document.title = 'Padly'
      })
    return () => {
      cancelled = true
    }
  }, [slug])

  if (state.status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fbfaf8] text-sm text-zinc-400 dark:bg-zinc-900">
        {t('shared.loading')}
      </div>
    )
  }

  if (state.status !== 'ready' || !state.share) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#fbfaf8] px-6 text-center dark:bg-zinc-900">
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          {state.status === 'missing' ? t('shared.missing') : t('shared.error')}
        </p>
        <a
          href="/"
          className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 px-3 py-1.5 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          <ArrowLeft size={15} />
          Padly
        </a>
      </div>
    )
  }

  const title =
    state.share.title?.trim() || titleFromMarkdown(state.share.content || '').trim()
  const updatedLabel = state.share.updatedAt
    ? new Date(state.share.updatedAt).toLocaleDateString(language)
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
            <span className="min-w-0 truncate text-xs text-zinc-400 dark:text-zinc-500">
              {updatedLabel}
            </span>
          )}
        </header>
        {title && (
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
          <p className="text-zinc-400 dark:text-zinc-500">{t('shared.empty')}</p>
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

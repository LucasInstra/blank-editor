import { useEffect, useState } from 'react'
import { Copy, ExternalLink, Globe, Link2, RefreshCw, Trash2 } from 'lucide-react'
import { useStore } from '../store/useStore'
import { titleFromMarkdown } from '../lib/markdown'
import { useT } from '../lib/i18n'
import {
  getPageShare,
  publicShareUrl,
  publishPageShare,
  unpublishPageShare,
} from '../lib/cloudApi'

const rowClass =
  'flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-zinc-800/60'
const mutedRowClass = 'flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm'

export default function ShareLinkControls({ page, onOpenAccount, onToast }) {
  const t = useT()
  const cloudAvailable = useStore((s) => s.cloudAvailable)
  const authEnabled = useStore((s) => s.authEnabled)
  const accountUser = useStore((s) => s.accountUser)
  const [share, setShare] = useState(null)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [loadError, setLoadError] = useState(false)

  const pageId = page?.id
  const signedIn = Boolean(accountUser)

  useEffect(() => {
    if (!cloudAvailable || !signedIn || !pageId) return undefined
    let cancelled = false
    setLoading(true)
    setLoadError(false)
    getPageShare(pageId)
      .then((data) => {
        if (!cancelled) setShare(data?.share || null)
      })
      .catch(() => {
        if (!cancelled) setLoadError(true)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [cloudAvailable, signedIn, pageId])

  if (!cloudAvailable || !authEnabled) return null

  const shareTitle =
    page?.title?.trim() || titleFromMarkdown(page?.content || '').trim() || t('common.untitled')
  const shareContent = page?.content || ''

  const publish = async () => {
    if (!pageId || busy) return
    setBusy(true)
    setLoadError(false)
    try {
      const data = await publishPageShare(pageId, { title: shareTitle, content: shareContent })
      setShare(data.share)
      onToast?.(share ? t('share.updated') : t('share.created'))
    } catch (err) {
      onToast?.(err?.message || t('share.publishFailed'))
    } finally {
      setBusy(false)
    }
  }

  const copyLink = async () => {
    if (!share) return
    const url = publicShareUrl(share.slug)
    try {
      await navigator.clipboard.writeText(url)
      onToast?.(t('share.copied'))
    } catch {
      onToast?.(t('share.copyFailed'))
    }
  }

  const unpublish = async () => {
    if (!pageId || busy) return
    setBusy(true)
    try {
      await unpublishPageShare(pageId)
      setShare(null)
      onToast?.(t('share.removed'))
    } catch (err) {
      onToast?.(err?.message || t('share.removeFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <div className="my-1 h-px bg-zinc-100 dark:bg-zinc-800" aria-hidden />
      {!signedIn ? (
        <button
          type="button"
          role="menuitem"
          className={rowClass}
          onClick={() => {
            onOpenAccount?.()
          }}
        >
          <Globe size={16} className="text-zinc-400 dark:text-zinc-500" />
          <span>{t('share.signInToPublish')}</span>
        </button>
      ) : loading ? (
        <div className={`${mutedRowClass} text-zinc-400 dark:text-zinc-500`}>
          <Link2 size={16} />
          <span>Checking public link…</span>
        </div>
      ) : loadError ? (
        <div className={`${mutedRowClass} text-zinc-400 dark:text-zinc-500`}>
          <Link2 size={16} />
          <span>{t('share.unavailable')}</span>
        </div>
      ) : share ? (
        <>
          <div className="truncate px-3 pb-1 text-xs text-zinc-400 dark:text-zinc-500">
            {publicShareUrl(share.slug)}
          </div>
          <button type="button" role="menuitem" className={rowClass} onClick={copyLink}>
            <Copy size={16} className="text-zinc-400 dark:text-zinc-500" />
            <span>{t('share.copy')}</span>
          </button>
          <a
            href={publicShareUrl(share.slug)}
            target="_blank"
            rel="noreferrer"
            role="menuitem"
            className={rowClass}
            onClick={() => onToast?.(t('share.opened'))}
          >
            <ExternalLink size={16} className="text-zinc-400 dark:text-zinc-500" />
            <span>{t('share.open')}</span>
          </a>
          <button
            type="button"
            role="menuitem"
            className={rowClass}
            disabled={busy}
            onClick={publish}
          >
            <RefreshCw size={16} className={busy ? 'animate-spin text-zinc-400' : 'text-zinc-400 dark:text-zinc-500'} />
            <span>{t('share.update')}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-950/30"
            disabled={busy}
            onClick={unpublish}
          >
            <Trash2 size={16} />
            <span>{t('share.unpublish')}</span>
          </button>
        </>
      ) : (
        <button type="button" role="menuitem" className={rowClass} disabled={busy} onClick={publish}>
          <Globe size={16} className="text-zinc-400 dark:text-zinc-500" />
          <span>{busy ? t('share.publishing') : t('share.publish')}</span>
        </button>
      )}
    </div>
  )
}

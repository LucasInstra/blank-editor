import { useEffect, useState } from 'react'
import { Copy, ExternalLink, Globe, Link2, RefreshCw, Trash2 } from 'lucide-react'
import { useStore } from '../store/useStore'
import { titleFromMarkdown } from '../lib/markdown'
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
    page?.title?.trim() || titleFromMarkdown(page?.content || '').trim() || 'Untitled'
  const shareContent = page?.content || ''

  const publish = async () => {
    if (!pageId || busy) return
    setBusy(true)
    setLoadError(false)
    try {
      const data = await publishPageShare(pageId, { title: shareTitle, content: shareContent })
      setShare(data.share)
      onToast?.(share ? 'Public link updated' : 'Public link created')
    } catch (err) {
      onToast?.(err?.message || 'Could not publish link')
    } finally {
      setBusy(false)
    }
  }

  const copyLink = async () => {
    if (!share) return
    const url = publicShareUrl(share.slug)
    try {
      await navigator.clipboard.writeText(url)
      onToast?.('Link copied')
    } catch {
      onToast?.('Could not copy link')
    }
  }

  const unpublish = async () => {
    if (!pageId || busy) return
    setBusy(true)
    try {
      await unpublishPageShare(pageId)
      setShare(null)
      onToast?.('Public link removed')
    } catch (err) {
      onToast?.(err?.message || 'Could not remove link')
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
          <span>Sign in to publish a link</span>
        </button>
      ) : loading ? (
        <div className={`${mutedRowClass} text-zinc-400 dark:text-zinc-500`}>
          <Link2 size={16} />
          <span>Checking public link…</span>
        </div>
      ) : loadError ? (
        <div className={`${mutedRowClass} text-zinc-400 dark:text-zinc-500`}>
          <Link2 size={16} />
          <span>Public link unavailable</span>
        </div>
      ) : share ? (
        <>
          <div className="truncate px-3 pb-1 text-xs text-zinc-400 dark:text-zinc-500">
            {publicShareUrl(share.slug)}
          </div>
          <button type="button" role="menuitem" className={rowClass} onClick={copyLink}>
            <Copy size={16} className="text-zinc-400 dark:text-zinc-500" />
            <span>Copy public link</span>
          </button>
          <a
            href={publicShareUrl(share.slug)}
            target="_blank"
            rel="noreferrer"
            role="menuitem"
            className={rowClass}
            onClick={() => onToast?.('Opened public link')}
          >
            <ExternalLink size={16} className="text-zinc-400 dark:text-zinc-500" />
            <span>Open public link</span>
          </a>
          <button
            type="button"
            role="menuitem"
            className={rowClass}
            disabled={busy}
            onClick={publish}
          >
            <RefreshCw size={16} className={busy ? 'animate-spin text-zinc-400' : 'text-zinc-400 dark:text-zinc-500'} />
            <span>Update public link</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-950/30"
            disabled={busy}
            onClick={unpublish}
          >
            <Trash2 size={16} />
            <span>Unpublish link</span>
          </button>
        </>
      ) : (
        <button type="button" role="menuitem" className={rowClass} disabled={busy} onClick={publish}>
          <Globe size={16} className="text-zinc-400 dark:text-zinc-500" />
          <span>{busy ? 'Publishing…' : 'Publish to web'}</span>
        </button>
      )}
    </div>
  )
}

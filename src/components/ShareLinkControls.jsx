import { useCallback, useEffect, useRef, useState } from 'react'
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
  const [reloadNonce, setReloadNonce] = useState(0)

  const pageId = page?.id
  const signedIn = Boolean(accountUser)
  const mountedRef = useRef(true)
  const activePageIdRef = useRef(pageId)
  const shareRef = useRef(share)

  useEffect(() => {
    activePageIdRef.current = pageId
  }, [pageId])

  useEffect(() => {
    shareRef.current = share
  }, [share])

  useEffect(() => {
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    setShare(null)
    setLoadError(false)
    if (!cloudAvailable || !signedIn || !pageId) {
      setLoading(false)
      return undefined
    }
    let cancelled = false
    setLoading(true)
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
  }, [cloudAvailable, signedIn, pageId, reloadNonce])

  const retryLoad = useCallback(() => setReloadNonce((n) => n + 1), [])

  if (!cloudAvailable || !authEnabled) return null

  const shareTitle =
    page?.title?.trim() || titleFromMarkdown(page?.content || '').trim() || t('common.untitled')
  const shareContent = page?.content || ''

  const publish = async () => {
    if (!pageId || busy) return
    const targetPageId = pageId
    const hadShare = Boolean(shareRef.current)
    setBusy(true)
    setLoadError(false)
    try {
      const data = await publishPageShare(targetPageId, { title: shareTitle, content: shareContent })
      if (!mountedRef.current || activePageIdRef.current !== targetPageId) return
      setShare(data.share)
      onToast?.(hadShare ? t('share.updated') : t('share.created'))
    } catch (err) {
      if (mountedRef.current) onToast?.(err?.message || t('share.publishFailed'))
    } finally {
      if (mountedRef.current) setBusy(false)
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
    const targetPageId = pageId
    setBusy(true)
    try {
      await unpublishPageShare(targetPageId)
      if (!mountedRef.current || activePageIdRef.current !== targetPageId) return
      setShare(null)
      onToast?.(t('share.removed'))
    } catch (err) {
      if (mountedRef.current) onToast?.(err?.message || t('share.removeFailed'))
    } finally {
      if (mountedRef.current) setBusy(false)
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
          <Globe size={16} className="text-zinc-500 dark:text-zinc-400" />
          <span>{t('share.signInToPublish')}</span>
        </button>
      ) : loading ? (
        <div className={`${mutedRowClass} text-zinc-500 dark:text-zinc-400`}>
          <Link2 size={16} />
          <span>{t('share.checking')}</span>
        </div>
      ) : loadError ? (
        <button
          type="button"
          role="menuitem"
          onClick={retryLoad}
          className={`${rowClass} text-zinc-500 dark:text-zinc-400`}
        >
          <RefreshCw size={15} />
          <span>{t('share.unavailable')}</span>
        </button>
      ) : share ? (
        <>
          <div className="truncate px-3 pb-1 text-xs text-zinc-500 dark:text-zinc-400">
            {publicShareUrl(share.slug)}
          </div>
          <button type="button" role="menuitem" className={rowClass} onClick={copyLink}>
            <Copy size={16} className="text-zinc-500 dark:text-zinc-400" />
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
            <ExternalLink size={16} className="text-zinc-500 dark:text-zinc-400" />
            <span>{t('share.open')}</span>
          </a>
          <button
            type="button"
            role="menuitem"
            className={rowClass}
            disabled={busy}
            onClick={publish}
          >
            <RefreshCw
              size={16}
              className={busy ? 'animate-spin text-zinc-500' : 'text-zinc-500 dark:text-zinc-400'}
            />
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
          <Globe size={16} className="text-zinc-500 dark:text-zinc-400" />
          <span>{busy ? t('share.publishing') : t('share.publish')}</span>
        </button>
      )}
    </div>
  )
}

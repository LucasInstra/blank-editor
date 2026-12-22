import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { useStore } from '../store/useStore'
import { compressImageFileToDataUrl } from '../lib/imageCompress'
import { resolveAccountProfile } from '../lib/accountProfile'
import { useT } from '../lib/i18n'
import { useModalFocus } from '../lib/useModalFocus'

export default function ProfileModal({ onClose }) {
  const t = useT()
  const profileName = useStore((s) => s.profileName)
  const profileAvatar = useStore((s) => s.profileAvatar)
  const setProfile = useStore((s) => s.setProfile)
  const accountUser = useStore((s) => s.accountUser)
  const accountProfiles = useStore((s) => s.accountProfiles)
  const setAccountProfile = useStore((s) => s.setAccountProfile)
  const [targetAccountId] = useState(() => accountUser?.id || null)
  const signedInProfile = resolveAccountProfile(accountUser, accountProfiles)
  const signedIn = Boolean(targetAccountId)
  const [name, setName] = useState(signedInProfile ? signedInProfile.name : profileName || '')
  const [avatar, setAvatar] = useState(
    signedInProfile ? signedInProfile.avatar : profileAvatar || null
  )
  const [busy, setBusy] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const fileRef = useRef(null)
  const mountedRef = useRef(true)
  const dialogRef = useModalFocus(onClose)

  useEffect(() => {
    return () => {
      mountedRef.current = false
    }
  }, [])

  const fallbackName = signedIn
    ? accountUser?.login || t('profile.accountPlaceholder')
    : t('profile.localPlaceholder')
  const display = name.trim() || fallbackName

  const handleFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !file.type.startsWith('image/')) return
    setBusy(true)
    setUploadError('')
    try {
      const dataUrl = await compressImageFileToDataUrl(file, { maxEdge: 256, quality: 0.85 })
      if (mountedRef.current) setAvatar(dataUrl)
    } catch (err) {
      console.error('Avatar upload failed', err)
      if (mountedRef.current) setUploadError(t('profile.avatarError'))
    } finally {
      if (mountedRef.current) setBusy(false)
    }
  }

  const save = (e) => {
    e.preventDefault()
    if (busy) return
    if (signedIn) {
      if (useStore.getState().accountUser?.id === targetAccountId) {
        setAccountProfile({ name: name.trim(), avatar })
      }
    } else {
      setProfile({ name: name.trim(), avatar })
    }
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-[115] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t('profile.title')}
    >
      <button
        type="button"
        aria-label={t('common.close')}
        className="absolute inset-0 bg-zinc-950/40 backdrop-blur-[1px] dark:bg-black/60"
        onClick={onClose}
      />
      <form
        ref={dialogRef}
        tabIndex={-1}
        onSubmit={save}
        className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-[460px] flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl outline-none dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-zinc-100 px-5 py-3.5 dark:border-zinc-800">
          <h2 className="text-[15px] font-semibold text-zinc-900 dark:text-zinc-50">
            {t('profile.title')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="-mr-1 rounded-md p-2 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-700 sm:mr-0 sm:p-1 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X size={17} />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-5">
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm font-medium text-zinc-700 dark:text-zinc-100">
              {t('profile.avatar')}
            </span>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFile}
            />
            <div className="flex items-center gap-2.5">
              {avatar && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setAvatar(null)
                    setUploadError('')
                  }}
                  className="text-xs font-medium text-zinc-500 transition-colors hover:text-red-600 disabled:opacity-50 dark:text-zinc-400 dark:hover:text-red-400"
                >
                  {t('profile.removeAvatar')}
                </button>
              )}
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={busy}
                aria-label={t('profile.changeAvatar')}
                className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-zinc-200 bg-zinc-100 text-sm font-medium text-zinc-500 transition hover:opacity-90 disabled:opacity-50 sm:h-9 sm:w-9 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
              >
                {avatar ? (
                  <img
                    src={avatar}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span aria-hidden="true">{display.slice(0, 1).toUpperCase()}</span>
                )}
              </button>
            </div>
          </div>

          {uploadError && (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400">
              {uploadError}
            </p>
          )}

          <label className="flex items-center justify-between gap-3">
            <span className="shrink-0 text-sm font-medium text-zinc-700 dark:text-zinc-100">
              {t('profile.name')}
            </span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={
                signedIn
                  ? accountUser?.name?.trim() || accountUser?.login || t('profile.accountPlaceholder')
                  : t('profile.localPlaceholder')
              }
              maxLength={50}
              className="h-10 min-w-0 flex-1 rounded-lg border border-zinc-200 bg-white px-3 text-base text-zinc-900 outline-none transition-colors placeholder:text-zinc-400 focus:border-zinc-400 sm:h-9 sm:w-[250px] sm:flex-none sm:text-sm dark:border-zinc-700 dark:bg-zinc-800/50 dark:text-zinc-100 dark:focus:border-zinc-500"
            />
          </label>
        </div>

        <div className="flex shrink-0 justify-end gap-2 px-5 pb-5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-zinc-100 px-4 py-2.5 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-200 sm:py-2 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
          >
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 sm:py-2 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            {t('common.save')}
          </button>
        </div>
      </form>
    </div>
  )
}

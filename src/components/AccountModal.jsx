import { useEffect, useRef, useState } from 'react'
import {
  ChevronRight,
  Cloud,
  CloudOff,
  Download,
  Github,
  HardDrive,
  LogOut,
  Mail,
  RefreshCw,
  X,
} from 'lucide-react'
import { useStore } from '../store/useStore'
import { useModalFocus } from '../lib/useModalFocus'
import { resolveAccountProfile } from '../lib/accountProfile'
import { useT } from '../lib/i18n'
import {
  githubSignInUrl,
  googleSignInUrl,
  requestEmailCode,
  verifyEmailCode,
} from '../lib/cloudApi'
import { probeCloud, signOut, syncNow } from '../lib/cloudSync'

const rowButton =
  'flex w-full items-center justify-between rounded-md py-2.5 text-left text-sm font-medium text-zinc-700 transition-colors hover:text-zinc-950 dark:text-zinc-100 dark:hover:text-white'

const smallButton =
  'inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 hover:text-zinc-950 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800 dark:hover:text-white'

const providerButton =
  'flex h-10 w-full items-center gap-3 rounded-xl border border-zinc-200 bg-white px-3 text-left text-sm font-medium text-zinc-800 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors hover:border-zinc-300 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800/50 dark:text-zinc-100 dark:hover:border-zinc-600 dark:hover:bg-zinc-800'

const providerIconClass =
  'flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-700/70'

function GoogleIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M21.6 12.23c0-.71-.06-1.39-.18-2.05H12v3.88h5.39a4.61 4.61 0 0 1-2 3.03v2.51h3.23c1.89-1.74 2.98-4.3 2.98-7.37z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.7 0 4.96-.9 6.62-2.4l-3.23-2.51c-.9.6-2.04.96-3.39.96-2.61 0-4.81-1.76-5.6-4.12H3.06v2.59A10 10 0 0 0 12 22z"
      />
      <path
        fill="#FBBC05"
        d="M6.4 13.93A6.01 6.01 0 0 1 6.09 12c0-.67.11-1.32.31-1.93V7.48H3.06A10 10 0 0 0 2 12c0 1.61.39 3.14 1.06 4.52l3.34-2.59z"
      />
      <path
        fill="#EA4335"
        d="M12 5.93c1.47 0 2.79.51 3.83 1.5l2.86-2.86C16.96 2.98 14.7 2 12 2a10 10 0 0 0-8.94 5.48l3.34 2.59C7.19 7.7 9.39 5.93 12 5.93z"
      />
    </svg>
  )
}

function formatSyncTime(timestamp, language) {
  if (!timestamp) return ''
  return new Date(timestamp).toLocaleTimeString(language || undefined, {
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function AccountModal({ onClose, onEditProfile, onExportPages, onDeleteAll }) {
  const t = useT()
  const language = useStore((s) => s.language)
  const pageCount = useStore((s) => s.pages.length)
  const cloudAvailable = useStore((s) => s.cloudAvailable)
  const authEnabled = useStore((s) => s.authEnabled)
  const authMethods = useStore((s) => s.authMethods)
  const accountUser = useStore((s) => s.accountUser)
  const accountProfiles = useStore((s) => s.accountProfiles)
  const profileName = useStore((s) => s.profileName)
  const profileAvatar = useStore((s) => s.profileAvatar)
  const syncStatus = useStore((s) => s.syncStatus)
  const syncError = useStore((s) => s.syncError)
  const lastSyncedAt = useStore((s) => s.lastSyncedAt)
  const [busy, setBusy] = useState(null)
  const [actionError, setActionError] = useState('')
  const [showEmailForm, setShowEmailForm] = useState(false)
  const [email, setEmail] = useState('')
  const [emailCode, setEmailCode] = useState('')
  const [emailSent, setEmailSent] = useState(false)
  const [emailBusy, setEmailBusy] = useState(null)
  const [emailError, setEmailError] = useState('')
  const [emailMessage, setEmailMessage] = useState('')
  const mountedRef = useRef(true)
  const dialogRef = useModalFocus(onClose)

  useEffect(() => {
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    setActionError('')
  }, [accountUser?.id])

  const methods = authMethods || { github: false, google: false, email: false }
  const githubAvailable =
    Boolean(methods.github) || (authEnabled && !methods.google && !methods.email)
  const googleAvailable = Boolean(methods.google)
  const emailAvailable = Boolean(methods.email)
  const anyMethodAvailable = githubAvailable || googleAvailable || emailAvailable

  const signedInProfile = resolveAccountProfile(accountUser, accountProfiles)
  const displayName = signedInProfile?.name || ''
  const displayAvatar = signedInProfile?.avatar || null
  const accountSubtitle = accountUser?.email
    ? accountUser.email
    : accountUser?.login?.includes('@')
      ? accountUser.login
      : accountUser?.login
        ? `@${accountUser.login}`
        : ''
  const initial = displayName.slice(0, 1).toUpperCase() || '?'
  const localName = profileName.trim() || t('common.localProfile')
  const localInitial = localName.slice(0, 1).toUpperCase() || 'L'
  const isLocal = !accountUser
  const isSyncing = busy === 'sync' || syncStatus === 'syncing'
  const statusText = isSyncing
    ? t('account.syncingStatus')
    : syncStatus === 'offline'
      ? t('account.offlineRetry')
      : syncStatus === 'error'
        ? syncError || t('account.syncFailed')
        : syncStatus === 'synced'
          ? lastSyncedAt
            ? t('account.syncedAt', { time: formatSyncTime(lastSyncedAt, language) })
            : t('account.synced')
          : t('account.ready')

  const handleSync = async () => {
    setBusy('sync')
    setActionError('')
    try {
      await syncNow({ force: true })
    } finally {
      if (mountedRef.current) setBusy(null)
    }
  }

  const handleSignOut = async () => {
    setBusy('signout')
    setActionError('')
    try {
      await signOut()
    } catch (err) {
      if (mountedRef.current) setActionError(err?.message || t('account.signOutError'))
    } finally {
      if (mountedRef.current) setBusy(null)
    }
  }

  const handleSendEmailCode = async (e) => {
    e?.preventDefault()
    setEmailBusy('send')
    setEmailError('')
    setEmailMessage('')
    try {
      await requestEmailCode(email.trim())
      if (!mountedRef.current) return
      setEmailSent(true)
      setEmailMessage(t('account.codeSent', { email: email.trim() }))
    } catch (err) {
      if (mountedRef.current) setEmailError(err?.message || t('account.sendError'))
    } finally {
      if (mountedRef.current) setEmailBusy(null)
    }
  }

  const handleVerifyEmailCode = async (e) => {
    e?.preventDefault()
    setEmailBusy('verify')
    setEmailError('')
    try {
      await verifyEmailCode(email.trim(), emailCode.trim())
      const data = await probeCloud()
      if (!mountedRef.current) return
      if (!data?.user) {
        setEmailError(t('account.codeNotConfirmed'))
        return
      }
      setShowEmailForm(false)
      setEmailSent(false)
      setEmailCode('')
      setEmailMessage('')
    } catch (err) {
      if (mountedRef.current) setEmailError(err?.message || t('account.verifyError'))
    } finally {
      if (mountedRef.current) setEmailBusy(null)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t('account.title')}
    >
      <button
        type="button"
        aria-label={t('common.close')}
        className="absolute inset-0 bg-zinc-950/40 backdrop-blur-[1px] dark:bg-black/60"
        onClick={onClose}
      />
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="relative max-h-[calc(100dvh-2rem)] w-full max-w-[460px] overflow-y-auto overscroll-contain rounded-2xl border border-zinc-200 bg-white shadow-2xl outline-none dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-zinc-100 bg-white px-5 py-3.5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="text-[15px] font-semibold text-zinc-900 dark:text-zinc-50">
              {t('account.title')}
            </h2>
            <span
              className={
                isLocal
                  ? 'inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-zinc-500 dark:border-zinc-700 dark:bg-zinc-800/60 dark:text-zinc-400'
                  : 'inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-blue-600 dark:border-blue-900/70 dark:bg-blue-950/40 dark:text-blue-300'
              }
            >
              {isLocal ? (
                <>
                  <HardDrive size={10} aria-hidden="true" />
                  {t('common.localProfile')}
                </>
              ) : (
                t('common.cloudAccount')
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="rounded-md p-1 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X size={17} />
          </button>
        </div>
        <div className="px-5 py-4">
          {isLocal && (
            <div className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-700/80 dark:bg-zinc-800/40">
              <div className="flex items-center gap-3">
                {profileAvatar ? (
                  <img
                    src={profileAvatar}
                    alt=""
                    className="h-10 w-10 shrink-0 rounded-full bg-zinc-100 object-cover dark:bg-zinc-800"
                  />
                ) : (
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-zinc-200 text-sm font-semibold text-zinc-600 dark:bg-zinc-700 dark:text-zinc-200">
                    {localInitial}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                    {localName}
                  </div>
                  <p className="mt-0.5 text-xs leading-5 text-zinc-500 dark:text-zinc-400">
                    {t('account.localCardBody')}
                  </p>
                </div>
              </div>
            </div>
          )}
          <div
            className={`rounded-xl border border-zinc-100 p-4 dark:border-zinc-800 ${isLocal ? 'mt-3' : ''}`}
          >
            {!cloudAvailable ? (
              <div className="flex items-start gap-2.5 text-sm text-zinc-500 dark:text-zinc-400">
                <CloudOff size={17} className="mt-0.5 shrink-0" />
                <div>
                  <div className="font-medium text-zinc-700 dark:text-zinc-200">
                    {t('account.cloudUnavailableTitle')}
                  </div>
                  <div className="mt-0.5 text-xs leading-5">
                    {t('account.cloudUnavailableBody')}
                  </div>
                </div>
              </div>
            ) : accountUser ? (
              <div>
                <div className="flex items-center gap-3">
                  {displayAvatar ? (
                    <img
                      src={displayAvatar}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="h-9 w-9 shrink-0 rounded-full bg-zinc-100 object-cover dark:bg-zinc-800"
                    />
                  ) : (
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-sm font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                      {initial}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                      {displayName}
                    </div>
                    {accountSubtitle && (
                      <div className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                        {accountSubtitle}
                      </div>
                    )}
                  </div>
                  <Cloud size={17} className="shrink-0 text-zinc-500 dark:text-zinc-400" />
                </div>
                <div
                  className={
                    syncStatus === 'error'
                      ? 'mt-2.5 text-xs text-red-600 dark:text-red-400'
                      : 'mt-2.5 text-xs text-zinc-500 dark:text-zinc-400'
                  }
                  role="status"
                  aria-live="polite"
                >
                  {statusText}
                </div>
                {actionError && (
                  <div className="mt-1 text-xs text-red-600 dark:text-red-400">{actionError}</div>
                )}
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSync}
                    disabled={busy !== null || syncStatus === 'syncing'}
                    className={smallButton}
                  >
                    <RefreshCw size={13} className={isSyncing ? 'animate-spin' : undefined} />
                    {t('account.syncNow')}
                  </button>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    disabled={busy !== null}
                    className={smallButton}
                  >
                    <LogOut size={13} />
                    {t('account.signOut')}
                  </button>
                </div>
              </div>
            ) : anyMethodAvailable ? (
              <div>
                <div className="flex items-start gap-2.5">
                  <Cloud size={17} className="mt-0.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
                  <div>
                    <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                      {t('account.syncTitle')}
                    </div>
                    <p className="mt-1 text-xs leading-5 text-zinc-500 dark:text-zinc-400">
                      {t('account.syncBody')}
                    </p>
                  </div>
                </div>
                {syncError && (
                  <div className="mt-2 text-xs text-red-600 dark:text-red-400">{syncError}</div>
                )}
                <div className="mt-4 space-y-2">
                  {googleAvailable && (
                    <a href={googleSignInUrl()} className={providerButton}>
                      <span className={providerIconClass}>
                        <GoogleIcon />
                      </span>
                      <span className="flex-1">{t('account.continueGoogle')}</span>
                      <ChevronRight size={15} className="text-zinc-500 dark:text-zinc-400" />
                    </a>
                  )}
                  {githubAvailable && (
                    <a href={githubSignInUrl()} className={providerButton}>
                      <span className={providerIconClass}>
                        <Github size={15} />
                      </span>
                      <span className="flex-1">{t('account.continueGithub')}</span>
                      <ChevronRight size={15} className="text-zinc-500 dark:text-zinc-400" />
                    </a>
                  )}
                  {emailAvailable && (
                    <button
                      type="button"
                      aria-expanded={showEmailForm}
                      onClick={() => {
                        setShowEmailForm((value) => !value)
                        setEmailError('')
                        setEmailMessage('')
                      }}
                      className={providerButton}
                    >
                      <span className={providerIconClass}>
                        <Mail size={15} />
                      </span>
                      <span className="flex-1">{t('account.continueEmail')}</span>
                      <ChevronRight
                        size={15}
                        className={`text-zinc-500 transition-transform duration-200 dark:text-zinc-400 ${showEmailForm ? 'rotate-90' : ''}`}
                      />
                    </button>
                  )}
                </div>
                {emailAvailable && showEmailForm && (
                  <form
                    onSubmit={emailSent ? handleVerifyEmailCode : handleSendEmailCode}
                    className="mt-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-700 dark:bg-zinc-800/40"
                  >
                    {!emailSent ? (
                      <>
                        <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300">
                          {t('account.emailLabel')}
                          <input
                            type="email"
                            required
                            autoComplete="email"
                            autoFocus
                            value={email}
                            disabled={emailBusy !== null}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder={t('account.emailPlaceholder')}
                            className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-base text-zinc-900 outline-none transition-colors focus:border-zinc-400 disabled:opacity-60 sm:py-1.5 sm:text-sm dark:border-zinc-700 dark:bg-zinc-900/70 dark:text-zinc-100 dark:focus:border-zinc-500"
                          />
                        </label>
                        {emailError && (
                          <div className="mt-2 text-xs text-red-600 dark:text-red-400" role="alert">
                            {emailError}
                          </div>
                        )}
                        <button
                          type="submit"
                          disabled={emailBusy !== null}
                          className="mt-3 flex h-9 w-full items-center justify-center rounded-lg bg-zinc-900 px-3 text-sm font-medium text-white transition-colors hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
                        >
                          {emailBusy === 'send' ? t('account.sending') : t('account.sendCode')}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowEmailForm(false)
                            setEmailError('')
                            setEmailMessage('')
                          }}
                          className="mt-2 w-full text-center text-xs text-zinc-500 transition-colors hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                        >
                          {t('common.cancel')}
                        </button>
                      </>
                    ) : (
                      <>
                        {emailMessage && !emailError && (
                          <p
                            className="text-xs leading-5 text-zinc-500 dark:text-zinc-400"
                            role="status"
                          >
                            {emailMessage}
                          </p>
                        )}
                        <label className="mt-3 block text-xs font-medium text-zinc-600 dark:text-zinc-300">
                          {t('account.codeLabel')}
                          <input
                            type="text"
                            required
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            pattern="[0-9]{6}"
                            maxLength={6}
                            autoFocus
                            value={emailCode}
                            disabled={emailBusy !== null}
                            onChange={(e) =>
                              setEmailCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                            }
                            placeholder={t('account.codePlaceholder')}
                            className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-base tracking-[0.25em] text-zinc-900 outline-none transition-colors focus:border-zinc-400 sm:py-1.5 sm:text-sm dark:border-zinc-700 dark:bg-zinc-900/70 dark:text-zinc-100 dark:focus:border-zinc-500"
                          />
                        </label>
                        {emailError && (
                          <div className="mt-2 text-xs text-red-600 dark:text-red-400" role="alert">
                            {emailError}
                          </div>
                        )}
                        <button
                          type="submit"
                          disabled={emailBusy !== null || emailCode.length !== 6}
                          className="mt-3 flex h-9 w-full items-center justify-center rounded-lg bg-zinc-900 px-3 text-sm font-medium text-white transition-colors hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
                        >
                          {emailBusy === 'verify' ? t('account.verifying') : t('account.verifyCode')}
                        </button>
                        <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
                          <button
                            type="button"
                            disabled={emailBusy !== null}
                            onClick={() => {
                              setEmailSent(false)
                              setEmailCode('')
                              setEmailError('')
                              setEmailMessage('')
                            }}
                            className="text-zinc-500 transition-colors hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                          >
                            {t('account.changeEmail')}
                          </button>
                          <button
                            type="button"
                            disabled={emailBusy !== null}
                            onClick={() => void handleSendEmailCode()}
                            className="font-medium text-zinc-600 transition-colors hover:text-zinc-900 disabled:opacity-50 dark:text-zinc-300 dark:hover:text-zinc-100"
                          >
                            {t('account.resendCode')}
                          </button>
                        </div>
                      </>
                    )}
                  </form>
                )}
              </div>
            ) : (
              <div className="flex items-start gap-2.5 text-sm text-zinc-500 dark:text-zinc-400">
                <CloudOff size={17} className="mt-0.5 shrink-0" />
                <div>
                  <div className="font-medium text-zinc-700 dark:text-zinc-200">
                    {t('account.signInUnavailableTitle')}
                  </div>
                  <div className="mt-0.5 text-xs leading-5">
                    {t('account.signInUnavailableBody')}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between py-2.5 text-sm">
            <span className="font-medium text-zinc-700 dark:text-zinc-100">
              {t('common.storage')}
            </span>
            <span className="text-zinc-500 dark:text-zinc-400">
              {cloudAvailable && accountUser
                ? t('common.browserAndCloud')
                : t('common.browserOnly')}
            </span>
          </div>
          <div className="flex items-center justify-between py-2.5 text-sm">
            <span className="font-medium text-zinc-700 dark:text-zinc-100">
              {t('common.pages')}
            </span>
            <span className="text-zinc-500 dark:text-zinc-400">
              {t('account.pagesCount', {
                count: pageCount,
                label: pageCount === 1 ? t('account.page') : t('account.pagesPlural'),
              })}
            </span>
          </div>

          <div className="my-2 h-px bg-zinc-100 dark:bg-zinc-800" aria-hidden />

          <button type="button" onClick={onEditProfile} className={rowButton}>
            <span>
              {isLocal ? t('common.editLocalProfile') : t('common.editProfile')}
            </span>
            <ChevronRight size={16} className="text-zinc-500 dark:text-zinc-400" />
          </button>
          <button type="button" onClick={onExportPages} className={rowButton}>
            <span>{t('common.exportPages')}</span>
            <Download size={16} className="text-zinc-500 dark:text-zinc-400" />
          </button>

          <div className="my-2 h-px bg-zinc-100 dark:bg-zinc-800" aria-hidden />

          <button
            type="button"
            onClick={onDeleteAll}
            className="flex w-full items-center py-2.5 text-left text-sm font-medium text-red-600 transition-colors hover:text-red-500 dark:text-red-400 dark:hover:text-red-300"
          >
            {t('common.deleteAllPages')}
          </button>

          <div className="mt-2 flex items-center gap-3 border-t border-zinc-100 pt-3 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
            <a href="/privacy" className="transition-colors hover:text-zinc-900 dark:hover:text-zinc-100">
              {t('account.privacy')}
            </a>
            <span aria-hidden="true">·</span>
            <a href="/terms" className="transition-colors hover:text-zinc-900 dark:hover:text-zinc-100">
              {t('account.terms')}
            </a>
          </div>
        </div>
      </div>
    </div>
  )
}

import { useState } from 'react'
import {
  ChevronRight,
  Cloud,
  CloudOff,
  Download,
  LogIn,
  LogOut,
  RefreshCw,
  X,
} from 'lucide-react'
import { useStore } from '../store/useStore'
import { useModalFocus } from '../lib/useModalFocus'
import {
  githubSignInUrl,
  googleSignInUrl,
  microsoftSignInUrl,
  requestEmailCode,
  verifyEmailCode,
} from '../lib/cloudApi'
import { probeCloud, signOut, syncNow } from '../lib/cloudSync'

const rowButton =
  'flex w-full items-center justify-between rounded-md py-2.5 text-left text-sm font-medium text-zinc-700 transition-colors hover:text-zinc-950 dark:text-zinc-100 dark:hover:text-white'

const smallButton =
  'inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 hover:text-zinc-950 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800 dark:hover:text-white'

function formatSyncTime(timestamp) {
  if (!timestamp) return ''
  return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

export default function AccountModal({ onClose, onEditProfile, onExportPages, onDeleteAll }) {
  const pageCount = useStore((s) => s.pages.length)
  const cloudAvailable = useStore((s) => s.cloudAvailable)
  const authEnabled = useStore((s) => s.authEnabled)
  const authMethods = useStore((s) => s.authMethods)
  const accountUser = useStore((s) => s.accountUser)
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
  const dialogRef = useModalFocus(onClose)

  const methods = authMethods || {
    github: false,
    google: false,
    microsoft: false,
    email: false,
  }
  const githubAvailable =
    Boolean(methods.github) ||
    (authEnabled && !methods.google && !methods.microsoft && !methods.email)
  const googleAvailable = Boolean(methods.google)
  const microsoftAvailable = Boolean(methods.microsoft)
  const emailAvailable = Boolean(methods.email)
  const anyMethodAvailable =
    githubAvailable || googleAvailable || microsoftAvailable || emailAvailable

  const displayName = accountUser?.name?.trim() || accountUser?.login || ''
  const accountSubtitle = accountUser?.email
    ? accountUser.email
    : accountUser?.login?.includes('@')
      ? accountUser.login
      : `@${accountUser?.login || ''}`
  const initial = displayName.slice(0, 1).toUpperCase() || '?'
  const statusText =
    syncStatus === 'syncing'
      ? 'Syncing…'
      : syncStatus === 'offline'
        ? 'Offline, will retry'
        : syncStatus === 'error'
          ? syncError || 'Sync failed'
          : syncStatus === 'synced'
            ? lastSyncedAt
              ? `Synced at ${formatSyncTime(lastSyncedAt)}`
              : 'Synced'
            : 'Ready'

  const handleSync = async () => {
    setBusy('sync')
    setActionError('')
    try {
      const result = await syncNow({ force: true })
      if (result?.error) setActionError(result.error.message || 'Sync failed')
    } finally {
      setBusy(null)
    }
  }

  const handleSignOut = async () => {
    setBusy('signout')
    setActionError('')
    try {
      await signOut()
    } catch (err) {
      setActionError(err?.message || 'Could not sign out')
    } finally {
      setBusy(null)
    }
  }

  const handleSendEmailCode = async (e) => {
    e?.preventDefault()
    setEmailBusy('send')
    setEmailError('')
    setEmailMessage('')
    try {
      await requestEmailCode(email.trim())
      setEmailSent(true)
      setEmailMessage(`Code sent to ${email.trim()}. It expires in 10 minutes.`)
    } catch (err) {
      setEmailError(err?.message || 'Could not send the code')
    } finally {
      setEmailBusy(null)
    }
  }

  const handleVerifyEmailCode = async (e) => {
    e?.preventDefault()
    setEmailBusy('verify')
    setEmailError('')
    try {
      await verifyEmailCode(email.trim(), emailCode.trim())
      const data = await probeCloud()
      if (!data?.user) {
        setEmailError('Signed in, but the session could not be confirmed. Try again.')
        return
      }
      setShowEmailForm(false)
      setEmailSent(false)
      setEmailCode('')
      setEmailMessage('')
    } catch (err) {
      setEmailError(err?.message || 'Could not verify the code')
    } finally {
      setEmailBusy(null)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Account"
    >
      <button
        type="button"
        aria-label="Close account"
        className="absolute inset-0 bg-zinc-950/40 backdrop-blur-[1px] dark:bg-black/60"
        onClick={onClose}
      />
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="relative max-h-[calc(100dvh-2rem)] w-full max-w-[460px] overflow-y-auto overscroll-contain rounded-2xl border border-zinc-200 bg-white shadow-2xl outline-none dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-zinc-100 bg-white px-5 py-3.5 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-[15px] font-semibold text-zinc-900 dark:text-zinc-50">Account</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account"
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X size={17} />
          </button>
        </div>
        <div className="px-5 py-3">
          <div className="rounded-xl border border-zinc-100 p-3 dark:border-zinc-800">
            {!cloudAvailable ? (
              <div className="flex items-start gap-2.5 text-sm text-zinc-500 dark:text-zinc-400">
                <CloudOff size={17} className="mt-0.5 shrink-0" />
                <div>
                  <div className="font-medium text-zinc-700 dark:text-zinc-200">Cloud sync</div>
                  <div className="mt-0.5 text-xs">
                    Not available in this build. Pages stay in this browser.
                  </div>
                </div>
              </div>
            ) : accountUser ? (
              <div>
                <div className="flex items-center gap-3">
                  {accountUser.avatarUrl ? (
                    <img
                      src={accountUser.avatarUrl}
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
                    <div className="truncate text-xs text-zinc-400 dark:text-zinc-500">
                      {accountSubtitle}
                    </div>
                  </div>
                  <Cloud size={17} className="shrink-0 text-zinc-400 dark:text-zinc-500" />
                </div>
                <div
                  className="mt-2.5 text-xs text-zinc-500 dark:text-zinc-400"
                  role="status"
                  aria-live="polite"
                >
                  {busy === 'sync' ? 'Syncing…' : statusText}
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
                    <RefreshCw
                      size={13}
                      className={busy === 'sync' ? 'animate-spin' : undefined}
                    />
                    Sync now
                  </button>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    disabled={busy !== null}
                    className={smallButton}
                  >
                    <LogOut size={13} />
                    Sign out
                  </button>
                </div>
              </div>
            ) : anyMethodAvailable ? (
              <div>
                <div className="flex items-start gap-2.5">
                  <Cloud size={17} className="mt-0.5 shrink-0 text-zinc-400 dark:text-zinc-500" />
                  <div>
                    <div className="text-sm font-medium text-zinc-700 dark:text-zinc-100">
                      Sync across devices
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                      Sign in to back up pages and publish public links. Local pages are kept and
                      merged on first sync.
                    </p>
                  </div>
                </div>
                {syncError && (
                  <div className="mt-2 text-xs text-red-600 dark:text-red-400">{syncError}</div>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {googleAvailable && (
                    <a href={googleSignInUrl()} className={smallButton}>
                      <LogIn size={13} />
                      Sign in with Google
                    </a>
                  )}
                  {microsoftAvailable && (
                    <a href={microsoftSignInUrl()} className={smallButton}>
                      <LogIn size={13} />
                      Sign in with Microsoft
                    </a>
                  )}
                  {githubAvailable && (
                    <a href={githubSignInUrl()} className={smallButton}>
                      <LogIn size={13} />
                      Sign in with GitHub
                    </a>
                  )}
                  {emailAvailable && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowEmailForm((value) => !value)
                        setEmailError('')
                        setEmailMessage('')
                      }}
                      className={smallButton}
                    >
                      <LogIn size={13} />
                      Sign in with email
                    </button>
                  )}
                </div>
                {emailAvailable && showEmailForm && (
                  <form
                    onSubmit={emailSent ? handleVerifyEmailCode : handleSendEmailCode}
                    className="mt-3 rounded-lg border border-zinc-100 p-3 dark:border-zinc-800"
                  >
                    <label className="block text-xs text-zinc-500 dark:text-zinc-400">
                      Email
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        disabled={emailSent || emailBusy !== null}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="mt-1 w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-base text-zinc-900 outline-none focus:border-zinc-400 disabled:opacity-60 sm:py-1.5 sm:text-sm dark:border-zinc-700 dark:bg-zinc-800/50 dark:text-zinc-100"
                      />
                    </label>
                    {emailSent && (
                      <label className="mt-3 block text-xs text-zinc-500 dark:text-zinc-400">
                        Sign-in code
                        <input
                          type="text"
                          required
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          pattern="[0-9]{6}"
                          maxLength={6}
                          value={emailCode}
                          disabled={emailBusy !== null}
                          onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="123456"
                          className="mt-1 w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-base tracking-[0.2em] text-zinc-900 outline-none focus:border-zinc-400 sm:py-1.5 sm:text-sm dark:border-zinc-700 dark:bg-zinc-800/50 dark:text-zinc-100"
                        />
                      </label>
                    )}
                    {emailMessage && (
                      <div className="mt-2 text-xs text-zinc-500 dark:text-zinc-400" role="status">
                        {emailMessage}
                      </div>
                    )}
                    {emailError && (
                      <div className="mt-2 text-xs text-red-600 dark:text-red-400" role="alert">
                        {emailError}
                      </div>
                    )}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button type="submit" disabled={emailBusy !== null} className={smallButton}>
                        {emailBusy === 'send'
                          ? 'Sending.'
                          : emailBusy === 'verify'
                            ? 'Verifying.'
                            : emailSent
                              ? 'Verify code'
                              : 'Send code'}
                      </button>
                      {emailSent && (
                        <button
                          type="button"
                          disabled={emailBusy !== null}
                          onClick={() => {
                            setEmailSent(false)
                            setEmailCode('')
                            setEmailError('')
                            setEmailMessage('')
                          }}
                          className="text-xs text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                        >
                          Change email
                        </button>
                      )}
                      {!emailSent && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowEmailForm(false)
                            setEmailError('')
                            setEmailMessage('')
                          }}
                          className="text-xs text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </form>
                )}
              </div>
            ) : (
              <div className="flex items-start gap-2.5 text-sm text-zinc-500 dark:text-zinc-400">
                <CloudOff size={17} className="mt-0.5 shrink-0" />
                <div>
                  <div className="font-medium text-zinc-700 dark:text-zinc-200">Cloud sync</div>
                  <div className="mt-0.5 text-xs">
                    Server is online but sign-in is not configured.
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between py-2.5 text-sm">
            <span className="font-medium text-zinc-700 dark:text-zinc-100">Storage</span>
            <span className="text-zinc-400 dark:text-zinc-500">
              {cloudAvailable && accountUser ? 'This browser + cloud' : 'This browser'}
            </span>
          </div>
          <div className="flex items-center justify-between py-2.5 text-sm">
            <span className="font-medium text-zinc-700 dark:text-zinc-100">Pages</span>
            <span className="text-zinc-400 dark:text-zinc-500">
              {pageCount} {pageCount === 1 ? 'page' : 'pages'}
            </span>
          </div>

          <div className="my-2 h-px bg-zinc-100 dark:bg-zinc-800" aria-hidden />

          <button type="button" onClick={onEditProfile} className={rowButton}>
            <span>Edit profile</span>
            <ChevronRight size={16} className="text-zinc-400 dark:text-zinc-500" />
          </button>
          <button type="button" onClick={onExportPages} className={rowButton}>
            <span>Export pages</span>
            <Download size={16} className="text-zinc-400 dark:text-zinc-500" />
          </button>

          <div className="my-2 h-px bg-zinc-100 dark:bg-zinc-800" aria-hidden />

          <button
            type="button"
            onClick={onDeleteAll}
            className="flex w-full items-center py-2.5 text-left text-sm font-medium text-red-600 transition-colors hover:text-red-500 dark:text-red-400 dark:hover:text-red-300"
          >
            Delete all pages
          </button>
        </div>
      </div>
    </div>
  )
}

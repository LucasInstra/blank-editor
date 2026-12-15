import { useEffect, useState, useSyncExternalStore } from 'react'
import { useStore } from '../store/useStore'
import { useModalFocus } from '../lib/useModalFocus'
import { resolveTheme } from '../lib/editorPreferences'

const INFO = {
  about: {
    title: 'About Padly',
    body: 'Padly is a minimalist writing space that lives in your browser. Pages are saved locally on your device, and you can optionally sign in with GitHub to sync across devices and publish read-only links.',
  },
  updates: {
    title: 'Updates',
    body: 'This version includes image editing and resizing, Markdown preview, version history, public share links and optional GitHub cloud sync.',
  },
  terms: {
    title: 'Terms',
    body: 'Padly is provided as-is, without warranties. Your writing belongs to you. Local pages stay on this device; cloud pages are stored only if you sign in to a configured backend.',
  },
}

function subscribeSystemTheme(callback) {
  const mq = window.matchMedia('(prefers-color-scheme: dark)')
  mq.addEventListener('change', callback)
  return () => mq.removeEventListener('change', callback)
}

function getSystemPrefersDark() {
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

function InfoDialog({ info, onClose }) {
  const dialogRef = useModalFocus(onClose)
  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={info.title}
    >
      <button
        type="button"
        aria-label={`Close ${info.title}`}
        className="absolute inset-0 bg-zinc-950/40 backdrop-blur-[1px] dark:bg-black/60"
        onClick={onClose}
      />
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="relative w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl outline-none dark:border-zinc-800 dark:bg-zinc-900"
      >
        <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">{info.title}</h2>
        <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">{info.body}</p>
        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}

export default function WelcomeScreen() {
  const theme = useStore((s) => s.theme)
  const completeWelcome = useStore((s) => s.completeWelcome)
  const [infoKey, setInfoKey] = useState(null)
  const prefersDark = useSyncExternalStore(
    subscribeSystemTheme,
    getSystemPrefersDark,
    () => false
  )
  const isDark = resolveTheme(theme, prefersDark)

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark)
  }, [isDark])

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#fbfaf8] p-4 font-sans text-zinc-900 antialiased sm:p-6 dark:bg-zinc-950 dark:text-zinc-100">
      <main
        className="flex w-full max-w-[540px] flex-col rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-9 dark:border-zinc-800 dark:bg-zinc-900"
        style={{ minHeight: 'min(720px, calc(100dvh - 2rem))' }}
      >
        <img
          src="/favicon-filled.svg"
          alt=""
          className="h-16 w-16 shrink-0 select-none"
          draggable="false"
        />
        <h1 className="mt-7 text-3xl font-semibold tracking-tight text-zinc-900 sm:text-[32px] dark:text-zinc-50">
          The simplest way to write
        </h1>
        <p className="mt-3 text-lg leading-snug text-zinc-500 dark:text-zinc-400">
          No setup or fuss, just open a tab and start writing.
        </p>
        <div className="mt-6 space-y-5 text-[16px] leading-[1.65] text-zinc-700 dark:text-zinc-200">
          <p>
            Most text editors are bloated with features you&apos;ll never use. They get in the way
            and make writing harder than it needs to be.
          </p>
          <p>
            Padly keeps it simple. No setup, no complex file systems, no more clutter. Just the
            essentials to think and write clearly.
          </p>
          <p>
            Whether you&apos;re drafting a blog post, a difficult email, or a quick note for
            yourself, writing here feels easier.
          </p>
        </div>
        <div className="flex-1" />
        <div className="mt-8 flex flex-col gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-3 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800 dark:bg-zinc-900/70">
          <p className="px-1 text-sm text-zinc-700 dark:text-zinc-200">
            Get focused and write with clarity.
          </p>
          <button
            type="button"
            autoFocus
            onClick={completeWelcome}
            className="shrink-0 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
          >
            Start writing
          </button>
        </div>
        <footer className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-[13px] text-zinc-500 dark:text-zinc-400">
          <nav aria-label="Padly information" className="flex flex-wrap items-center gap-2">
            {Object.entries(INFO).map(([key, item], index) => (
              <span key={key} className="inline-flex items-center gap-2">
                {index > 0 && <span aria-hidden="true">·</span>}
                <button
                  type="button"
                  onClick={() => setInfoKey(key)}
                  className="transition-colors hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  {item.title === 'About Padly' ? 'About' : item.title}
                </button>
              </span>
            ))}
          </nav>
          <span>© 2026 Padly</span>
        </footer>
      </main>
      {infoKey && <InfoDialog info={INFO[infoKey]} onClose={() => setInfoKey(null)} />}
    </div>
  )
}

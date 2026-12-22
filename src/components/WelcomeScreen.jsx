import { useCallback, useEffect, useState } from 'react'
import { useStore } from '../store/useStore'
import { useModalFocus } from '../lib/useModalFocus'
import { registerEscape } from '../lib/escapeStack'
import { useT } from '../lib/i18n'

function infoFor(t) {
  return {
    about: {
      title: t('welcome.aboutTitle'),
      label: t('welcome.about'),
      body: t('welcome.aboutBody'),
    },
    updates: {
      title: t('welcome.updatesTitle'),
      label: t('welcome.updates'),
      body: t('welcome.updatesBody'),
    },
  }
}

function InfoDialog({ info, onClose, t }) {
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
        aria-label={`${t('common.close')} ${info.title}`}
        className="absolute inset-0 bg-zinc-950/40 backdrop-blur-[1px] dark:bg-black/60"
        onClick={onClose}
      />
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="relative max-h-[calc(100dvh-2rem)] w-full max-w-sm overflow-y-auto overscroll-contain rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl outline-none dark:border-zinc-800 dark:bg-zinc-900"
      >
        <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">{info.title}</h2>
        <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">{info.body}</p>
        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            {t('common.close')}
          </button>
        </div>
      </div>
    </div>
  )
}

export default function WelcomeScreen() {
  const t = useT()
  const language = useStore((s) => s.language)
  const setLanguage = useStore((s) => s.setLanguage)
  const completeWelcome = useStore((s) => s.completeWelcome)
  const [infoKey, setInfoKey] = useState(null)
  const INFO = infoFor(t)

  const startWriting = useCallback(() => {
    completeWelcome()
    requestAnimationFrame(() => {
      const editor = document.querySelector(
        '.ProseMirror, textarea[data-testid="markdown-source"], textarea.editor-source'
      )
      if (editor instanceof HTMLElement) editor.focus()
    })
  }, [completeWelcome])

  useEffect(() => {
    return registerEscape(startWriting)
  }, [startWriting])

  return (
    <>
      <button
        type="button"
        aria-label={t('welcome.start')}
        onClick={startWriting}
        className="fixed inset-0 z-[69] bg-black/25 xl:hidden"
      />
      <aside
        role="dialog"
        aria-labelledby="welcome-title"
        data-testid="welcome-panel"
        className="fixed top-3 right-3 bottom-3 z-[70] flex w-[min(470px,calc(100vw-1.5rem))] flex-col overflow-y-auto overscroll-contain rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl sm:p-8 dark:border-zinc-800 dark:bg-[#1c1c20]"
      >
        <img
          src="/favicon-filled.svg"
          alt=""
          className="h-14 w-14 shrink-0 select-none"
          draggable="false"
        />
        <h1
          id="welcome-title"
          className="mt-6 text-[32px] leading-tight font-semibold tracking-tight text-zinc-900 dark:text-zinc-50"
        >
          {t('welcome.title')}
        </h1>
        <p className="mt-2.5 text-base leading-snug text-zinc-500 dark:text-zinc-400">
          {t('welcome.subtitle')}
        </p>
        <div className="mt-6 space-y-5 text-base leading-[1.6] text-zinc-700 dark:text-zinc-200">
          <p>{t('welcome.p1')}</p>
          <p>{t('welcome.p2')}</p>
          <p>{t('welcome.p3')}</p>
        </div>
        <div className="min-h-6 flex-1" />
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-900/70">
          <p className="min-w-[8rem] flex-1 px-1 text-sm leading-snug text-zinc-700 dark:text-zinc-200">
            {t('welcome.focus')}
          </p>
          <button
            type="button"
            onClick={startWriting}
            className="shrink-0 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
          >
            {t('welcome.start')}
          </button>
        </div>
        <footer className="mt-5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 text-[13px] text-zinc-500 dark:text-zinc-400">
          <nav aria-label={t('welcome.navAria')} className="flex flex-wrap items-center gap-2">
            {Object.entries(INFO).map(([key, item], index) => (
              <span key={key} className="inline-flex items-center gap-2">
                {index > 0 && <span aria-hidden="true">·</span>}
                <button
                  type="button"
                  onClick={() => setInfoKey(key)}
                  className="transition-colors hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  {item.label}
                </button>
              </span>
            ))}
            <span aria-hidden="true">·</span>
            <a href="/privacy" className="transition-colors hover:text-zinc-900 dark:hover:text-zinc-100">
              {t('welcome.privacy')}
            </a>
            <span aria-hidden="true">·</span>
            <a href="/terms" className="transition-colors hover:text-zinc-900 dark:hover:text-zinc-100">
              {t('welcome.terms')}
            </a>
          </nav>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setLanguage(language === 'pt-BR' ? 'en' : 'pt-BR')}
              className="font-medium text-zinc-500 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            >
              {t('welcome.language')}
            </button>
            <span>© 2026 Padly</span>
          </div>
        </footer>
      </aside>
      {infoKey && (
        <InfoDialog info={INFO[infoKey]} onClose={() => setInfoKey(null)} t={t} />
      )}
    </>
  )
}

import { Component, lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react'
import Layout from './components/Layout'
import { useStore } from './store/useStore'
import {
  ignorePendingForNextRead,
  subscribeToExternalWrites,
  suppressNextWriteAnnounce,
} from './lib/persistStorage'
import { initCloudSync } from './lib/cloudSync'
import { readStoredLanguage } from './lib/theme'
import { translate } from './lib/i18n'

// Lazy-load heavy routes and the TipTap editor so the initial shell paints immediately.
const Editor = lazy(() => import('./components/Editor'))
const LegalPage = lazy(() => import('./components/LegalPage'))
const SharedPage = lazy(() => import('./components/SharedPage'))
const WelcomeScreen = lazy(() => import('./components/WelcomeScreen'))

function subscribePathname(callback) {
  window.addEventListener('popstate', callback)
  return () => window.removeEventListener('popstate', callback)
}

function getPathname() {
  return typeof window === 'undefined' ? '/' : window.location.pathname
}

function getSharedSlug(pathname) {
  const match = /^\/s\/([A-Za-z0-9_-]{1,64})\/?$/.exec(pathname || '')
  return match ? match[1] : null
}

function getLegalPage(pathname) {
  const match = /^\/(privacy|terms)\/?$/.exec(pathname || '')
  return match ? match[1] : null
}

class AppErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error) {
    console.error('[app] render error', error)
  }

  render() {
    if (this.state.hasError) {
      const lang = readStoredLanguage()
      return (
        <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-6 text-center">
          <h1 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            {translate(lang, 'app.errorTitle')}
          </h1>
          <p className="max-w-sm text-sm text-zinc-500 dark:text-zinc-400">
            {translate(lang, 'app.errorBody')}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-1 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            {translate(lang, 'app.reload')}
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

function PageLoadingFallback() {
  const lang = readStoredLanguage()
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#fbfaf8] text-sm text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400">
      {translate(lang, 'app.loading')}
    </div>
  )
}

function EditorApp() {
  const [ready, setReady] = useState(() => useStore.persist.hasHydrated())
  const [syncVersion, setSyncVersion] = useState(0)
  const hasSeenWelcome = useStore((s) => s.hasSeenWelcome)

  useEffect(() => {
    let cancelled = false
    let unsub = null
    const finish = () => {
      if (cancelled) return
      cancelled = true
      unsub?.()
      useStore.getState().initStore()
      setReady(true)
    }
    if (useStore.persist.hasHydrated()) {
      finish()
      return undefined
    }
    unsub = useStore.persist.onFinishHydration(finish)
    return () => {
      cancelled = true
      unsub?.()
    }
  }, [])

  // Another tab wrote the IndexedDB store: read the remote value (ignoring any
  // unsent local batch), merge pages per id/updatedAt, then persist the merged
  // state once without echoing a broadcast back. Only listen after hydration.
  useEffect(() => {
    if (!ready) return undefined
    let cancelled = false
    return subscribeToExternalWrites(() => {
      ignorePendingForNextRead()
      void Promise.resolve(useStore.persist.rehydrate())
        .then(() => {
          if (cancelled) return
          suppressNextWriteAnnounce()
          useStore.setState((state) => ({
            externalContentVersion: state.externalContentVersion + 1,
          }))
          setSyncVersion((v) => v + 1)
        })
        .catch((err) => {
          console.warn('[storage] cross-tab rehydrate failed', err)
        })
    })
  }, [ready])

  // Probe the optional cloud backend and start debounced sync when signed in.
  useEffect(() => {
    if (!ready) return undefined
    return initCloudSync()
  }, [ready])

  if (!ready) return <PageLoadingFallback />

  return (
    <>
      <Layout>
        <AppErrorBoundary>
          <Suspense fallback={<div className="min-h-[50vh]" aria-hidden="true" />}>
            <Editor syncVersion={syncVersion} />
          </Suspense>
        </AppErrorBoundary>
      </Layout>
      {!hasSeenWelcome && (
        <Suspense fallback={null}>
          <WelcomeScreen />
        </Suspense>
      )}
    </>
  )
}

function App() {
  const pathname = useSyncExternalStore(subscribePathname, getPathname, () => '/')
  const legalPage = getLegalPage(pathname)
  if (legalPage) {
    return (
      <AppErrorBoundary>
        <Suspense fallback={<PageLoadingFallback />}>
          <LegalPage page={legalPage} />
        </Suspense>
      </AppErrorBoundary>
    )
  }
  const sharedSlug = getSharedSlug(pathname)
  if (sharedSlug) {
    return (
      <AppErrorBoundary>
        <Suspense fallback={<PageLoadingFallback />}>
          <SharedPage slug={sharedSlug} />
        </Suspense>
      </AppErrorBoundary>
    )
  }
  return (
    <AppErrorBoundary>
      <EditorApp />
    </AppErrorBoundary>
  )
}

export default App

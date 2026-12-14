import { lazy, Suspense, useEffect, useState } from 'react'
import Layout from './components/Layout'
import { useStore } from './store/useStore'
import { subscribeToExternalWrites } from './lib/persistStorage'

// The TipTap editor is the largest dependency; load it after the shell paints.
const Editor = lazy(() => import('./components/Editor'))

const HYDRATION_TIMEOUT_MS = 2000

function App() {
  const [ready, setReady] = useState(() => useStore.persist.hasHydrated())
  const [syncVersion, setSyncVersion] = useState(0)

  useEffect(() => {
    let cancelled = false
    let unsub = null
    let timeoutId = null
    const finish = () => {
      if (cancelled) return
      cancelled = true
      if (timeoutId) clearTimeout(timeoutId)
      unsub?.()
      useStore.getState().initStore()
      setReady(true)
    }
    if (useStore.persist.hasHydrated()) {
      finish()
      return undefined
    }
    unsub = useStore.persist.onFinishHydration(finish)
    // Storage corruption or a rejected hydrate never fires onFinishHydration;
    // fall through to a working local editor instead of an endless loader.
    timeoutId = setTimeout(() => {
      if (!cancelled && !useStore.persist.hasHydrated()) {
        console.warn('[store] hydration timed out; continuing with local state')
        finish()
      }
    }, HYDRATION_TIMEOUT_MS)
    return () => {
      cancelled = true
      if (timeoutId) clearTimeout(timeoutId)
      unsub?.()
    }
  }, [])

  // Another tab wrote the IndexedDB store: reload pages/preferences here and
  // bump a React-only counter so the editor shows the fresh content. Only
  // listen after initial hydration so the two runs never overlap.
  useEffect(() => {
    if (!ready) return undefined
    return subscribeToExternalWrites(() => {
      void useStore.persist.rehydrate().then(() => {
        setSyncVersion((v) => v + 1)
      })
    })
  }, [ready])

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fbfaf8] text-sm text-zinc-400 dark:bg-zinc-900">
        Loading…
      </div>
    )
  }

  return (
    <Layout>
      <Suspense fallback={<div className="min-h-[50vh]" aria-hidden="true" />}>
        <Editor syncVersion={syncVersion} />
      </Suspense>
    </Layout>
  )
}

export default App

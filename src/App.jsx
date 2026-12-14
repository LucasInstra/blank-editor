import { lazy, Suspense, useEffect, useState } from 'react'
import Layout from './components/Layout'
import { useStore } from './store/useStore'
import {
  ignorePendingForNextRead,
  subscribeToExternalWrites,
  suppressNextWriteAnnounce,
} from './lib/persistStorage'

// The TipTap editor is the largest dependency; load it after the shell paints.
const Editor = lazy(() => import('./components/Editor'))

function App() {
  const [ready, setReady] = useState(() => useStore.persist.hasHydrated())
  const [syncVersion, setSyncVersion] = useState(0)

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
    return subscribeToExternalWrites(() => {
      ignorePendingForNextRead()
      void useStore.persist.rehydrate().then(() => {
        suppressNextWriteAnnounce()
        useStore.setState((state) => ({
          externalContentVersion: state.externalContentVersion + 1,
        }))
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

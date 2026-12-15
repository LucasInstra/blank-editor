import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

const CACHEABLE_ORIGINS = new Set([
  'https://fonts.googleapis.com',
  'https://fonts.gstatic.com',
])

function cacheableUrl(raw) {
  try {
    const url = new URL(raw, window.location.origin)
    const sameOrigin = url.origin === window.location.origin
    if (sameOrigin && (url.pathname.startsWith('/api/') || url.pathname === '/sw.js')) return null
    if (sameOrigin || CACHEABLE_ORIGINS.has(url.origin)) return url.href
  } catch {
    // Ignore malformed resource entries.
  }
  return null
}

// Offline support: the production build registers a service worker that caches
// the app shell, fonts and lazy chunks as they finish loading, so Padly opens
// and saves without a network connection.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then(() => navigator.serviceWorker.ready)
      .then((registration) => {
        const known = new Set()
        const send = (urls) => {
          if (urls.length === 0) return
          const target = navigator.serviceWorker.controller || registration.active
          target?.postMessage({ type: 'CACHE_URLS', urls })
        }
        const collect = (entries) => {
          const fresh = []
          for (const raw of entries) {
            const href = cacheableUrl(raw)
            if (!href || known.has(href)) continue
            known.add(href)
            fresh.push(href)
          }
          return fresh
        }
        const resourceUrls = () =>
          performance.getEntriesByType('resource').map((entry) => entry.name)

        send(collect([window.location.href, ...resourceUrls()]))
        if ('PerformanceObserver' in window) {
          try {
            const observer = new PerformanceObserver((list) => {
              send(collect(list.getEntries().map((entry) => entry.name)))
            })
            observer.observe({ type: 'resource' })
          } catch {
            // Older browsers cache resources on their next controlled load instead.
          }
        }
        // A new deploy replaces the worker and starts a fresh cache. Replay the
        // loaded asset list to the new controller so offline chunks carry over.
        let resendTimer = null
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (resendTimer) clearTimeout(resendTimer)
          resendTimer = setTimeout(() => {
            resendTimer = null
            collect(resourceUrls())
            send([...known])
          }, 200)
        })
      })
      .catch((err) => {
        console.warn('[offline] Service worker registration failed', err)
      })
  })
}

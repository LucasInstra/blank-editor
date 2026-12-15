import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Offline support: the production build registers a service worker that caches
// the app shell and loaded assets, so Padly opens and saves without a network.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then(() => navigator.serviceWorker.ready)
      .then((registration) => {
        const reportLoadedAssets = () => {
          const urls = new Set([window.location.pathname])
          for (const entry of performance.getEntriesByType('resource')) {
            try {
              const url = new URL(entry.name)
              if (url.origin === window.location.origin) urls.add(url.pathname + url.search)
            } catch {
              // Ignore malformed resource entries.
            }
          }
          const target = navigator.serviceWorker.controller || registration.active
          target?.postMessage({ type: 'CACHE_URLS', urls: [...urls] })
        }
        // Wait for the lazy editor chunk to finish loading before reporting URLs.
        setTimeout(reportLoadedAssets, 800)
      })
      .catch((err) => {
        console.warn('[offline] Service worker registration failed', err)
      })
  })
}

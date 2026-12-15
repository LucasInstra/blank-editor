/* Padly service worker: keeps the app shell and loaded assets available offline. */
const CACHE_NAME = 'padly-v1'
const SHELL_URLS = [
  '/',
  '/site.webmanifest',
  '/favicon.svg',
  '/favicon-filled.svg',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
]
const FONT_HOSTS = new Set(['fonts.googleapis.com', 'fonts.gstatic.com'])

function isCacheable(response) {
  return Boolean(response && (response.ok || response.type === 'opaque'))
}

async function cacheShellAssets(cache) {
  const response = await fetch('/', { cache: 'reload' })
  if (!response.ok) return
  const html = await response.clone().text()
  await cache.put('/', response)
  const assets = new Set()
  for (const match of html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)) {
    assets.add(match[1])
  }
  await Promise.all(
    [...assets].map(async (asset) => {
      try {
        const res = await fetch(asset, { cache: 'reload' })
        if (res.ok) await cache.put(asset, res)
      } catch {
        // A missing optional asset should not block the rest of the install.
      }
    })
  )
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME)
      await Promise.all(
        SHELL_URLS.filter((url) => url !== '/').map(async (url) => {
          try {
            const res = await fetch(url, { cache: 'reload' })
            if (res.ok) await cache.put(url, res)
          } catch {
            // Ignore individual shell failures and continue.
          }
        })
      )
      try {
        await cacheShellAssets(cache)
      } catch {
        // If the page cannot be fetched now, navigation caching will fill it in.
      }
      await self.skipWaiting()
    })()
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      await self.clients.claim()
    })()
  )
})

// The page reports which same-origin assets it actually loaded (the lazy editor
// chunk, for example) so the first offline session has the full app.
self.addEventListener('message', (event) => {
  const data = event.data
  if (!data || data.type !== 'CACHE_URLS' || !Array.isArray(data.urls)) return
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME)
      await Promise.all(
        data.urls.map(async (raw) => {
          try {
            const url = new URL(raw, self.location.origin)
            if (url.origin !== self.location.origin) return
            if (url.pathname.startsWith('/api/')) return
            if (await cache.match(url.href)) return
            const res = await fetch(url.href)
            if (isCacheable(res)) await cache.put(url.href, res)
          } catch {
            // Missing one resource must not abort the rest.
          }
        })
      )
    })()
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)

  if (url.origin === self.location.origin && url.pathname.startsWith('/api/')) return

  // App navigations: prefer the network so deploys are picked up immediately,
  // fall back to the cached shell when offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME)
        try {
          const fresh = await fetch(request)
          if (fresh.ok) {
            await cache.put('/', fresh.clone())
          }
          return fresh
        } catch {
          const cached =
            (await cache.match(request, { ignoreSearch: true })) || (await cache.match('/'))
          return cached || Response.error()
        }
      })()
    )
    return
  }

  if (url.origin === self.location.origin) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME)
        const cached = await cache.match(request)
        if (cached) return cached
        try {
          const fresh = await fetch(request)
          if (isCacheable(fresh)) await cache.put(request, fresh.clone())
          return fresh
        } catch {
          return cached || Response.error()
        }
      })()
    )
    return
  }

  if (FONT_HOSTS.has(url.hostname)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME)
        const cached = await cache.match(request)
        const network = fetch(request)
          .then(async (fresh) => {
            if (isCacheable(fresh)) await cache.put(request, fresh.clone())
            return fresh
          })
          .catch(() => cached || Response.error())
        return cached || network
      })()
    )
  }
})

/* Padly service worker: keeps the app shell and loaded assets available offline. */
// The build replaces this placeholder with a fresh id on every deploy, so a new
// release installs a clean cache and removes the previous release's assets.
const CACHE_NAME = 'padly-__PADLY_BUILD_ID__'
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

async function safePut(cache, key, response) {
  try {
    await cache.put(key, response)
  } catch {
    // Quota or storage failures must never hide a successful network response.
  }
}

async function cacheShellAssets(cache) {
  const response = await fetch('/', { cache: 'reload' })
  if (!response.ok) return
  const html = await response.clone().text()
  await safePut(cache, '/', response)
  const assets = new Set()
  for (const match of html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)) {
    assets.add(match[1])
  }
  await Promise.all(
    [...assets].map(async (asset) => {
      try {
        const res = await fetch(asset, { cache: 'reload' })
        if (res.ok) await safePut(cache, asset, res)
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
            if (res.ok) await safePut(cache, url, res)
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
      await Promise.all(
        keys.filter((key) => key !== CACHE_NAME && key.startsWith('padly-')).map((key) =>
          caches.delete(key)
        )
      )
      await self.clients.claim()
    })()
  )
})

// The page reports which assets it actually loaded (lazy editor chunks, fonts)
// as each one finishes, so the first offline session has the full app.
self.addEventListener('message', (event) => {
  const data = event.data
  if (!data || data.type !== 'CACHE_URLS' || !Array.isArray(data.urls)) return
  event.waitUntil(
    (async () => {
      let cache
      try {
        cache = await caches.open(CACHE_NAME)
      } catch {
        return
      }
      await Promise.all(
        data.urls.map(async (raw) => {
          try {
            const url = new URL(raw, self.location.origin)
            const sameOrigin = url.origin === self.location.origin
            if (!sameOrigin && !FONT_HOSTS.has(url.hostname)) return
            if (sameOrigin && (url.pathname.startsWith('/api/') || url.pathname === '/sw.js')) {
              return
            }
            if (await cache.match(url.href, { ignoreVary: true })) return
            const res = await fetch(url.href)
            if (isCacheable(res)) await safePut(cache, url.href, res)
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
        try {
          const fresh = await fetch(request)
          if (fresh.ok) {
            try {
              const cache = await caches.open(CACHE_NAME)
              await safePut(cache, '/', fresh.clone())
            } catch {
              // Cache failures must not hide the fresh page.
            }
          }
          return fresh
        } catch {
          try {
            const cache = await caches.open(CACHE_NAME)
            const cached =
              (await cache.match(request, { ignoreSearch: true })) || (await cache.match('/'))
            if (cached) return cached
          } catch {
            // Fall through to a network error response.
          }
          return Response.error()
        }
      })()
    )
    return
  }

  if (url.origin === self.location.origin) {
    event.respondWith(
      (async () => {
        let cache = null
        try {
          cache = await caches.open(CACHE_NAME)
          const cached = await cache.match(request)
          if (cached) return cached
        } catch {
          cache = null
        }
        try {
          const fresh = await fetch(request)
          if (cache && isCacheable(fresh)) await safePut(cache, request, fresh.clone())
          return fresh
        } catch {
          const cached = cache ? await cache.match(request).catch(() => null) : null
          return cached || Response.error()
        }
      })()
    )
    return
  }

  if (FONT_HOSTS.has(url.hostname)) {
    event.respondWith(
      (async () => {
        let cache = null
        let cached = null
        try {
          cache = await caches.open(CACHE_NAME)
          cached = await cache.match(request, { ignoreVary: true })
        } catch {
          cache = null
        }
        const network = fetch(request)
          .then(async (fresh) => {
            if (cache && isCacheable(fresh)) await safePut(cache, request, fresh.clone())
            return fresh
          })
          .catch(() => cached || Response.error())
        return cached || network
      })()
    )
  }
})

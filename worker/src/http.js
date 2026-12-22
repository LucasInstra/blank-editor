export class HttpError extends Error {
  constructor(status, message, code = 'error') {
    super(message)
    this.name = 'HttpError'
    this.status = status
    this.code = code
  }
}

export function applySecurityHeaders(headers) {
  if (!headers.has('x-content-type-options')) headers.set('x-content-type-options', 'nosniff')
  if (!headers.has('x-frame-options')) headers.set('x-frame-options', 'DENY')
  if (!headers.has('referrer-policy')) headers.set('referrer-policy', 'no-referrer')
  return headers
}

export function json(data, init = {}) {
  const headers = new Headers(init.headers || {})
  if (!headers.has('content-type')) headers.set('content-type', 'application/json; charset=utf-8')
  if (!headers.has('cache-control')) headers.set('cache-control', 'no-store')
  applySecurityHeaders(headers)
  return new Response(JSON.stringify(data), {
    ...init,
    status: init.status ?? 200,
    headers,
  })
}

export function redirect(location, headers = new Headers()) {
  const next = headers instanceof Headers ? headers : new Headers(headers)
  next.set('location', location)
  next.set('cache-control', 'no-store')
  applySecurityHeaders(next)
  return new Response(null, { status: 302, headers: next })
}

export function parseCookies(request) {
  const header = request.headers.get('cookie')
  const cookies = Object.create(null)
  if (!header) return cookies
  for (const part of header.split(';')) {
    const index = part.indexOf('=')
    if (index < 0) continue
    const name = part.slice(0, index).trim()
    if (!name || name in cookies) continue
    const raw = part.slice(index + 1).trim()
    try {
      cookies[name] = decodeURIComponent(raw)
    } catch {
      cookies[name] = raw
    }
  }
  return cookies
}

export function serializeCookie(
  name,
  value,
  { maxAge, path = '/', httpOnly = true, sameSite = 'Lax', secure = false } = {}
) {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${path}`, `SameSite=${sameSite}`]
  if (httpOnly) parts.push('HttpOnly')
  if (secure) parts.push('Secure')
  if (maxAge != null) parts.push(`Max-Age=${Math.max(0, Math.floor(maxAge))}`)
  return parts.join('; ')
}

export function getAppOrigin(request, env) {
  const configured = typeof env.APP_URL === 'string' ? env.APP_URL.trim().replace(/\/+$/, '') : ''
  return configured || new URL(request.url).origin
}

export function getAllowedOrigins(request, env) {
  const allowed = new Set([getAppOrigin(request, env), new URL(request.url).origin])
  for (const item of String(env.ALLOWED_ORIGINS || '').split(',')) {
    const trimmed = item.trim().replace(/\/+$/, '')
    if (trimmed) allowed.add(trimmed)
  }
  return allowed
}

export function applyCorsHeaders(request, env, response) {
  const origin = request.headers.get('origin')
  if (!origin) return response
  const requestOrigin = new URL(request.url).origin
  if (origin === requestOrigin) return response
  if (!getAllowedOrigins(request, env).has(origin)) return response
  const headers = new Headers(response.headers)
  headers.set('access-control-allow-origin', origin)
  headers.set('access-control-allow-credentials', 'true')
  const existingVary = headers.get('vary')
  if (!existingVary) {
    headers.set('vary', 'Origin')
  } else if (!existingVary.toLowerCase().includes('origin')) {
    headers.set('vary', `${existingVary}, Origin`)
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}

export function handleCorsPreflight(request, env) {
  const origin = request.headers.get('origin')
  if (!origin || !getAllowedOrigins(request, env).has(origin)) {
    throw new HttpError(403, 'Forbidden origin', 'forbidden_origin')
  }
  const headers = applySecurityHeaders(new Headers())
  headers.set('access-control-allow-origin', origin)
  headers.set('access-control-allow-credentials', 'true')
  headers.set('access-control-allow-methods', 'GET, POST, DELETE, OPTIONS')
  headers.set('access-control-allow-headers', 'Content-Type')
  headers.set('access-control-max-age', '600')
  headers.set('vary', 'Origin')
  return new Response(null, { status: 204, headers })
}

export function isSecureRequest(request, env) {
  if (env.COOKIE_SECURE === 'true') return true
  if (env.COOKIE_SECURE === 'false') return false
  if (new URL(request.url).protocol === 'https:') return true
  return typeof env.APP_URL === 'string' && env.APP_URL.trim().startsWith('https://')
}

export function assertSameOrigin(request, env) {
  const secFetchSite = request.headers.get('sec-fetch-site')
  if (secFetchSite && secFetchSite.toLowerCase() === 'cross-site') {
    throw new HttpError(403, 'Forbidden origin', 'forbidden_origin')
  }
  const allowed = getAllowedOrigins(request, env)
  const origin = request.headers.get('origin')
  if (origin) {
    if (!allowed.has(origin)) throw new HttpError(403, 'Forbidden origin', 'forbidden_origin')
    return
  }
  const referer = request.headers.get('referer')
  if (referer) {
    let refOrigin = ''
    try {
      refOrigin = new URL(referer).origin
    } catch {
      throw new HttpError(403, 'Forbidden origin', 'forbidden_origin')
    }
    if (!allowed.has(refOrigin)) throw new HttpError(403, 'Forbidden origin', 'forbidden_origin')
  }
}

export async function readJson(request, maxBytes) {
  const contentType = request.headers.get('content-type')
  if (contentType && !contentType.toLowerCase().split(';')[0].trim().endsWith('/json')) {
    throw new HttpError(415, 'Expected application/json content type', 'unsupported_media_type')
  }

  const contentLength = Number(request.headers.get('content-length'))
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new HttpError(413, 'Payload too large', 'payload_too_large')
  }

  let text = ''
  if (request.body && typeof request.body.getReader === 'function') {
    const reader = request.body.getReader()
    const decoder = new TextDecoder()
    let totalBytes = 0
    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        totalBytes += value.byteLength
        if (totalBytes > maxBytes) {
          await reader.cancel().catch(() => {})
          throw new HttpError(413, 'Payload too large', 'payload_too_large')
        }
        text += decoder.decode(value, { stream: true })
      }
      text += decoder.decode()
    } finally {
      reader.releaseLock()
    }
  } else {
    text = await request.text()
    if (new TextEncoder().encode(text).byteLength > maxBytes) {
      throw new HttpError(413, 'Payload too large', 'payload_too_large')
    }
  }

  if (!text.trim()) throw new HttpError(400, 'Expected a JSON body', 'bad_request')
  try {
    const data = JSON.parse(text)
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('not an object')
    }
    return data
  } catch {
    throw new HttpError(400, 'Invalid JSON body', 'bad_request')
  }
}

export function randomHex(bytes = 32) {
  const buffer = new Uint8Array(bytes)
  crypto.getRandomValues(buffer)
  let out = ''
  for (const byte of buffer) out += byte.toString(16).padStart(2, '0')
  return out
}

export async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  let out = ''
  for (const byte of new Uint8Array(digest)) out += byte.toString(16).padStart(2, '0')
  return out
}

export async function pkceChallenge(verifier) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  const bytes = new Uint8Array(digest)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false
  const enc = new TextEncoder()
  const bufA = enc.encode(a)
  const bufB = enc.encode(b)
  if (bufA.byteLength !== bufB.byteLength) return false
  if (typeof crypto.subtle?.timingSafeEqual === 'function') {
    return crypto.subtle.timingSafeEqual(bufA, bufB)
  }
  let diff = 0
  for (let i = 0; i < bufA.byteLength; i += 1) diff |= bufA[i] ^ bufB[i]
  return diff === 0
}

export function fetchWithTimeout(url, init = {}, timeoutMs = 10_000) {
  const signal =
    typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
      ? AbortSignal.timeout(timeoutMs)
      : undefined
  return fetch(url, signal ? { ...init, signal } : init)
}

export function getClientIp(request) {
  const cf = request.headers.get('cf-connecting-ip')
  if (cf) return cf.trim()
  const xff = request.headers.get('x-forwarded-for')
  if (xff) return xff.split(',')[0].trim()
  return 'unknown'
}

export async function getCurrentUser(request, env) {
  const token = parseCookies(request).be_session
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null
  const tokenHash = await sha256Hex(token)
  const row = await env.DB.prepare(
    `SELECT u.id AS id, u.login AS login, u.name AS name, u.avatar_url AS avatar_url,
            u.email AS email
       FROM sessions s
       JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > ?`
  )
    .bind(tokenHash, Date.now())
    .first()
  if (!row) return null
  return {
    id: String(row.id),
    login: row.login || '',
    name: row.name || '',
    avatarUrl: row.avatar_url || '',
    ...(row.email ? { email: row.email } : {}),
  }
}

export async function requireUser(request, env) {
  const user = await getCurrentUser(request, env)
  if (!user) throw new HttpError(401, 'Sign in required', 'unauthenticated')
  return user
}

export class HttpError extends Error {
  constructor(status, message, code = 'error') {
    super(message)
    this.name = 'HttpError'
    this.status = status
    this.code = code
  }
}

export function json(data, init = {}) {
  const headers = new Headers(init.headers || {})
  if (!headers.has('content-type')) headers.set('content-type', 'application/json; charset=utf-8')
  if (!headers.has('cache-control')) headers.set('cache-control', 'no-store')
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
  return new Response(null, { status: 302, headers: next })
}

export function parseCookies(request) {
  const header = request.headers.get('cookie')
  const cookies = {}
  if (!header) return cookies
  for (const part of header.split(';')) {
    const index = part.indexOf('=')
    if (index < 0) continue
    const name = part.slice(0, index).trim()
    if (!name) continue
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

export function isSecureRequest(request, env) {
  if (env.COOKIE_SECURE === 'true') return true
  if (env.COOKIE_SECURE === 'false') return false
  if (new URL(request.url).protocol === 'https:') return true
  return typeof env.APP_URL === 'string' && env.APP_URL.trim().startsWith('https://')
}

export function assertSameOrigin(request, env) {
  const origin = request.headers.get('origin')
  if (!origin) return
  const allowed = new Set([getAppOrigin(request, env), new URL(request.url).origin])
  for (const item of String(env.ALLOWED_ORIGINS || '').split(',')) {
    const trimmed = item.trim().replace(/\/+$/, '')
    if (trimmed) allowed.add(trimmed)
  }
  if (!allowed.has(origin)) throw new HttpError(403, 'Forbidden origin', 'forbidden_origin')
}

export async function readJson(request, maxBytes) {
  const text = await request.text()
  if (text.length > maxBytes) throw new HttpError(413, 'Payload too large', 'payload_too_large')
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

import {
  applySecurityHeaders,
  getAppOrigin,
  isSecureRequest,
  randomHex,
  serializeCookie,
  sha256Hex,
} from './http.js'

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000
export const SESSION_COOKIE = 'be_session'
const MAX_RETURN_TO_LENGTH = 250

export function safeReturnTo(raw) {
  if (typeof raw !== 'string') return '/'
  const value = raw.trim()
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return '/'
  if (value === '/api' || value.startsWith('/api/')) return '/'
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i)
    if (code < 0x20 || code === 0x7f) return '/'
  }
  return value.slice(0, MAX_RETURN_TO_LENGTH)
}

export function normalizeEmail(raw) {
  if (typeof raw !== 'string') return ''
  const email = raw.trim().toLowerCase()
  if (!email || email.length > 254) return ''
  for (let i = 0; i < email.length; i += 1) {
    const code = email.charCodeAt(i)
    if (code <= 0x20 || code === 0x7f) return ''
  }
  if (/[,;<>'"\\]/.test(email)) return ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return ''
  return email
}

export function authMethods(env) {
  return {
    github: Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET),
    google: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
    email: Boolean(env.EMAIL_FROM && (env.RESEND_API_KEY || env.BREVO_API_KEY)),
  }
}

export function makeOAuthCookie(request, env, name, state, returnTo, verifier = '') {
  const payload = verifier ? `${state}.${verifier}.${returnTo}` : `${state}.${returnTo}`
  return serializeCookie(name, payload, {
    maxAge: 600,
    path: '/api/auth',
    secure: isSecureRequest(request, env),
  })
}

export function parseOAuthCookie(stored) {
  if (typeof stored !== 'string' || !stored) return null
  const firstDot = stored.indexOf('.')
  if (firstDot < 1) return null
  const state = stored.slice(0, firstDot)
  const rest = stored.slice(firstDot + 1)
  const secondDot = rest.indexOf('.')
  if (secondDot > 0 && /^[a-f0-9]{48,128}$/.test(rest.slice(0, secondDot))) {
    const verifier = rest.slice(0, secondDot)
    const rawReturn = rest.slice(secondDot + 1)
    let returnTo = '/'
    try {
      returnTo = safeReturnTo(rawReturn.includes('%') ? decodeURIComponent(rawReturn) : rawReturn)
    } catch {
      returnTo = '/'
    }
    return { state, verifier, returnTo }
  }
  let returnTo = '/'
  try {
    returnTo = safeReturnTo(rest.includes('%') ? decodeURIComponent(rest) : rest)
  } catch {
    returnTo = '/'
  }
  return { state, verifier: '', returnTo }
}

export function clearOAuthCookie(request, env, name) {
  return serializeCookie(name, '', {
    maxAge: 0,
    path: '/api/auth',
    secure: isSecureRequest(request, env),
  })
}

export function sessionCookie(request, env, token) {
  return serializeCookie(SESSION_COOKIE, token, {
    maxAge: SESSION_TTL_MS / 1000,
    path: '/',
    secure: isSecureRequest(request, env),
  })
}

export function clearSessionCookie(request, env) {
  return serializeCookie(SESSION_COOKIE, '', {
    maxAge: 0,
    path: '/',
    secure: isSecureRequest(request, env),
  })
}

export async function issueSession(env, request, userId) {
  const token = randomHex(32)
  const tokenHash = await sha256Hex(token)
  const now = Date.now()
  const expiresAt = now + SESSION_TTL_MS
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now),
    env.DB.prepare(
      'INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)'
    ).bind(tokenHash, userId, expiresAt, now),
  ])
  return sessionCookie(request, env, token)
}

export function redirectAfterSignIn(request, env, returnTo, extraCookies = []) {
  const headers = new Headers()
  for (const cookie of extraCookies) headers.append('Set-Cookie', cookie)
  const appOrigin = getAppOrigin(request, env)
  const target = new URL(safeReturnTo(returnTo), appOrigin)
  if (target.origin !== appOrigin) {
    target.href = `${appOrigin}/`
  }
  target.searchParams.set('signed_in', '1')
  headers.set('location', target.toString())
  headers.set('cache-control', 'no-store')
  applySecurityHeaders(headers)
  return new Response(null, { status: 302, headers })
}

export function oauthFailureRedirect(request, env, code, cookieName) {
  const headers = new Headers()
  if (cookieName) headers.append('Set-Cookie', clearOAuthCookie(request, env, cookieName))
  headers.set(
    'location',
    `${getAppOrigin(request, env)}/?auth_error=${encodeURIComponent(code)}`
  )
  headers.set('cache-control', 'no-store')
  applySecurityHeaders(headers)
  return new Response(null, { status: 302, headers })
}

/**
 * Resolve an authenticated identity to one Padly user. Identities with the
 * same verified e-mail share a user id so GitHub, Google and e-mail sign-in
 * keep using the same synced library.
 */
export async function findOrCreateUser(
  env,
  { provider, providerId, email = '', login = '', name = '', avatarUrl = '' }
) {
  const normalizedEmail = email ? normalizeEmail(email) : ''
  const providerKey = String(provider)
  const accountId = String(providerId)
  const now = Date.now()

  const identity = await env.DB.prepare(
    'SELECT user_id FROM auth_identities WHERE provider = ? AND provider_id = ?'
  )
    .bind(providerKey, accountId)
    .first()
  let userId = identity?.user_id || null

  // Preserve pre-migration GitHub accounts whose users.id is the numeric GitHub
  // id before falling back to email-based linking.
  if (!userId && providerKey === 'github') {
    const legacyGithubUser = await env.DB.prepare('SELECT id FROM users WHERE id = ? LIMIT 1')
      .bind(accountId)
      .first()
    if (legacyGithubUser) userId = legacyGithubUser.id
  }

  if (!userId && normalizedEmail) {
    const byEmail = await env.DB.prepare(
      'SELECT id FROM users WHERE lower(email) = ? LIMIT 1'
    )
      .bind(normalizedEmail)
      .first()
    if (byEmail) {
      userId = byEmail.id
    } else {
      const byIdentity = await env.DB.prepare(
        'SELECT user_id FROM auth_identities WHERE lower(email) = ? LIMIT 1'
      )
        .bind(normalizedEmail)
        .first()
      if (byIdentity) userId = byIdentity.user_id
    }
  }

  if (!userId) {
    userId = providerKey === 'github' ? accountId : `${providerKey}_${randomHex(10)}`
  }

  const existing = await env.DB.prepare(
    'SELECT id, login, name, avatar_url, email FROM users WHERE id = ?'
  )
    .bind(userId)
    .first()

  if (!existing) {
    const nextLogin = login || normalizedEmail || accountId
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO users (id, login, name, avatar_url, email, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           login = CASE WHEN users.login = '' THEN excluded.login ELSE users.login END,
           name = CASE WHEN users.name = '' THEN excluded.name ELSE users.name END,
           avatar_url = CASE WHEN users.avatar_url = '' THEN excluded.avatar_url ELSE users.avatar_url END,
           email = COALESCE(users.email, excluded.email),
           updated_at = excluded.updated_at`
      ).bind(userId, nextLogin, name || '', avatarUrl || '', normalizedEmail || null, now, now),
      env.DB.prepare(
        `INSERT INTO auth_identities (provider, provider_id, user_id, email, created_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(provider, provider_id) DO UPDATE SET
           email = excluded.email,
           user_id = excluded.user_id`
      ).bind(providerKey, accountId, userId, normalizedEmail || null, now),
    ])
  } else {
    const keepProviderProfile = providerKey === 'github'
    const nextLogin = keepProviderProfile
      ? login || existing.login
      : existing.login || login || normalizedEmail || accountId
    const nextName = keepProviderProfile
      ? name || existing.name || ''
      : existing.name || name || ''
    const nextAvatar = keepProviderProfile
      ? avatarUrl || existing.avatar_url || ''
      : existing.avatar_url || avatarUrl || ''
    const nextEmail = normalizedEmail || existing.email || null
    await env.DB.batch([
      env.DB.prepare(
        `UPDATE users
            SET login = ?, name = ?, avatar_url = ?, email = ?, updated_at = ?
          WHERE id = ?`
      ).bind(nextLogin, nextName, nextAvatar, nextEmail, now, userId),
      env.DB.prepare(
        `INSERT INTO auth_identities (provider, provider_id, user_id, email, created_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(provider, provider_id) DO UPDATE SET
           email = excluded.email,
           user_id = excluded.user_id`
      ).bind(providerKey, accountId, userId, normalizedEmail || null, now),
    ])
  }

  const user = await env.DB.prepare(
    'SELECT id, login, name, avatar_url, email FROM users WHERE id = ?'
  )
    .bind(userId)
    .first()
  return {
    id: String(user.id),
    login: user.login || '',
    name: user.name || '',
    avatarUrl: user.avatar_url || '',
    ...(user.email ? { email: user.email } : {}),
  }
}

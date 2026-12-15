import {
  HttpError,
  getAppOrigin,
  isSecureRequest,
  json,
  parseCookies,
  randomHex,
  redirect,
  serializeCookie,
  sha256Hex,
} from './http.js'

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000
const OAUTH_COOKIE = 'be_oauth'
const SESSION_COOKIE = 'be_session'

export function safeReturnTo(raw) {
  if (typeof raw !== 'string') return '/'
  const value = raw.trim()
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return '/'
  for (let i = 0; i < value.length; i += 1) {
    if (value.charCodeAt(i) < 0x20) return '/'
  }
  return value.slice(0, 500)
}

function oauthRedirectUri(request, env) {
  return (
    env.OAUTH_REDIRECT_URI || `${getAppOrigin(request, env)}/api/auth/github/callback`
  )
}

export function handleGithubStart(request, env) {
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) {
    throw new HttpError(503, 'GitHub sign-in is not configured', 'auth_not_configured')
  }
  const url = new URL(request.url)
  const returnTo = safeReturnTo(url.searchParams.get('returnTo'))
  const state = randomHex(24)
  const secure = isSecureRequest(request, env)
  const headers = new Headers()
  headers.append(
    'Set-Cookie',
    serializeCookie(OAUTH_COOKIE, `${state}.${encodeURIComponent(returnTo)}`, {
      maxAge: 600,
      path: '/api/auth',
      secure,
    })
  )
  const params = new URLSearchParams({
    client_id: env.GITHUB_CLIENT_ID,
    redirect_uri: oauthRedirectUri(request, env),
    scope: 'read:user',
    state,
    allow_signup: 'true',
  })
  return redirect(`https://github.com/login/oauth/authorize?${params.toString()}`, headers)
}

export async function handleGithubCallback(request, env) {
  const appOrigin = getAppOrigin(request, env)
  const secure = isSecureRequest(request, env)
  const clearOauth = () =>
    serializeCookie(OAUTH_COOKIE, '', { maxAge: 0, path: '/api/auth', secure })
  const fail = (code) => {
    const headers = new Headers()
    headers.append('Set-Cookie', clearOauth())
    return redirect(`${appOrigin}/?auth_error=${encodeURIComponent(code)}`, headers)
  }

  try {
    if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) return fail('not_configured')
    const url = new URL(request.url)
    const code = url.searchParams.get('code')
    const state = url.searchParams.get('state')
    const stored = parseCookies(request)[OAUTH_COOKIE]
    if (!code || !state || !stored) return fail('state')

    const separator = stored.indexOf('.')
    if (separator < 0) return fail('state')
    const savedState = stored.slice(0, separator)
    if (savedState !== state) return fail('state')

    let returnTo = '/'
    try {
      returnTo = safeReturnTo(decodeURIComponent(stored.slice(separator + 1)))
    } catch {
      returnTo = '/'
    }

    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'User-Agent': 'blank-editor',
      },
      body: JSON.stringify({
        client_id: env.GITHUB_CLIENT_ID,
        client_secret: env.GITHUB_CLIENT_SECRET,
        code,
        redirect_uri: oauthRedirectUri(request, env),
      }),
    })
    if (!tokenRes.ok) return fail('token')
    const tokenData = await tokenRes.json()
    if (!tokenData || typeof tokenData.access_token !== 'string') return fail('token')

    const userRes = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'blank-editor',
      },
    })
    if (!userRes.ok) return fail('github')
    const profile = await userRes.json()
    if (!profile || profile.id == null || !profile.login) return fail('github')

    const user = {
      id: String(profile.id),
      login: String(profile.login),
      name: typeof profile.name === 'string' ? profile.name : '',
      avatarUrl: typeof profile.avatar_url === 'string' ? profile.avatar_url : '',
    }
    const now = Date.now()
    const token = randomHex(32)
    const tokenHash = await sha256Hex(token)
    const expiresAt = now + SESSION_TTL_MS

    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO users (id, login, name, avatar_url, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           login = excluded.login,
           name = excluded.name,
           avatar_url = excluded.avatar_url,
           updated_at = excluded.updated_at`
      ).bind(user.id, user.login, user.name, user.avatarUrl, now, now),
      env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now),
      env.DB.prepare(
        'INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)'
      ).bind(tokenHash, user.id, expiresAt, now),
    ])

    const headers = new Headers()
    headers.append('Set-Cookie', clearOauth())
    headers.append(
      'Set-Cookie',
      serializeCookie(SESSION_COOKIE, token, {
        maxAge: SESSION_TTL_MS / 1000,
        path: '/',
        secure,
      })
    )
    const joiner = returnTo.includes('?') ? '&' : '?'
    return redirect(`${appOrigin}${returnTo}${joiner}signed_in=1`, headers)
  } catch (err) {
    console.error('[auth] GitHub callback failed', err)
    return fail('server')
  }
}

export async function handleLogout(request, env) {
  const token = parseCookies(request)[SESSION_COOKIE]
  if (token && /^[a-f0-9]{64}$/.test(token)) {
    const tokenHash = await sha256Hex(token)
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run()
  }
  const headers = new Headers()
  headers.append(
    'Set-Cookie',
    serializeCookie(SESSION_COOKIE, '', {
      maxAge: 0,
      path: '/',
      secure: isSecureRequest(request, env),
    })
  )
  return json({ ok: true }, { headers })
}

import {
  HttpError,
  getAppOrigin,
  json,
  parseCookies,
  randomHex,
  redirect,
  sha256Hex,
} from './http.js'
import {
  clearOAuthCookie,
  clearSessionCookie,
  findOrCreateUser,
  issueSession,
  makeOAuthCookie,
  oauthFailureRedirect,
  redirectAfterSignIn,
  safeReturnTo,
  SESSION_COOKIE,
  normalizeEmail,
} from './accounts.js'

const OAUTH_COOKIE = 'be_oauth'

export { safeReturnTo }

function oauthRedirectUri(request, env) {
  return env.OAUTH_REDIRECT_URI || `${getAppOrigin(request, env)}/api/auth/github/callback`
}

export function handleGithubStart(request, env) {
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) {
    throw new HttpError(503, 'GitHub sign-in is not configured', 'auth_not_configured')
  }
  const url = new URL(request.url)
  const returnTo = safeReturnTo(url.searchParams.get('returnTo'))
  const state = randomHex(24)
  const headers = new Headers()
  headers.append(
    'Set-Cookie',
    makeOAuthCookie(request, env, OAUTH_COOKIE, state, returnTo)
  )
  const params = new URLSearchParams({
    client_id: env.GITHUB_CLIENT_ID,
    redirect_uri: oauthRedirectUri(request, env),
    scope: 'read:user user:email',
    state,
    allow_signup: 'true',
  })
  return redirect(`https://github.com/login/oauth/authorize?${params.toString()}`, headers)
}

async function fetchVerifiedGithubEmail(token) {
  try {
    const response = await fetch('https://api.github.com/user/emails', {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'blank-editor',
      },
    })
    if (!response.ok) return ''
    const emails = await response.json()
    if (!Array.isArray(emails)) return ''
    const primary = emails.find((item) => item?.primary && item?.verified)
    const verified = primary || emails.find((item) => item?.verified)
    return normalizeEmail(verified?.email || '')
  } catch {
    return ''
  }
}

export async function handleGithubCallback(request, env) {
  const fail = (code) => oauthFailureRedirect(request, env, code, OAUTH_COOKIE)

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

    const profileEmail = normalizeEmail(profile.email || '')
    const email = profileEmail || (await fetchVerifiedGithubEmail(tokenData.access_token))

    const user = await findOrCreateUser(env, {
      provider: 'github',
      providerId: String(profile.id),
      email,
      login: String(profile.login),
      name: typeof profile.name === 'string' ? profile.name : '',
      avatarUrl: typeof profile.avatar_url === 'string' ? profile.avatar_url : '',
    })
    const cookie = await issueSession(env, request, user.id)
    return redirectAfterSignIn(request, env, returnTo, [
      clearOAuthCookie(request, env, OAUTH_COOKIE),
      cookie,
    ])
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
  headers.append('Set-Cookie', clearSessionCookie(request, env))
  return json({ ok: true }, { headers })
}

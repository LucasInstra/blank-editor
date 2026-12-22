import {
  HttpError,
  fetchWithTimeout,
  getAppOrigin,
  json,
  parseCookies,
  pkceChallenge,
  randomHex,
  redirect,
  sha256Hex,
  timingSafeEqualStr,
} from './http.js'
import {
  clearOAuthCookie,
  clearSessionCookie,
  findOrCreateUser,
  issueSession,
  makeOAuthCookie,
  normalizeEmail,
  oauthFailureRedirect,
  parseOAuthCookie,
  redirectAfterSignIn,
  safeReturnTo,
  SESSION_COOKIE,
} from './accounts.js'

const OAUTH_COOKIE = 'be_oauth'

export { safeReturnTo }

function oauthRedirectUri(request, env) {
  return (
    env.GITHUB_REDIRECT_URI ||
    env.OAUTH_REDIRECT_URI ||
    `${getAppOrigin(request, env)}/api/auth/github/callback`
  )
}

export async function handleGithubStart(request, env) {
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) {
    throw new HttpError(503, 'GitHub sign-in is not configured', 'auth_not_configured')
  }
  const url = new URL(request.url)
  const returnTo = safeReturnTo(url.searchParams.get('returnTo'))
  const state = randomHex(24)
  const verifier = randomHex(32)
  const challenge = await pkceChallenge(verifier)
  const headers = new Headers()
  headers.append(
    'Set-Cookie',
    makeOAuthCookie(request, env, OAUTH_COOKIE, state, returnTo, verifier)
  )
  const params = new URLSearchParams({
    client_id: env.GITHUB_CLIENT_ID,
    redirect_uri: oauthRedirectUri(request, env),
    scope: 'read:user user:email',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    allow_signup: 'true',
  })
  return redirect(`https://github.com/login/oauth/authorize?${params.toString()}`, headers)
}

async function fetchVerifiedGithubEmail(token) {
  try {
    const response = await fetchWithTimeout('https://api.github.com/user/emails', {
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
    const providerError = url.searchParams.get('error')
    if (providerError) {
      return fail(providerError === 'access_denied' ? 'cancelled' : 'github')
    }
    const code = url.searchParams.get('code')
    const state = url.searchParams.get('state')
    const stored = parseCookies(request)[OAUTH_COOKIE]
    if (!code || !state || !stored) return fail('state')

    const parsed = parseOAuthCookie(stored)
    if (!parsed || !timingSafeEqualStr(parsed.state, state)) return fail('state')

    const tokenBody = {
      client_id: env.GITHUB_CLIENT_ID,
      client_secret: env.GITHUB_CLIENT_SECRET,
      code,
      redirect_uri: oauthRedirectUri(request, env),
      ...(parsed.verifier ? { code_verifier: parsed.verifier } : {}),
    }
    const tokenRes = await fetchWithTimeout('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'User-Agent': 'blank-editor',
      },
      body: JSON.stringify(tokenBody),
    })
    if (!tokenRes.ok) return fail('token')
    const tokenData = await tokenRes.json()
    if (!tokenData || typeof tokenData.access_token !== 'string') return fail('token')

    const userRes = await fetchWithTimeout('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'blank-editor',
      },
    })
    if (!userRes.ok) return fail('github')
    const profile = await userRes.json()
    if (!profile || profile.id == null || !profile.login) return fail('github')

    // Never trust unverified profile.email from GET /user for account linking.
    const email = await fetchVerifiedGithubEmail(tokenData.access_token)

    const user = await findOrCreateUser(env, {
      provider: 'github',
      providerId: String(profile.id),
      email,
      login: String(profile.login),
      name: typeof profile.name === 'string' ? profile.name : '',
      avatarUrl: typeof profile.avatar_url === 'string' ? profile.avatar_url : '',
    })
    const cookie = await issueSession(env, request, user.id)
    return redirectAfterSignIn(request, env, parsed.returnTo, [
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

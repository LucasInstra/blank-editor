import {
  HttpError,
  fetchWithTimeout,
  getAppOrigin,
  parseCookies,
  pkceChallenge,
  randomHex,
  redirect,
  timingSafeEqualStr,
} from './http.js'
import {
  clearOAuthCookie,
  findOrCreateUser,
  issueSession,
  makeOAuthCookie,
  normalizeEmail,
  oauthFailureRedirect,
  parseOAuthCookie,
  redirectAfterSignIn,
  safeReturnTo,
} from './accounts.js'

const GOOGLE_OAUTH_COOKIE = 'be_oauth_google'

function redirectUri(request, env) {
  return env.GOOGLE_REDIRECT_URI || `${getAppOrigin(request, env)}/api/auth/google/callback`
}

export async function handleGoogleStart(request, env) {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    throw new HttpError(503, 'Google sign-in is not configured', 'auth_not_configured')
  }
  const url = new URL(request.url)
  const returnTo = safeReturnTo(url.searchParams.get('returnTo'))
  const state = randomHex(24)
  const verifier = randomHex(32)
  const challenge = await pkceChallenge(verifier)
  const headers = new Headers()
  headers.append(
    'Set-Cookie',
    makeOAuthCookie(request, env, GOOGLE_OAUTH_COOKIE, state, returnTo, verifier)
  )
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri(request, env),
    response_type: 'code',
    scope: 'openid email profile',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
  })
  return redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`, headers)
}

export async function handleGoogleCallback(request, env) {
  const fail = (code) => oauthFailureRedirect(request, env, code, GOOGLE_OAUTH_COOKIE)

  try {
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return fail('not_configured')
    const url = new URL(request.url)
    const providerError = url.searchParams.get('error')
    if (providerError) {
      return fail(providerError === 'access_denied' ? 'cancelled' : 'google')
    }
    const code = url.searchParams.get('code')
    const state = url.searchParams.get('state')
    const stored = parseCookies(request)[GOOGLE_OAUTH_COOKIE]
    if (!code || !state || !stored) return fail('state')

    const parsed = parseOAuthCookie(stored)
    if (!parsed || !timingSafeEqualStr(parsed.state, state)) return fail('state')

    const tokenParams = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      code,
      redirect_uri: redirectUri(request, env),
      grant_type: 'authorization_code',
      ...(parsed.verifier ? { code_verifier: parsed.verifier } : {}),
    })
    const tokenRes = await fetchWithTimeout('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: tokenParams.toString(),
    })
    if (!tokenRes.ok) return fail('token')
    const tokenData = await tokenRes.json()
    if (!tokenData || typeof tokenData.access_token !== 'string') return fail('token')

    const profileRes = await fetchWithTimeout('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}`, Accept: 'application/json' },
    })
    if (!profileRes.ok) return fail('google')
    const profile = await profileRes.json()
    const email = normalizeEmail(profile?.email || '')
    if (!profile || profile.sub == null || !email || profile.email_verified !== true) {
      return fail('google')
    }

    const user = await findOrCreateUser(env, {
      provider: 'google',
      providerId: String(profile.sub),
      email,
      login: email.split('@')[0] || email,
      name: typeof profile.name === 'string' ? profile.name : '',
      avatarUrl: typeof profile.picture === 'string' ? profile.picture : '',
    })
    const cookie = await issueSession(env, request, user.id)
    return redirectAfterSignIn(request, env, parsed.returnTo, [
      clearOAuthCookie(request, env, GOOGLE_OAUTH_COOKIE),
      cookie,
    ])
  } catch (err) {
    console.error('[auth] Google callback failed', err)
    return fail('server')
  }
}

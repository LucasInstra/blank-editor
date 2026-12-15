import { HttpError, getAppOrigin, parseCookies, redirect } from './http.js'
import {
  clearOAuthCookie,
  findOrCreateUser,
  issueSession,
  makeOAuthCookie,
  normalizeEmail,
  oauthFailureRedirect,
  redirectAfterSignIn,
  safeReturnTo,
} from './accounts.js'

const GOOGLE_OAUTH_COOKIE = 'be_oauth_google'

function redirectUri(request, env) {
  return env.GOOGLE_REDIRECT_URI || `${getAppOrigin(request, env)}/api/auth/google/callback`
}

export function handleGoogleStart(request, env) {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    throw new HttpError(503, 'Google sign-in is not configured', 'auth_not_configured')
  }
  const url = new URL(request.url)
  const returnTo = safeReturnTo(url.searchParams.get('returnTo'))
  const state = crypto.randomUUID().replace(/-/g, '')
  const headers = new Headers()
  headers.append(
    'Set-Cookie',
    makeOAuthCookie(request, env, GOOGLE_OAUTH_COOKIE, state, returnTo)
  )
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri(request, env),
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  })
  return redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`, headers)
}

export async function handleGoogleCallback(request, env) {
  const fail = (code) => oauthFailureRedirect(request, env, code, GOOGLE_OAUTH_COOKIE)

  try {
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return fail('not_configured')
    const url = new URL(request.url)
    const code = url.searchParams.get('code')
    const state = url.searchParams.get('state')
    const stored = parseCookies(request)[GOOGLE_OAUTH_COOKIE]
    if (!code || !state || !stored) return fail('state')

    const separator = stored.indexOf('.')
    if (separator < 0) return fail('state')
    if (stored.slice(0, separator) !== state) return fail('state')

    let returnTo = '/'
    try {
      returnTo = safeReturnTo(decodeURIComponent(stored.slice(separator + 1)))
    } catch {
      returnTo = '/'
    }

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        code,
        redirect_uri: redirectUri(request, env),
        grant_type: 'authorization_code',
      }).toString(),
    })
    if (!tokenRes.ok) return fail('token')
    const tokenData = await tokenRes.json()
    if (!tokenData || typeof tokenData.access_token !== 'string') return fail('token')

    const profileRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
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
    return redirectAfterSignIn(request, env, returnTo, [
      clearOAuthCookie(request, env, GOOGLE_OAUTH_COOKIE),
      cookie,
    ])
  } catch (err) {
    console.error('[auth] Google callback failed', err)
    return fail('server')
  }
}

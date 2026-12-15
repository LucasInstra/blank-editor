import { HttpError, getAppOrigin, parseCookies, randomHex, redirect } from './http.js'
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

const MICROSOFT_OAUTH_COOKIE = 'be_oauth_microsoft'

function tenantOf(env) {
  const value = String(env.MICROSOFT_TENANT || 'common').trim()
  return encodeURIComponent(value || 'common')
}

function redirectUri(request, env) {
  return (
    env.MICROSOFT_REDIRECT_URI ||
    `${getAppOrigin(request, env)}/api/auth/microsoft/callback`
  )
}

function tokenEndpoint(env) {
  return `https://login.microsoftonline.com/${tenantOf(env)}/oauth2/v2.0/token`
}

export function handleMicrosoftStart(request, env) {
  if (!env.MICROSOFT_CLIENT_ID || !env.MICROSOFT_CLIENT_SECRET) {
    throw new HttpError(503, 'Microsoft sign-in is not configured', 'auth_not_configured')
  }
  const url = new URL(request.url)
  const returnTo = safeReturnTo(url.searchParams.get('returnTo'))
  const state = randomHex(24)
  const headers = new Headers()
  headers.append(
    'Set-Cookie',
    makeOAuthCookie(request, env, MICROSOFT_OAUTH_COOKIE, state, returnTo)
  )
  const params = new URLSearchParams({
    client_id: env.MICROSOFT_CLIENT_ID,
    response_type: 'code',
    response_mode: 'query',
    redirect_uri: redirectUri(request, env),
    scope: 'openid profile email User.Read',
    state,
    prompt: 'select_account',
  })
  return redirect(
    `https://login.microsoftonline.com/${tenantOf(env)}/oauth2/v2.0/authorize?${params.toString()}`,
    headers
  )
}

export async function handleMicrosoftCallback(request, env) {
  const fail = (code) => oauthFailureRedirect(request, env, code, MICROSOFT_OAUTH_COOKIE)

  try {
    if (!env.MICROSOFT_CLIENT_ID || !env.MICROSOFT_CLIENT_SECRET) return fail('not_configured')
    const url = new URL(request.url)
    const code = url.searchParams.get('code')
    const state = url.searchParams.get('state')
    const stored = parseCookies(request)[MICROSOFT_OAUTH_COOKIE]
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

    const tokenRes = await fetch(tokenEndpoint(env), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: new URLSearchParams({
        client_id: env.MICROSOFT_CLIENT_ID,
        client_secret: env.MICROSOFT_CLIENT_SECRET,
        code,
        redirect_uri: redirectUri(request, env),
        grant_type: 'authorization_code',
      }).toString(),
    })
    if (!tokenRes.ok) return fail('token')
    const tokenData = await tokenRes.json()
    if (!tokenData || typeof tokenData.access_token !== 'string') return fail('token')

    const profileRes = await fetch(
      'https://graph.microsoft.com/v1.0/me?$select=id,displayName,mail,userPrincipalName',
      {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          Accept: 'application/json',
        },
      }
    )
    if (!profileRes.ok) return fail('microsoft')
    const profile = await profileRes.json()
    const email = normalizeEmail(profile?.mail || profile?.userPrincipalName || '')
    if (!profile || profile.id == null || !email) return fail('microsoft')

    const user = await findOrCreateUser(env, {
      provider: 'microsoft',
      providerId: String(profile.id),
      email,
      login: email.split('@')[0] || email,
      name: typeof profile.displayName === 'string' ? profile.displayName : '',
      avatarUrl: '',
    })
    const cookie = await issueSession(env, request, user.id)
    return redirectAfterSignIn(request, env, returnTo, [
      clearOAuthCookie(request, env, MICROSOFT_OAUTH_COOKIE),
      cookie,
    ])
  } catch (err) {
    console.error('[auth] Microsoft callback failed', err)
    return fail('server')
  }
}

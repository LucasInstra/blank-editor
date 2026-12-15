// @vitest-environment node
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import worker from '../src/index.js'
import { onRequest as pagesApiHandler } from '../../functions/api/[[path]].js'
import { createSqliteD1 } from './d1.sqlite.js'

const APP_ORIGIN = 'http://localhost:5173'
const SCHEMA = ['0001_init.sql', '0002_auth_methods.sql']
  .map((file) => readFileSync(new URL(`../migrations/${file}`, import.meta.url), 'utf8'))
  .join('\n')

function createEnv(overrides = {}) {
  const db = createSqliteD1()
  db.raw.exec(SCHEMA)
  return {
    DB: db,
    GITHUB_CLIENT_ID: 'test-client-id',
    GITHUB_CLIENT_SECRET: 'test-client-secret',
    APP_URL: APP_ORIGIN,
    ...overrides,
  }
}

function jsonResponse(data, init = {}) {
  return new Response(JSON.stringify(data), {
    status: init.status ?? 200,
    headers: { 'content-type': 'application/json' },
  })
}

function cookieFromResponse(response, name) {
  const cookies = response.headers.getSetCookie?.() || []
  const compare = (entry) => entry.startsWith(`${name}=`)
  const entry = cookies.find(compare)
  if (!entry) return null
  return entry.split(';')[0]
}

function cookieHeader(response, name) {
  return cookieFromResponse(response, name)
}

function page(id, overrides = {}) {
  return {
    id,
    title: id,
    content: '',
    updatedAt: 1,
    createdAt: 1,
    pinnedAt: null,
    isCustomTitle: false,
    goalType: null,
    goalValue: null,
    modifiedAt: 1,
    ...overrides,
  }
}

async function signIn(env, profile = {}) {
  const githubProfile = {
    id: 101,
    login: 'octocat',
    name: 'The Octocat',
    avatar_url: 'https://avatars.example/octocat.png',
    ...profile,
  }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url) => {
      const target = String(url)
      if (target.includes('/login/oauth/access_token')) {
        return jsonResponse({ access_token: 'gho_test_token' })
      }
      if (target.includes('api.github.com/user')) return jsonResponse(githubProfile)
      throw new Error(`Unexpected fetch: ${target}`)
    })
  )
  const start = await worker.fetch(
    new Request(`${APP_ORIGIN}/api/auth/github?returnTo=/notes?tab=1`, { method: 'GET' }),
    env
  )
  expect(start.status).toBe(302)
  const state = new URL(start.headers.get('location')).searchParams.get('state')
  const oauthCookie = cookieHeader(start, 'be_oauth')
  const callback = await worker.fetch(
    new Request(
      `${APP_ORIGIN}/api/auth/github/callback?code=code-123&state=${encodeURIComponent(state)}`,
      { headers: { cookie: oauthCookie } }
    ),
    env
  )
  expect(callback.status).toBe(302)
  expect(callback.headers.get('location')).toBe(`${APP_ORIGIN}/notes?tab=1&signed_in=1`)
  const session = cookieHeader(callback, 'be_session')
  expect(session).toBeTruthy()
  vi.unstubAllGlobals()
  return { cookie: session, profile: githubProfile }
}

async function api(env, path, { method = 'GET', cookie, body, origin = APP_ORIGIN } = {}) {
  const headers = {}
  if (cookie) headers.cookie = cookie
  if (origin) headers.origin = origin
  if (body !== undefined) headers['content-type'] = 'application/json'
  const response = await worker.fetch(
    new Request(`${APP_ORIGIN}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    env
  )
  let data = null
  try {
    data = await response.json()
  } catch {
    data = null
  }
  return { status: response.status, data, response }
}

async function sync(env, cookie, payload) {
  return api(env, '/api/sync', { method: 'POST', cookie, body: payload })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('worker auth', () => {
  it('reports signed-out state and auth availability', async () => {
    const env = createEnv()
    const me = await api(env, '/api/me')
    expect(me.status).toBe(200)
    expect(me.data).toEqual({
      user: null,
      authEnabled: true,
      authMethods: { github: true, google: false, microsoft: false, email: false },
    })
    const health = await api(env, '/api/health')
    expect(health.data).toEqual({ ok: true })
  })

  it('exposes the shared handler through the Pages Function entry', async () => {
    const env = createEnv()
    const response = await pagesApiHandler({
      request: new Request(`${APP_ORIGIN}/api/health`, { method: 'GET' }),
      env,
    })
    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({ ok: true })
  })

  it('completes GitHub OAuth, returns to a safe path and signs out', async () => {
    const env = createEnv()
    const { cookie, profile } = await signIn(env)
    const me = await api(env, '/api/me', { cookie })
    expect(me.data.user).toEqual({
      id: String(profile.id),
      login: profile.login,
      name: profile.name,
      avatarUrl: profile.avatar_url,
    })

    const logout = await api(env, '/api/auth/logout', { method: 'POST', cookie })
    expect(logout.status).toBe(200)
    const after = await api(env, '/api/me', { cookie })
    expect(after.data.user).toBeNull()
  })

  it('rejects unsafe returnTo values and mismatched OAuth state', async () => {
    const env = createEnv()
    const start = await worker.fetch(
      new Request(
        `${APP_ORIGIN}/api/auth/github?returnTo=${encodeURIComponent('//evil.example/phish')}`
      ),
      env
    )
    const state = new URL(start.headers.get('location')).searchParams.get('state')
    const oauthCookie = cookieHeader(start, 'be_oauth')
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (String(url).includes('/login/oauth/access_token')) {
          return jsonResponse({ access_token: 'gho_test' })
        }
        return jsonResponse({ id: 7, login: 'safe', name: null, avatar_url: null })
      })
    )
    const callback = await worker.fetch(
      new Request(`${APP_ORIGIN}/api/auth/github/callback?code=c&state=${state}`, {
        headers: { cookie: oauthCookie },
      }),
      env
    )
    expect(callback.headers.get('location')).toBe(`${APP_ORIGIN}/?signed_in=1`)
    expect(cookieHeader(callback, 'be_session')).toBeTruthy()

    const mismatch = await worker.fetch(
      new Request(`${APP_ORIGIN}/api/auth/github/callback?code=c&state=other`, {
        headers: { cookie: 'be_oauth=wrong.abc' },
      }),
      env
    )
    expect(mismatch.headers.get('location')).toContain('auth_error=state')
    expect(cookieHeader(mismatch, 'be_session')).toBeNull()
  })

  it('rejects cross-origin mutations', async () => {
    const env = createEnv()
    const { cookie } = await signIn(env)
    const denied = await api(env, '/api/auth/logout', {
      method: 'POST',
      cookie,
      origin: 'https://evil.example',
    })
    expect(denied.status).toBe(403)
  })

  it('completes Google OAuth and creates an email-backed user', async () => {
    const env = createEnv({
      GOOGLE_CLIENT_ID: 'google-client-id',
      GOOGLE_CLIENT_SECRET: 'google-client-secret',
    })
    const googleProfile = {
      sub: 'google-sub-123',
      email: 'Ana@Example.com',
      email_verified: true,
      name: 'Ana Silva',
      picture: 'https://images.example/ana.png',
    }
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        const target = String(url)
        if (target.includes('oauth2.googleapis.com/token')) {
          return jsonResponse({ access_token: 'google-access-token' })
        }
        if (target.includes('openidconnect.googleapis.com/v1/userinfo')) {
          return jsonResponse(googleProfile)
        }
        throw new Error(`Unexpected fetch: ${target}`)
      })
    )
    const start = await worker.fetch(
      new Request(
        `${APP_ORIGIN}/api/auth/google?returnTo=${encodeURIComponent('/notes?tab=1')}`,
        { method: 'GET' }
      ),
      env
    )
    expect(start.status).toBe(302)
    expect(start.headers.get('location')).toContain('accounts.google.com/o/oauth2/v2/auth')
    const state = new URL(start.headers.get('location')).searchParams.get('state')
    const oauthCookie = cookieHeader(start, 'be_oauth_google')
    expect(oauthCookie).toBeTruthy()

    const callback = await worker.fetch(
      new Request(
        `${APP_ORIGIN}/api/auth/google/callback?code=google-code&state=${encodeURIComponent(state)}`,
        { headers: { cookie: oauthCookie } }
      ),
      env
    )
    expect(callback.status).toBe(302)
    expect(callback.headers.get('location')).toBe(`${APP_ORIGIN}/notes?tab=1&signed_in=1`)
    const session = cookieHeader(callback, 'be_session')
    expect(session).toBeTruthy()

    const me = await api(env, '/api/me', { cookie: session })
    expect(me.data.authEnabled).toBe(true)
    expect(me.data.authMethods).toEqual({
      github: true,
      google: true,
      microsoft: false,
      email: false,
    })
    expect(me.data.user).toMatchObject({
      login: 'ana',
      name: 'Ana Silva',
      avatarUrl: 'https://images.example/ana.png',
      email: 'ana@example.com',
    })
    expect(me.data.user.id).toMatch(/^google_/)
  })

  it('completes Microsoft OAuth and creates an email-backed user', async () => {
    const env = createEnv({
      MICROSOFT_CLIENT_ID: 'microsoft-client-id',
      MICROSOFT_CLIENT_SECRET: 'microsoft-client-secret',
    })
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        const target = String(url)
        if (target.includes('login.microsoftonline.com/common/oauth2/v2.0/token')) {
          return jsonResponse({ access_token: 'microsoft-access-token' })
        }
        if (target.includes('graph.microsoft.com/v1.0/me')) {
          return jsonResponse({
            id: 'ms-user-1',
            displayName: 'Bruno Costa',
            mail: '',
            userPrincipalName: 'Bruno@Outlook.com',
          })
        }
        throw new Error(`Unexpected fetch: ${target}`)
      })
    )
    const start = await worker.fetch(
      new Request(
        `${APP_ORIGIN}/api/auth/microsoft?returnTo=${encodeURIComponent('/notes?tab=1')}`,
        { method: 'GET' }
      ),
      env
    )
    expect(start.status).toBe(302)
    expect(start.headers.get('location')).toContain(
      'login.microsoftonline.com/common/oauth2/v2.0/authorize'
    )
    const state = new URL(start.headers.get('location')).searchParams.get('state')
    const oauthCookie = cookieHeader(start, 'be_oauth_microsoft')
    expect(oauthCookie).toBeTruthy()

    const callback = await worker.fetch(
      new Request(
        `${APP_ORIGIN}/api/auth/microsoft/callback?code=ms-code&state=${encodeURIComponent(state)}`,
        { headers: { cookie: oauthCookie } }
      ),
      env
    )
    expect(callback.status).toBe(302)
    expect(callback.headers.get('location')).toBe(`${APP_ORIGIN}/notes?tab=1&signed_in=1`)
    const session = cookieHeader(callback, 'be_session')
    expect(session).toBeTruthy()

    const me = await api(env, '/api/me', { cookie: session })
    expect(me.data.authEnabled).toBe(true)
    expect(me.data.authMethods).toEqual({
      github: true,
      google: false,
      microsoft: true,
      email: false,
    })
    expect(me.data.user).toMatchObject({
      login: 'bruno',
      name: 'Bruno Costa',
      email: 'bruno@outlook.com',
    })
    expect(me.data.user.id).toMatch(/^microsoft_/)
  })

  it('rejects Google accounts with an unverified email', async () => {
    const env = createEnv({
      GOOGLE_CLIENT_ID: 'google-client-id',
      GOOGLE_CLIENT_SECRET: 'google-client-secret',
    })
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (String(url).includes('oauth2.googleapis.com/token')) {
          return jsonResponse({ access_token: 'token' })
        }
        return jsonResponse({
          sub: 'google-sub-123',
          email: 'ana@example.com',
          email_verified: false,
        })
      })
    )
    const start = await worker.fetch(new Request(`${APP_ORIGIN}/api/auth/google`), env)
    const state = new URL(start.headers.get('location')).searchParams.get('state')
    const callback = await worker.fetch(
      new Request(
        `${APP_ORIGIN}/api/auth/google/callback?code=c&state=${encodeURIComponent(state)}`,
        { headers: { cookie: cookieHeader(start, 'be_oauth_google') } }
      ),
      env
    )
    expect(callback.headers.get('location')).toContain('auth_error=google')
    expect(cookieHeader(callback, 'be_session')).toBeNull()
  })

  it('signs in with a free-provider email code and enforces rate limits', async () => {
    const env = createEnv({
      RESEND_API_KEY: 're_test_key',
      EMAIL_FROM: 'Padly <login@example.com>',
    })
    let sentPayload = null
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url, init) => {
        const target = String(url)
        if (target.includes('api.resend.com/emails')) {
          sentPayload = JSON.parse(init.body)
          return jsonResponse({ id: 'email_123' })
        }
        throw new Error(`Unexpected fetch: ${target}`)
      })
    )
    const request = await api(env, '/api/auth/email/request', {
      method: 'POST',
      body: { email: ' User@Example.com ' },
    })
    expect(request.status).toBe(200)
    expect(request.data.ok).toBe(true)
    expect(sentPayload.to).toEqual(['user@example.com'])
    const code = /(\d{6})/.exec(sentPayload.text)?.[1]
    expect(code).toMatch(/^\d{6}$/)

    const rateLimited = await api(env, '/api/auth/email/request', {
      method: 'POST',
      body: { email: 'user@example.com' },
    })
    expect(rateLimited.status).toBe(429)
    expect(rateLimited.data.code).toBe('rate_limited')

    const wrong = await api(env, '/api/auth/email/verify', {
      method: 'POST',
      body: { email: 'user@example.com', code: '000000' },
    })
    expect(wrong.status).toBe(400)
    expect(wrong.data.code).toBe('invalid_code')

    const verify = await api(env, '/api/auth/email/verify', {
      method: 'POST',
      body: { email: 'user@example.com', code },
    })
    expect(verify.status).toBe(200)
    expect(verify.data.user).toMatchObject({
      login: 'user',
      email: 'user@example.com',
    })
    const session = cookieHeader(verify.response, 'be_session')
    expect(session).toBeTruthy()
    const me = await api(env, '/api/me', { cookie: session })
    expect(me.data.user.email).toBe('user@example.com')
    expect(me.data.authMethods).toEqual({
      github: true,
      google: false,
      microsoft: false,
      email: true,
    })

    const reuse = await api(env, '/api/auth/email/verify', {
      method: 'POST',
      body: { email: 'user@example.com', code },
    })
    expect(reuse.status).toBe(400)
  })

  it('links Google and email sign-ins by verified email to one account', async () => {
    const env = createEnv({
      GOOGLE_CLIENT_ID: 'google-client-id',
      GOOGLE_CLIENT_SECRET: 'google-client-secret',
      BREVO_API_KEY: 'brevo-key',
      EMAIL_FROM: 'Padly <login@example.com>',
    })
    const profile = {
      sub: 'google-link-1',
      email: 'link@example.com',
      email_verified: true,
      name: 'Linked User',
      picture: '',
    }
    let sentPayload = null
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url, init) => {
        const target = String(url)
        if (target.includes('oauth2.googleapis.com/token')) {
          return jsonResponse({ access_token: 'token' })
        }
        if (target.includes('openidconnect.googleapis.com/v1/userinfo')) {
          return jsonResponse(profile)
        }
        if (target.includes('api.brevo.com/v3/smtp/email')) {
          sentPayload = JSON.parse(init.body)
          return jsonResponse({ messageId: 'brevo-1' })
        }
        throw new Error(`Unexpected fetch: ${target}`)
      })
    )
    const start = await worker.fetch(new Request(`${APP_ORIGIN}/api/auth/google`), env)
    const state = new URL(start.headers.get('location')).searchParams.get('state')
    const callback = await worker.fetch(
      new Request(
        `${APP_ORIGIN}/api/auth/google/callback?code=c&state=${encodeURIComponent(state)}`,
        { headers: { cookie: cookieHeader(start, 'be_oauth_google') } }
      ),
      env
    )
    const googleSession = cookieHeader(callback, 'be_session')
    const googleUser = (await api(env, '/api/me', { cookie: googleSession })).data.user

    await api(env, '/api/auth/email/request', {
      method: 'POST',
      body: { email: 'link@example.com' },
    })
    const code = /(\d{6})/.exec(sentPayload.textContent)?.[1]
    expect(code).toMatch(/^\d{6}$/)
    const verify = await api(env, '/api/auth/email/verify', {
      method: 'POST',
      body: { email: 'link@example.com', code },
    })
    expect(verify.status).toBe(200)
    expect(verify.data.user.id).toBe(googleUser.id)
    expect(verify.data.user.email).toBe('link@example.com')
  })
})

describe('worker sync', () => {
  it('requires authentication', async () => {
    const env = createEnv()
    const denied = await sync(env, null, { pages: [], deleted: [] })
    expect(denied.status).toBe(401)
  })

  it('merges pages across devices by newest timestamp and propagates deletes', async () => {
    const env = createEnv()
    const { cookie: cookieA } = await signIn(env)
    const { cookie: cookieB } = await signIn(env, { id: 101, login: 'octocat' })

    const first = await sync(env, cookieA, {
      pages: [page('p1', { title: 'A', content: 'from A', updatedAt: 100, modifiedAt: 100 })],
      deleted: [],
    })
    expect(first.status).toBe(200)
    expect(first.data.pages).toHaveLength(1)

    const second = await sync(env, cookieB, {
      pages: [
        page('p1', { title: 'B', content: 'from B', updatedAt: 200, modifiedAt: 200 }),
        page('p2', { title: 'Only B', content: 'b2', updatedAt: 150, modifiedAt: 150 }),
      ],
      deleted: [],
    })
    expect(second.data.pages.map((p) => p.id)).toEqual(['p1', 'p2'])
    expect(second.data.pages.find((p) => p.id === 'p1').title).toBe('B')

    // Device A sends its stale copy plus no p2; server keeps B and returns p2.
    const stale = await sync(env, cookieA, {
      pages: [page('p1', { title: 'A stale', content: 'old', updatedAt: 150, modifiedAt: 150 })],
      deleted: [],
    })
    expect(stale.data.pages.find((p) => p.id === 'p1').title).toBe('B')
    expect(stale.data.pages.find((p) => p.id === 'p2').title).toBe('Only B')

    // A pins p1 without touching updatedAt: modifiedAt wins.
    const pinned = await sync(env, cookieA, {
      pages: [
        page('p1', {
          title: 'B',
          content: 'from B',
          updatedAt: 200,
          modifiedAt: 250,
          pinnedAt: 250,
        }),
      ],
      deleted: [],
    })
    expect(pinned.data.pages.find((p) => p.id === 'p1').pinnedAt).toBe(250)

    // B still has p2 locally; A deleted it at 300, so the tombstone wins.
    const tombstone = await sync(env, cookieA, {
      pages: [
        page('p1', { title: 'B', content: 'from B', updatedAt: 200, modifiedAt: 250, pinnedAt: 250 }),
      ],
      deleted: [{ id: 'p2', deletedAt: 300 }],
    })
    expect(tombstone.data.pages.map((p) => p.id)).toEqual(['p1'])
    expect(tombstone.data.deleted).toEqual([{ id: 'p2', deletedAt: 300 }])

    const bPulls = await sync(env, cookieB, {
      pages: [
        page('p1', { title: 'B', content: 'from B', updatedAt: 200, modifiedAt: 200 }),
        page('p2', { title: 'Only B', content: 'b2', updatedAt: 150, modifiedAt: 150 }),
      ],
      deleted: [],
    })
    expect(bPulls.data.pages.map((p) => p.id)).toEqual(['p1'])
    expect(bPulls.data.deleted).toEqual([{ id: 'p2', deletedAt: 300 }])
  })

  it('syncs a page recreated after deletion and ignores malformed entries', async () => {
    const env = createEnv()
    const { cookie } = await signIn(env)
    await sync(env, cookie, {
      pages: [page('p1', { updatedAt: 100, modifiedAt: 100 })],
      deleted: [{ id: 'p1', deletedAt: 200 }],
    })
    const revived = await sync(env, cookie, {
      pages: [
        page('p1', { title: 'Back', updatedAt: 300, modifiedAt: 300 }),
        { id: 'bad id!', title: 'nope' },
        null,
      ],
      deleted: [{ id: 'bad id!', deletedAt: 999 }],
    })
    expect(revived.data.pages.map((p) => p.id)).toEqual(['p1'])
    expect(revived.data.pages[0].title).toBe('Back')
    expect(revived.data.deleted).toEqual([])
  })

  it('isolates libraries per user', async () => {
    const env = createEnv()
    const { cookie: cookieOne } = await signIn(env, { id: 1, login: 'one' })
    const { cookie: cookieTwo } = await signIn(env, { id: 2, login: 'two' })
    await sync(env, cookieOne, {
      pages: [page('secret', { title: 'Private', updatedAt: 10, modifiedAt: 10 })],
      deleted: [],
    })
    const other = await sync(env, cookieTwo, { pages: [], deleted: [] })
    expect(other.data.pages).toEqual([])
    expect(other.data.deleted).toEqual([])
  })
})

describe('worker shares', () => {
  it('publishes, updates, reads publicly and revokes a page share', async () => {
    const env = createEnv()
    const { cookie } = await signIn(env)
    const created = await api(env, '/api/shares/p1', {
      method: 'POST',
      cookie,
      body: { title: 'Public note', content: '# Hello **world**' },
    })
    expect(created.status).toBe(200)
    const slug = created.data.share.slug
    expect(slug).toMatch(/^[a-f0-9]{16}$/)

    const publicRead = await api(env, `/api/share/${slug}`, { origin: null })
    expect(publicRead.status).toBe(200)
    expect(publicRead.data.share).toMatchObject({
      slug,
      title: 'Public note',
      content: '# Hello **world**',
    })

    const existing = await api(env, '/api/shares/p1', { cookie })
    expect(existing.data.share.slug).toBe(slug)

    const updated = await api(env, '/api/shares/p1', {
      method: 'POST',
      cookie,
      body: { title: 'Updated', content: 'new body' },
    })
    expect(updated.data.share.slug).toBe(slug)
    expect(updated.data.share.content).toBe('new body')

    const removed = await api(env, '/api/shares/p1', { method: 'DELETE', cookie })
    expect(removed.data).toEqual({ ok: true })
    const gone = await api(env, `/api/share/${slug}`, { origin: null })
    expect(gone.status).toBe(404)
  })

  it('unpublishes shares when the page is deleted through sync', async () => {
    const env = createEnv()
    const { cookie } = await signIn(env)
    const created = await api(env, '/api/shares/p1', {
      method: 'POST',
      cookie,
      body: { title: 'Temp', content: 'bye' },
    })
    const slug = created.data.share.slug
    await sync(env, cookie, {
      pages: [],
      deleted: [{ id: 'p1', deletedAt: Date.now() + 1000 }],
    })
    const gone = await api(env, `/api/share/${slug}`, { origin: null })
    expect(gone.status).toBe(404)
  })

  it('requires auth for owner endpoints and validates page ids', async () => {
    const env = createEnv()
    const unauth = await api(env, '/api/shares/p1', {
      method: 'POST',
      body: { title: 'x', content: 'y' },
    })
    expect(unauth.status).toBe(401)
    const { cookie } = await signIn(env)
    const bad = await api(env, '/api/shares/bad%20id', { cookie })
    expect(bad.status).toBe(400)
    const badSlug = await api(env, '/api/share/not-a-slug', { origin: null })
    expect(badSlug.status).toBe(404)
  })
})

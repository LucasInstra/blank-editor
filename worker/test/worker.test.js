// @vitest-environment node
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import worker from '../src/index.js'
import { onRequest as pagesApiHandler } from '../../functions/api/[[path]].js'
import { createSqliteD1 } from './d1.sqlite.js'

const APP_ORIGIN = 'http://localhost:5173'
const SCHEMA = readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8')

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
    expect(me.data).toEqual({ user: null, authEnabled: true })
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

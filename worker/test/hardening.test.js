// @vitest-environment node
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import worker from '../src/index.js'
import { createSqliteD1 } from './d1.sqlite.js'

const ORIGIN = 'http://localhost:5173'
const SCHEMA = ['0001_init.sql', '0002_auth_methods.sql', '0003_hardening_indexes.sql']
  .map((f) => readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8'))
  .join('\n')

function createEnv(extra = {}) {
  const db = createSqliteD1()
  db.raw.exec(SCHEMA)
  return { DB: db, APP_URL: ORIGIN, ...extra }
}

function post(env, path, body, cookie) {
  const headers = { origin: ORIGIN, 'content-type': 'application/json' }
  if (cookie) headers.cookie = cookie
  return worker.fetch(
    new Request(`${ORIGIN}${path}`, { method: 'POST', headers, body: JSON.stringify(body) }),
    env
  )
}

function seedSession(env, userId = 'u1') {
  const token = 'a'.repeat(64)
  return crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)).then((buf) => {
    const hash = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
    env.DB.raw
      .prepare('INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?,?,?,?)')
      .run(hash, userId, Date.now() + 1e9, Date.now())
    env.DB.raw
      .prepare('INSERT INTO users (id, login, created_at, updated_at) VALUES (?,?,?,?)')
      .run(userId, 'u', 1, 1)
    return `be_session=${token}`
  })
}

afterEach(() => vi.unstubAllGlobals())

describe('email code attempts', () => {
  it('limits concurrent wrong guesses to the attempt cap', async () => {
    const env = createEnv({ EMAIL_FROM: 'a@b.co', RESEND_API_KEY: 'k' })
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
    expect((await post(env, '/api/auth/email/request', { email: 'x@y.com' })).status).toBe(200)
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        post(env, '/api/auth/email/verify', {
          email: 'x@y.com',
          code: String(i + 1).padStart(6, '0'),
        })
      )
    )
    const wrong = results.filter((r) => r.status === 400).length
    expect(wrong).toBeLessThanOrEqual(5)
  })
})

describe('sync concurrency', () => {
  it('does not overwrite a newer page written by a concurrent sync', async () => {
    const env = createEnv()
    const cookie = await seedSession(env)
    const realPrepare = env.DB.prepare.bind(env.DB)
    let injected = false
    env.DB.prepare = (sql) => {
      const stmt = realPrepare(sql)
      if (!sql.includes('SELECT id, data, updated_at')) return stmt
      return {
        ...stmt,
        bind: (...a) => {
          const bound = stmt.bind(...a)
          return {
            ...bound,
            async all() {
              const res = await bound.all()
              if (!injected) {
                injected = true
                const newer = { id: 'p1', title: 'NEW', content: '', updatedAt: 500, modifiedAt: 500 }
                env.DB.raw
                  .prepare(
                    'INSERT INTO pages (user_id,id,data,updated_at,deleted_at,server_updated_at) VALUES (?,?,?,?,NULL,?)'
                  )
                  .run('u1', 'p1', JSON.stringify(newer), 500, 500)
              }
              return res
            },
          }
        },
      }
    }
    const res = await post(
      env,
      '/api/sync',
      { pages: [{ id: 'p1', title: 'OLD', content: '', updatedAt: 100, modifiedAt: 100 }], deleted: [] },
      cookie
    )
    expect(res.status).toBe(200)
    const row = env.DB.raw.prepare('SELECT data, updated_at FROM pages WHERE id = ?').get('p1')
    expect(row.updated_at).toBe(500)
    expect(JSON.parse(row.data).title).toBe('NEW')
  })
})

describe('share creation race', () => {
  it('returns the existing share when a concurrent create wins', async () => {
    const env = createEnv()
    const cookie = await seedSession(env)
    const results = await Promise.all(
      Array.from({ length: 6 }, () => post(env, '/api/shares/p1', { title: 't', content: 'c' }, cookie))
    )
    expect(results.map((r) => r.status)).toEqual(Array(6).fill(200))
    const count = env.DB.raw.prepare('SELECT COUNT(*) AS n FROM shares').get().n
    expect(count).toBe(1)
  })
})

describe('security hardening regressions', () => {
  it('keeps resend cooldown after MAX_CODE_ATTEMPTS wrong guesses', async () => {
    const env = createEnv({ EMAIL_FROM: 'a@b.co', RESEND_API_KEY: 'k' })
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
    expect((await post(env, '/api/auth/email/request', { email: 'victim@example.com' })).status).toBe(200)
    for (let i = 0; i < 6; i += 1) {
      await post(env, '/api/auth/email/verify', { email: 'victim@example.com', code: '000001' })
    }
    const resend = await post(env, '/api/auth/email/request', { email: 'victim@example.com' })
    expect(resend.status).toBe(429)
  })

  it('refuses to publish a share for an already-deleted page', async () => {
    const env = createEnv()
    const cookie = await seedSession(env)
    const now = Date.now()
    env.DB.raw
      .prepare(
        'INSERT INTO pages (user_id,id,data,updated_at,deleted_at,server_updated_at) VALUES (?,?,NULL,0,?,?)'
      )
      .run('u1', 'gone', now, now)
    const res = await post(env, '/api/shares/gone', { title: 't', content: 'c' }, cookie)
    expect(res.status).toBe(409)
  })

  it('returns fresh authoritative DB state when concurrent sync wins row guard', async () => {
    const env = createEnv()
    const cookie = await seedSession(env)
    const realPrepare = env.DB.prepare.bind(env.DB)
    let injected = false
    env.DB.prepare = (sql) => {
      const stmt = realPrepare(sql)
      if (!sql.includes('SELECT id, data, updated_at')) return stmt
      return {
        ...stmt,
        bind: (...a) => {
          const bound = stmt.bind(...a)
          return {
            ...bound,
            async all() {
              const res = await bound.all()
              if (!injected) {
                injected = true
                const newer = { id: 'p1', title: 'WINNER', content: '', updatedAt: 900, modifiedAt: 900 }
                env.DB.raw
                  .prepare(
                    'INSERT INTO pages (user_id,id,data,updated_at,deleted_at,server_updated_at) VALUES (?,?,?,?,NULL,?)'
                  )
                  .run('u1', 'p1', JSON.stringify(newer), 900, 900)
              }
              return res
            },
          }
        },
      }
    }
    const res = await post(
      env,
      '/api/sync',
      { pages: [{ id: 'p1', title: 'STALE', content: '', updatedAt: 100, modifiedAt: 100 }], deleted: [] },
      cookie
    )
    const data = await res.json()
    expect(data.pages.find((p) => p.id === 'p1').title).toBe('WINNER')
  })

  it('uses first-wins cookie parsing and rejects non-JSON Content-Type on mutations', async () => {
    const env = createEnv()
    const validCookie = await seedSession(env)
    const me = await worker.fetch(
      new Request(`${ORIGIN}/api/me`, {
        headers: { cookie: `${validCookie}; be_session=${'b'.repeat(64)}` },
      }),
      env
    )
    expect((await me.json()).user?.id).toBe('u1')

    const badCt = await worker.fetch(
      new Request(`${ORIGIN}/api/sync`, {
        method: 'POST',
        headers: { origin: ORIGIN, cookie: validCookie, 'content-type': 'text/plain' },
        body: JSON.stringify({ pages: [], deleted: [] }),
      }),
      env
    )
    expect(badCt.status).toBe(415)
  })
})

import {
  deletedMapToList,
  mergeLibraries,
  pageTimestamp,
  toDeletedMap,
} from '../../shared/libraryMerge.js'
import {
  HttpError,
  assertSameOrigin,
  getCurrentUser,
  json,
  randomHex,
  readJson,
  requireUser,
} from './http.js'
import { handleGithubCallback, handleGithubStart, handleLogout } from './github.js'
import { handleGoogleCallback, handleGoogleStart } from './google.js'
import { handleEmailRequest, handleEmailVerify } from './emailAuth.js'
import { authMethods } from './accounts.js'

const MAX_BODY_BYTES = 16 * 1024 * 1024
const MAX_CONTENT_CHARS = 4 * 1024 * 1024
const MAX_TITLE_CHARS = 500
const MAX_PAGES = 5000
const MAX_DELETED = 20000
const PAGE_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/
const SLUG_PATTERN = /^[a-f0-9]{16}$/

function cleanString(value, max) {
  return typeof value === 'string' ? value.slice(0, max) : ''
}

function finiteNumber(value, fallback = 0) {
  const number = Number(value)
  return Number.isFinite(number) ? number : fallback
}

function nullableNumber(value) {
  if (value == null) return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

/** Keep only the page fields the app understands before storing or returning them. */
export function sanitizePage(raw) {
  if (!raw || typeof raw !== 'object') return null
  const id = typeof raw.id === 'string' ? raw.id.trim() : ''
  if (!PAGE_ID_PATTERN.test(id)) return null
  const updatedAt = finiteNumber(raw.updatedAt, 0) || Date.now()
  const modifiedAt = finiteNumber(raw.modifiedAt, 0) || updatedAt
  const goalType =
    raw.goalType === 'word' || raw.goalType === 'character' ? raw.goalType : null
  const rawGoal = Number(raw.goalValue)
  const goalValue = goalType && Number.isFinite(rawGoal) && rawGoal > 0 ? rawGoal : null
  return {
    id,
    title: cleanString(raw.title, MAX_TITLE_CHARS),
    content: cleanString(raw.content, MAX_CONTENT_CHARS),
    updatedAt,
    createdAt: nullableNumber(raw.createdAt),
    pinnedAt: nullableNumber(raw.pinnedAt),
    isCustomTitle: Boolean(raw.isCustomTitle),
    goalType,
    goalValue,
    modifiedAt,
  }
}

function parseIncomingLibrary(body) {
  if (!Array.isArray(body.pages)) throw new HttpError(400, 'pages must be an array', 'bad_request')
  if (body.pages.length > MAX_PAGES) throw new HttpError(413, 'Too many pages', 'payload_too_large')
  const byId = new Map()
  for (const raw of body.pages) {
    const page = sanitizePage(raw)
    if (!page) continue
    const existing = byId.get(page.id)
    if (!existing || pageTimestamp(page) > pageTimestamp(existing)) byId.set(page.id, page)
  }
  const deletedInput = Array.isArray(body.deleted)
    ? body.deleted
    : body.deleted && typeof body.deleted === 'object'
      ? body.deleted
      : []
  const deletedCount = Array.isArray(deletedInput)
    ? deletedInput.length
    : Object.keys(deletedInput).length
  if (deletedCount > MAX_DELETED) {
    throw new HttpError(413, 'Too many deleted entries', 'payload_too_large')
  }
  const deleted = {}
  const rawDeleted = toDeletedMap(deletedInput)
  for (const [id, deletedAt] of Object.entries(rawDeleted)) {
    if (PAGE_ID_PATTERN.test(id)) deleted[id] = deletedAt
  }
  return { pages: Array.from(byId.values()), deleted }
}

async function handleSync(request, env) {
  assertSameOrigin(request, env)
  const user = await requireUser(request, env)
  const body = await readJson(request, MAX_BODY_BYTES)
  const incoming = parseIncomingLibrary(body)

  const rows = await env.DB.prepare(
    'SELECT id, data, updated_at, deleted_at FROM pages WHERE user_id = ?'
  )
    .bind(user.id)
    .all()
  const existingPages = []
  const existingDeleted = {}
  const existingMeta = new Map()
  for (const row of rows.results || []) {
    const updatedAt = finiteNumber(row.updated_at, 0)
    const deletedAt = row.deleted_at == null ? null : finiteNumber(row.deleted_at, 0)
    existingMeta.set(row.id, { updatedAt, deletedAt, data: row.data })
    if (deletedAt != null) {
      existingDeleted[row.id] = deletedAt
      continue
    }
    if (typeof row.data === 'string') {
      try {
        const page = sanitizePage(JSON.parse(row.data))
        if (page) existingPages.push(page)
      } catch {
        // Ignore corrupt rows; a later client push can replace them.
      }
    }
  }

  const merged = mergeLibraries({
    localPages: existingPages,
    localDeleted: existingDeleted,
    remotePages: incoming.pages,
    remoteDeleted: incoming.deleted,
  })
  const now = Date.now()
  const statements = []

  for (const page of merged.pages) {
    const data = JSON.stringify(page)
    const meta = existingMeta.get(page.id)
    if (
      meta &&
      meta.deletedAt == null &&
      meta.updatedAt === pageTimestamp(page) &&
      meta.data === data
    ) {
      continue
    }
    statements.push(
      env.DB.prepare(
        `INSERT INTO pages (user_id, id, data, updated_at, deleted_at, server_updated_at)
         VALUES (?, ?, ?, ?, NULL, ?)
         ON CONFLICT(user_id, id) DO UPDATE SET
           data = excluded.data,
           updated_at = excluded.updated_at,
           deleted_at = NULL,
           server_updated_at = excluded.server_updated_at
         WHERE (pages.deleted_at IS NULL AND pages.updated_at <= excluded.updated_at)
            OR (pages.deleted_at IS NOT NULL AND pages.deleted_at <= excluded.updated_at)`
      ).bind(user.id, page.id, data, pageTimestamp(page), now)
    )
  }

  for (const [id, deletedAt] of Object.entries(merged.deletedPages)) {
    const meta = existingMeta.get(id)
    if (meta && meta.deletedAt === deletedAt) continue
    statements.push(
      env.DB.prepare(
        `INSERT INTO pages (user_id, id, data, updated_at, deleted_at, server_updated_at)
         VALUES (?, ?, NULL, 0, ?, ?)
         ON CONFLICT(user_id, id) DO UPDATE SET
           data = NULL,
           updated_at = 0,
           deleted_at = excluded.deleted_at,
           server_updated_at = excluded.server_updated_at
         WHERE (pages.deleted_at IS NULL AND pages.updated_at < excluded.deleted_at)
            OR (pages.deleted_at IS NOT NULL AND pages.deleted_at <= excluded.deleted_at)`
      ).bind(user.id, id, deletedAt, now)
    )
    // A deleted page must stop being publicly readable.
    statements.push(
      env.DB.prepare(
        `DELETE FROM shares WHERE user_id = ? AND page_id = ?
           AND EXISTS (SELECT 1 FROM pages WHERE user_id = ? AND id = ? AND deleted_at IS NOT NULL)`
      ).bind(user.id, id, user.id, id)
    )
  }

  if (statements.length > 0) await env.DB.batch(statements)

  return json({
    serverTime: now,
    syncedAt: now,
    pages: merged.pages,
    deleted: deletedMapToList(merged.deletedPages),
  })
}

function publicShare(row) {
  return {
    slug: row.slug,
    title: row.title || '',
    content: row.content || '',
    updatedAt: finiteNumber(row.updated_at, 0),
  }
}

function pageIdFromPath(segment) {
  let pageId = ''
  try {
    pageId = decodeURIComponent(segment)
  } catch {
    throw new HttpError(400, 'Invalid page id', 'bad_request')
  }
  if (!PAGE_ID_PATTERN.test(pageId)) throw new HttpError(400, 'Invalid page id', 'bad_request')
  return pageId
}

async function findPageShare(env, userId, pageId) {
  return env.DB.prepare(
    `SELECT slug, title, content, updated_at
       FROM shares
      WHERE user_id = ? AND page_id = ?`
  )
    .bind(userId, pageId)
    .first()
}

async function handleGetPageShare(request, env, pageId) {
  const user = await requireUser(request, env)
  const row = await findPageShare(env, user.id, pageId)
  return json({ share: row ? publicShare(row) : null })
}

async function handleCreateOrUpdatePageShare(request, env, pageId) {
  assertSameOrigin(request, env)
  const user = await requireUser(request, env)
  const body = await readJson(request, MAX_BODY_BYTES)
  const title = cleanString(body.title, MAX_TITLE_CHARS)
  const content = cleanString(body.content, MAX_CONTENT_CHARS)
  const now = Date.now()
  const existing = await findPageShare(env, user.id, pageId)

  if (existing) {
    await env.DB.prepare(
      'UPDATE shares SET title = ?, content = ?, updated_at = ? WHERE slug = ?'
    )
      .bind(title, content, now, existing.slug)
      .run()
    return json({
      share: publicShare({ ...existing, title, content, updated_at: now }),
    })
  }

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const slug = randomHex(8)
    try {
      await env.DB.prepare(
        `INSERT INTO shares (slug, user_id, page_id, title, content, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(slug, user.id, pageId, title, content, now, now)
        .run()
      return json({ share: publicShare({ slug, title, content, updated_at: now }) })
    } catch (err) {
      // A concurrent request may have created the share for this page already.
      const raced = await findPageShare(env, user.id, pageId)
      if (raced) {
        await env.DB.prepare(
          'UPDATE shares SET title = ?, content = ?, updated_at = ? WHERE slug = ?'
        )
          .bind(title, content, now, raced.slug)
          .run()
        return json({ share: publicShare({ ...raced, title, content, updated_at: now }) })
      }
      if (attempt === 3) throw err
    }
  }
  throw new HttpError(500, 'Could not create share link', 'share_failed')
}

async function handleDeletePageShare(request, env, pageId) {
  assertSameOrigin(request, env)
  const user = await requireUser(request, env)
  await env.DB.prepare('DELETE FROM shares WHERE user_id = ? AND page_id = ?')
    .bind(user.id, pageId)
    .run()
  return json({ ok: true })
}

async function handleGetPublicShare(request, env, slug) {
  if (!SLUG_PATTERN.test(slug)) throw new HttpError(404, 'Not found', 'not_found')
  const row = await env.DB.prepare(
    'SELECT slug, title, content, updated_at FROM shares WHERE slug = ?'
  )
    .bind(slug)
    .first()
  if (!row) throw new HttpError(404, 'Not found', 'not_found')
  return json({ share: publicShare(row) })
}

async function handleRequest(request, env) {
  const url = new URL(request.url)
  const path = url.pathname.replace(/\/+$/, '') || '/'
  const method = request.method.toUpperCase()

  if (!path.startsWith('/api/')) {
    if (env.ASSETS && typeof env.ASSETS.fetch === 'function') return env.ASSETS.fetch(request)
    return new Response('Not found', { status: 404 })
  }

  if (path === '/api/health' && method === 'GET') return json({ ok: true })

  if (path === '/api/me' && method === 'GET') {
    const user = await getCurrentUser(request, env)
    const methods = authMethods(env)
    return json({
      user,
      authEnabled: methods.github || methods.google || methods.email,
      authMethods: methods,
    })
  }

  if (path === '/api/auth/github' && method === 'GET') {
    return handleGithubStart(request, env)
  }

  if (path === '/api/auth/github/callback' && method === 'GET') {
    return handleGithubCallback(request, env)
  }

  if (path === '/api/auth/google' && method === 'GET') {
    return handleGoogleStart(request, env)
  }

  if (path === '/api/auth/google/callback' && method === 'GET') {
    return handleGoogleCallback(request, env)
  }

  if (path === '/api/auth/email/request' && method === 'POST') {
    return handleEmailRequest(request, env)
  }

  if (path === '/api/auth/email/verify' && method === 'POST') {
    return handleEmailVerify(request, env)
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    assertSameOrigin(request, env)
    return handleLogout(request, env)
  }

  if (path === '/api/sync' && method === 'POST') return handleSync(request, env)

  const pageShareMatch = /^\/api\/shares\/([^/]+)$/.exec(path)
  if (pageShareMatch) {
    const pageId = pageIdFromPath(pageShareMatch[1])
    if (method === 'GET') return handleGetPageShare(request, env, pageId)
    if (method === 'POST') return handleCreateOrUpdatePageShare(request, env, pageId)
    if (method === 'DELETE') return handleDeletePageShare(request, env, pageId)
  }

  const publicShareMatch = /^\/api\/share\/([^/]+)$/.exec(path)
  if (publicShareMatch && method === 'GET') {
    return handleGetPublicShare(request, env, publicShareMatch[1])
  }

  throw new HttpError(404, 'Not found', 'not_found')
}

export default {
  async fetch(request, env) {
    try {
      return await handleRequest(request, env)
    } catch (err) {
      if (err instanceof HttpError) {
        return json({ error: err.message, code: err.code }, { status: err.status })
      }
      console.error('[worker] request failed', err)
      return json({ error: 'Internal server error', code: 'server_error' }, { status: 500 })
    }
  },
}

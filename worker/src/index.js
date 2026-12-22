import {
  deletedMapToList,
  mergeLibraries,
  pageTimestamp,
  toDeletedMap,
} from '../../shared/libraryMerge.js'
import {
  HttpError,
  applyCorsHeaders,
  assertSameOrigin,
  getCurrentUser,
  handleCorsPreflight,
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
const MAX_CONTENT_CHARS = 1024 * 1024
const MAX_TITLE_CHARS = 500
const MAX_PAGES = 5000
const MAX_DELETED = 20000
const D1_BATCH_CHUNK = 500
const PAGE_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/
const SLUG_PATTERN = /^[a-f0-9]{16}$/

function cleanString(value, max) {
  return typeof value === 'string' ? value.slice(0, max) : ''
}

function finiteNonNegative(value, fallback = 0) {
  if (value == null) return fallback
  const number = Number(value)
  return Number.isFinite(number) && number >= 0 ? number : fallback
}

function nullableNumber(value) {
  if (value == null) return null
  const number = Number(value)
  return Number.isFinite(number) && number >= 0 ? number : null
}

/** Keep only the page fields the app understands before storing or returning them. */
export function sanitizePage(raw) {
  if (!raw || typeof raw !== 'object') return null
  const id = typeof raw.id === 'string' ? raw.id.trim() : ''
  if (!PAGE_ID_PATTERN.test(id)) return null
  const updatedAt = finiteNonNegative(raw.updatedAt, raw.updatedAt == null ? Date.now() : 0)
  const modifiedAt = finiteNonNegative(raw.modifiedAt, updatedAt) || updatedAt
  const goalType =
    raw.goalType === 'word' || raw.goalType === 'character' ? raw.goalType : null
  const rawGoal = Number(raw.goalValue)
  const flooredGoal = Number.isFinite(rawGoal) ? Math.floor(rawGoal) : 0
  const goalValue = goalType && flooredGoal > 0 ? flooredGoal : null
  return {
    id,
    title: cleanString(raw.title, MAX_TITLE_CHARS),
    content: cleanString(raw.content, MAX_CONTENT_CHARS),
    updatedAt,
    createdAt: nullableNumber(raw.createdAt),
    pinnedAt: nullableNumber(raw.pinnedAt),
    isCustomTitle: Boolean(raw.isCustomTitle),
    goalType: goalValue ? goalType : null,
    goalValue,
    modifiedAt,
  }
}

function parseIncomingLibrary(body) {
  if (!Array.isArray(body.pages)) throw new HttpError(400, 'pages must be an array', 'bad_request')
  if (body.pages.length > MAX_PAGES) throw new HttpError(413, 'Too many pages', 'payload_too_large')
  const byId = new Map()
  for (const raw of body.pages) {
    if (raw && typeof raw.content === 'string' && raw.content.length > MAX_CONTENT_CHARS) {
      throw new HttpError(413, 'Page content exceeds maximum size', 'payload_too_large')
    }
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
  const deleted = Object.create(null)
  const rawDeleted = toDeletedMap(deletedInput)
  for (const [id, deletedAt] of Object.entries(rawDeleted)) {
    if (PAGE_ID_PATTERN.test(id)) deleted[id] = deletedAt
  }
  return { pages: Array.from(byId.values()), deleted }
}

async function loadUserLibrary(env, userId) {
  const rows = await env.DB.prepare(
    'SELECT id, data, updated_at, deleted_at FROM pages WHERE user_id = ?'
  )
    .bind(userId)
    .all()
  const pages = []
  const deleted = Object.create(null)
  const meta = new Map()
  for (const row of rows.results || []) {
    const updatedAt = finiteNonNegative(row.updated_at, 0)
    const deletedAt = row.deleted_at == null ? null : finiteNonNegative(row.deleted_at, 0)
    meta.set(row.id, { updatedAt, deletedAt, data: row.data })
    if (deletedAt != null) {
      deleted[row.id] = deletedAt
      continue
    }
    if (typeof row.data === 'string') {
      try {
        const page = sanitizePage(JSON.parse(row.data))
        if (page) pages.push(page)
      } catch {
        // Ignore corrupt rows; a later client push can replace them.
      }
    }
  }
  return { pages, deleted, meta }
}

async function handleSync(request, env) {
  assertSameOrigin(request, env)
  const user = await requireUser(request, env)
  const body = await readJson(request, MAX_BODY_BYTES)
  const incoming = parseIncomingLibrary(body)

  const current = await loadUserLibrary(env, user.id)
  const merged = mergeLibraries({
    localPages: current.pages,
    localDeleted: current.deleted,
    remotePages: incoming.pages,
    remoteDeleted: incoming.deleted,
  })
  const now = Date.now()
  const statements = []
  const writeStatementIndices = []

  for (const page of merged.pages) {
    const data = JSON.stringify(page)
    const meta = current.meta.get(page.id)
    if (
      meta &&
      meta.deletedAt == null &&
      meta.updatedAt === pageTimestamp(page) &&
      meta.data === data
    ) {
      continue
    }
    writeStatementIndices.push(statements.length)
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
    const meta = current.meta.get(id)
    if (meta && meta.deletedAt === deletedAt) continue
    writeStatementIndices.push(statements.length)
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

  let hadConflict = false
  if (statements.length > 0) {
    const results = []
    for (let i = 0; i < statements.length; i += D1_BATCH_CHUNK) {
      const chunkResults = await env.DB.batch(statements.slice(i, i + D1_BATCH_CHUNK))
      if (Array.isArray(chunkResults)) results.push(...chunkResults)
    }
    for (const idx of writeStatementIndices) {
      if (results[idx] && results[idx].meta?.changes === 0) {
        hadConflict = true
        break
      }
    }
  }

  // If a concurrent sync won any row guard, re-read the authoritative DB state.
  if (hadConflict) {
    const fresh = await loadUserLibrary(env, user.id)
    return json({
      serverTime: now,
      syncedAt: now,
      pages: fresh.pages,
      deleted: deletedMapToList(fresh.deleted),
    })
  }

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
    updatedAt: finiteNonNegative(row.updated_at, 0),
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
  if (typeof body.content === 'string' && body.content.length > MAX_CONTENT_CHARS) {
    throw new HttpError(413, 'Page content exceeds maximum size', 'payload_too_large')
  }
  const pageRow = await env.DB.prepare(
    'SELECT deleted_at FROM pages WHERE user_id = ? AND id = ?'
  )
    .bind(user.id, pageId)
    .first()
  if (pageRow && pageRow.deleted_at != null) {
    throw new HttpError(409, 'Cannot share a deleted page', 'page_deleted')
  }

  const title = cleanString(body.title, MAX_TITLE_CHARS)
  const content = cleanString(body.content, MAX_CONTENT_CHARS)
  const now = Date.now()
  const existing = await findPageShare(env, user.id, pageId)

  if (existing) {
    await env.DB.prepare(
      'UPDATE shares SET title = ?, content = ?, updated_at = ? WHERE slug = ? AND user_id = ?'
    )
      .bind(title, content, now, existing.slug, user.id)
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
          'UPDATE shares SET title = ?, content = ?, updated_at = ? WHERE slug = ? AND user_id = ?'
        )
          .bind(title, content, now, raced.slug, user.id)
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

function methodNotAllowed(allow) {
  return json(
    { error: 'Method not allowed', code: 'method_not_allowed' },
    { status: 405, headers: { allow } }
  )
}

async function handleRequest(request, env) {
  const url = new URL(request.url)
  const path = url.pathname.replace(/\/+$/, '') || '/'
  const method = request.method.toUpperCase()

  if (!path.startsWith('/api/')) {
    if (env.ASSETS && typeof env.ASSETS.fetch === 'function') return env.ASSETS.fetch(request)
    return new Response('Not found', { status: 404 })
  }

  if (method === 'OPTIONS') return handleCorsPreflight(request, env)

  if (path === '/api/health') {
    if (method !== 'GET') return methodNotAllowed('GET')
    return json({ ok: true })
  }

  if (path === '/api/me') {
    if (method !== 'GET') return methodNotAllowed('GET')
    const user = await getCurrentUser(request, env)
    const methods = authMethods(env)
    return json({
      user,
      authEnabled: methods.github || methods.google || methods.email,
      authMethods: methods,
    })
  }

  if (path === '/api/auth/github') {
    if (method !== 'GET') return methodNotAllowed('GET')
    return handleGithubStart(request, env)
  }

  if (path === '/api/auth/github/callback') {
    if (method !== 'GET') return methodNotAllowed('GET')
    return handleGithubCallback(request, env)
  }

  if (path === '/api/auth/google') {
    if (method !== 'GET') return methodNotAllowed('GET')
    return handleGoogleStart(request, env)
  }

  if (path === '/api/auth/google/callback') {
    if (method !== 'GET') return methodNotAllowed('GET')
    return handleGoogleCallback(request, env)
  }

  if (path === '/api/auth/email/request') {
    if (method !== 'POST') return methodNotAllowed('POST')
    return handleEmailRequest(request, env)
  }

  if (path === '/api/auth/email/verify') {
    if (method !== 'POST') return methodNotAllowed('POST')
    return handleEmailVerify(request, env)
  }

  if (path === '/api/auth/logout') {
    if (method !== 'POST') return methodNotAllowed('POST')
    assertSameOrigin(request, env)
    return handleLogout(request, env)
  }

  if (path === '/api/sync') {
    if (method !== 'POST') return methodNotAllowed('POST')
    return handleSync(request, env)
  }

  const pageShareMatch = /^\/api\/shares\/([^/]+)$/.exec(path)
  if (pageShareMatch) {
    const pageId = pageIdFromPath(pageShareMatch[1])
    if (method === 'GET') return handleGetPageShare(request, env, pageId)
    if (method === 'POST') return handleCreateOrUpdatePageShare(request, env, pageId)
    if (method === 'DELETE') return handleDeletePageShare(request, env, pageId)
    return methodNotAllowed('GET, POST, DELETE')
  }

  const publicShareMatch = /^\/api\/share\/([^/]+)$/.exec(path)
  if (publicShareMatch) {
    if (method !== 'GET') return methodNotAllowed('GET')
    return handleGetPublicShare(request, env, publicShareMatch[1])
  }

  throw new HttpError(404, 'Not found', 'not_found')
}

export default {
  async fetch(request, env) {
    let response
    try {
      response = await handleRequest(request, env)
    } catch (err) {
      if (err instanceof HttpError) {
        response = json({ error: err.message, code: err.code }, { status: err.status })
      } else {
        console.error('[worker] request failed', err)
        response = json({ error: 'Internal server error', code: 'server_error' }, { status: 500 })
      }
    }
    return applyCorsHeaders(request, env, response)
  },
}

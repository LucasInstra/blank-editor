const API_BASE = String(import.meta.env.VITE_API_URL || '').replace(/\/+$/, '')
const REQUEST_TIMEOUT_MS = 30_000

export class CloudApiError extends Error {
  constructor(message, status = 0, code = 'error') {
    super(message)
    this.name = 'CloudApiError'
    this.status = status
    this.code = code
  }
}

async function request(path, { method = 'GET', body } = {}) {
  let response
  try {
    const signal =
      typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
        ? AbortSignal.timeout(REQUEST_TIMEOUT_MS)
        : undefined
    response = await fetch(`${API_BASE}${path}`, {
      method,
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      ...(signal ? { signal } : {}),
    })
  } catch (err) {
    if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
      throw new CloudApiError('Request timed out', 0, 'timeout')
    }
    throw new CloudApiError('Network unavailable', 0, 'network')
  }

  let data = null
  try {
    data = await response.json()
  } catch {
    data = null
  }
  if (!response.ok) {
    throw new CloudApiError(
      data?.error || `Request failed (${response.status})`,
      response.status,
      data?.code || 'error'
    )
  }
  if (data === null) {
    throw new CloudApiError('Invalid server response', response.status, 'invalid_response')
  }
  return data
}

function cleanReturnTo(returnTo) {
  if (returnTo) return returnTo
  if (typeof window === 'undefined') return '/'
  const url = new URL(window.location.href)
  url.searchParams.delete('auth_error')
  url.searchParams.delete('signed_in')
  return `${url.pathname}${url.search}`
}

function oauthSignInUrl(provider, returnTo) {
  const target = cleanReturnTo(returnTo)
  return `${API_BASE}/api/auth/${provider}?returnTo=${encodeURIComponent(target)}`
}

export function getMe() {
  return request('/api/me')
}

export function logout() {
  return request('/api/auth/logout', { method: 'POST' })
}

export function githubSignInUrl(returnTo) {
  return oauthSignInUrl('github', returnTo)
}

export function googleSignInUrl(returnTo) {
  return oauthSignInUrl('google', returnTo)
}

export function requestEmailCode(email) {
  return request('/api/auth/email/request', {
    method: 'POST',
    body: { email },
  })
}

export function verifyEmailCode(email, code) {
  return request('/api/auth/email/verify', {
    method: 'POST',
    body: { email, code },
  })
}

export function syncLibrary({ pages, deleted }) {
  return request('/api/sync', {
    method: 'POST',
    body: { pages, deleted },
  })
}

export function getPageShare(pageId) {
  return request(`/api/shares/${encodeURIComponent(pageId)}`)
}

export function publishPageShare(pageId, { title, content }) {
  return request(`/api/shares/${encodeURIComponent(pageId)}`, {
    method: 'POST',
    body: { title, content },
  })
}

export function unpublishPageShare(pageId) {
  return request(`/api/shares/${encodeURIComponent(pageId)}`, { method: 'DELETE' })
}

export function getPublicShare(slug) {
  return request(`/api/share/${encodeURIComponent(slug)}`)
}

export function publicShareUrl(slug) {
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return `${origin}/s/${encodeURIComponent(slug)}`
}

const API_BASE = String(import.meta.env.VITE_API_URL || '').replace(/\/+$/, '')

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
    response = await fetch(`${API_BASE}${path}`, {
      method,
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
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
  return data
}

export function getMe() {
  return request('/api/me')
}

export function logout() {
  return request('/api/auth/logout', { method: 'POST' })
}

export function githubSignInUrl(returnTo) {
  const target =
    returnTo ||
    (typeof window !== 'undefined'
      ? `${window.location.pathname}${window.location.search}`
      : '/')
  return `${API_BASE}/api/auth/github?returnTo=${encodeURIComponent(target)}`
}

export function googleSignInUrl(returnTo) {
  const target =
    returnTo ||
    (typeof window !== 'undefined'
      ? `${window.location.pathname}${window.location.search}`
      : '/')
  return `${API_BASE}/api/auth/google?returnTo=${encodeURIComponent(target)}`
}

export function microsoftSignInUrl(returnTo) {
  const target =
    returnTo ||
    (typeof window !== 'undefined'
      ? `${window.location.pathname}${window.location.search}`
      : '/')
  return `${API_BASE}/api/auth/microsoft?returnTo=${encodeURIComponent(target)}`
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

import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  githubSignInUrl,
  googleSignInUrl,
  microsoftSignInUrl,
  requestEmailCode,
  verifyEmailCode,
} from './cloudApi.js'
import { useStore } from '../store/useStore.js'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('cloud auth API', () => {
  it('builds Google and GitHub sign-in URLs with returnTo', () => {
    expect(githubSignInUrl('/notes?tab=1')).toBe(
      '/api/auth/github?returnTo=%2Fnotes%3Ftab%3D1'
    )
    expect(googleSignInUrl('/notes?tab=1')).toBe(
      '/api/auth/google?returnTo=%2Fnotes%3Ftab%3D1'
    )
    expect(microsoftSignInUrl('/notes?tab=1')).toBe(
      '/api/auth/microsoft?returnTo=%2Fnotes%3Ftab%3D1'
    )
  })

  it('requests and verifies email codes as JSON with credentials', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ ok: true, user: null }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    )
    vi.stubGlobal('fetch', fetchMock)
    await requestEmailCode('user@example.com')
    await verifyEmailCode('user@example.com', '123456')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    const [requestUrl, requestInit] = fetchMock.mock.calls[0]
    expect(requestUrl).toBe('/api/auth/email/request')
    expect(requestInit.method).toBe('POST')
    expect(requestInit.credentials).toBe('include')
    expect(JSON.parse(requestInit.body)).toEqual({ email: 'user@example.com' })
    const [verifyUrl, verifyInit] = fetchMock.mock.calls[1]
    expect(verifyUrl).toBe('/api/auth/email/verify')
    expect(JSON.parse(verifyInit.body)).toEqual({ email: 'user@example.com', code: '123456' })
  })

  it('stores available auth methods from /api/me', () => {
    useStore.getState().setCloudMeta({
      available: true,
      authEnabled: true,
      authMethods: { github: true, google: true, microsoft: true, email: true },
    })
    expect(useStore.getState().authMethods).toEqual({
      github: true,
      google: true,
      microsoft: true,
      email: true,
    })
    useStore.getState().setCloudMeta({ available: true, authEnabled: true })
    expect(useStore.getState().authMethods.email).toBe(true)
    useStore.getState().setCloudMeta({ available: false, authEnabled: false })
    expect(useStore.getState().authMethods).toEqual({
      github: false,
      google: false,
      microsoft: false,
      email: false,
    })
  })
})

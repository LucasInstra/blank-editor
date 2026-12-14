import { beforeEach, describe, expect, it } from 'vitest'
import {
  flushPersistedWrites,
  idbStorage,
  subscribeToExternalWrites,
} from './persistStorage.js'

// jsdom has no IndexedDB, so these exercise the localStorage fallback path.
describe('idbStorage fallback', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('coalesces writes and persists through localStorage when IndexedDB is unavailable', async () => {
    await idbStorage.setItem('blank-page-storage', '{"state":{"pages":[1]}}')
    // Pending value is readable before the debounce flush.
    await expect(idbStorage.getItem('blank-page-storage')).resolves.toBe(
      '{"state":{"pages":[1]}}'
    )
    await idbStorage.setItem('blank-page-storage', '{"state":{"pages":[]}}')
    await flushPersistedWrites()
    expect(window.localStorage.getItem('blank-page-storage')).toBe('{"state":{"pages":[]}}')
    await expect(idbStorage.getItem('blank-page-storage')).resolves.toBe(
      '{"state":{"pages":[]}}'
    )
  })

  it('removes items and returns null for missing keys', async () => {
    await expect(idbStorage.getItem('missing')).resolves.toBeNull()
    await idbStorage.setItem('missing', 'value')
    await idbStorage.removeItem('missing')
    await expect(idbStorage.getItem('missing')).resolves.toBeNull()
  })

  it('registers and removes external write listeners safely without BroadcastChannel', () => {
    const listener = () => {}
    const unsubscribe = subscribeToExternalWrites(listener)
    expect(typeof unsubscribe).toBe('function')
    expect(() => unsubscribe()).not.toThrow()
  })
})

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import 'fake-indexeddb/auto'

class FakeBroadcastChannel {
  static instances = []
  constructor(name) {
    this.name = name
    this.onmessage = null
    FakeBroadcastChannel.instances.push(this)
  }
  postMessage(data) {
    for (const other of FakeBroadcastChannel.instances) {
      if (other !== this && other.name === this.name && typeof other.onmessage === 'function') {
        other.onmessage({ data })
      }
    }
  }
  close() {}
}

function readRawIDB(name) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('blank-editor')
    req.onerror = () => reject(req.error)
    req.onsuccess = () => {
      const db = req.result
      if (!db.objectStoreNames.contains('kv')) {
        db.close()
        resolve(undefined)
        return
      }
      const get = db.transaction('kv', 'readonly').objectStore('kv').get(name)
      get.onsuccess = () => {
        db.close()
        resolve(get.result)
      }
      get.onerror = () => {
        db.close()
        reject(get.error)
      }
    }
  })
}

let storage

beforeAll(async () => {
  globalThis.BroadcastChannel = FakeBroadcastChannel
  storage = await import('./persistStorage.js')
})

afterAll(() => {
  delete globalThis.BroadcastChannel
})

beforeEach(() => {
  window.localStorage.clear()
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
})

describe('idbStorage with IndexedDB', () => {
  it('migrates a legacy localStorage entry into IndexedDB and removes it', async () => {
    window.localStorage.setItem('migrate-1', '{"pages":[]}')
    await expect(storage.idbStorage.getItem('migrate-1')).resolves.toBe('{"pages":[]}')
    expect(window.localStorage.getItem('migrate-1')).toBeNull()
    await expect(readRawIDB('migrate-1')).resolves.toBe('{"pages":[]}')
  })

  it('coalesces debounced writes and flushes the latest value to IndexedDB', async () => {
    await storage.idbStorage.setItem('debounce-1', '{"v":1}')
    await storage.idbStorage.setItem('debounce-1', '{"v":2}')
    await storage.flushPersistedWrites()
    await expect(readRawIDB('debounce-1')).resolves.toBe('{"v":2}')
    expect(window.localStorage.getItem('debounce-1')).toBeNull()
  })

  it('prefers a marked localStorage fallback copy over stale IndexedDB data and promotes it', async () => {
    await storage.idbStorage.setItem('fallback-1', '{"v":"stale"}')
    await storage.flushPersistedWrites()
    window.localStorage.setItem('fallback-1:fallback', '1')
    window.localStorage.setItem('fallback-1', '{"v":"fresh"}')

    await expect(storage.idbStorage.getItem('fallback-1')).resolves.toBe('{"v":"fresh"}')
    expect(window.localStorage.getItem('fallback-1:fallback')).toBeNull()
    expect(window.localStorage.getItem('fallback-1')).toBeNull()
    await expect(readRawIDB('fallback-1')).resolves.toBe('{"v":"fresh"}')
  })

  it('copies pending writes to localStorage synchronously when the page hides', async () => {
    await storage.idbStorage.setItem('lifecycle-1', '{"v":"typed"}')
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' })
    document.dispatchEvent(new Event('visibilitychange'))
    expect(window.localStorage.getItem('lifecycle-1')).toBe('{"v":"typed"}')
    expect(window.localStorage.getItem('lifecycle-1:fallback')).toBe('1')
    await storage.flushPersistedWrites()
    expect(window.localStorage.getItem('lifecycle-1:fallback')).toBeNull()
    await expect(readRawIDB('lifecycle-1')).resolves.toBe('{"v":"typed"}')
  })

  it('keeps a newer edit made while an earlier flush is in flight', async () => {
    await storage.idbStorage.setItem('race-1', '{"v":"old"}')
    const firstFlush = storage.flushPersistedWrites()
    await storage.idbStorage.setItem('race-1', '{"v":"new"}')
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' })
    document.dispatchEvent(new Event('visibilitychange'))
    await firstFlush
    await storage.flushPersistedWrites()
    await expect(readRawIDB('race-1')).resolves.toBe('{"v":"new"}')
    expect(window.localStorage.getItem('race-1:fallback')).toBeNull()
  })

  it('drops corrupt JSON from both localStorage and IndexedDB instead of rejecting', async () => {
    window.localStorage.setItem('corrupt-1', '{not json')
    await expect(storage.idbStorage.getItem('corrupt-1')).resolves.toBeNull()
    expect(window.localStorage.getItem('corrupt-1')).toBeNull()

    await storage.idbStorage.setItem('corrupt-2', '{still bad')
    await storage.flushPersistedWrites()
    await expect(storage.idbStorage.getItem('corrupt-2')).resolves.toBeNull()
    await expect(readRawIDB('corrupt-2')).resolves.toBeUndefined()
  })

  it('notifies subscribers only for persisted-state-written messages', () => {
    const listener = vi.fn()
    const unsubscribe = storage.subscribeToExternalWrites(listener)
    const other = new FakeBroadcastChannel('blank-editor-sync')
    other.postMessage({ type: 'persisted-state-written', name: 'x' })
    expect(listener).toHaveBeenCalledTimes(1)
    other.postMessage({ type: 'something-else' })
    expect(listener).toHaveBeenCalledTimes(1)
    unsubscribe()
    other.postMessage({ type: 'persisted-state-written', name: 'x' })
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('removeItem deletes IndexedDB data and fallback markers', async () => {
    await storage.idbStorage.setItem('remove-1', '{"v":1}')
    await storage.flushPersistedWrites()
    window.localStorage.setItem('remove-1:fallback', '1')
    window.localStorage.setItem('remove-1', '{"v":1}')
    await storage.idbStorage.removeItem('remove-1')
    expect(window.localStorage.getItem('remove-1')).toBeNull()
    expect(window.localStorage.getItem('remove-1:fallback')).toBeNull()
    await expect(readRawIDB('remove-1')).resolves.toBeUndefined()
  })

  it('never promotes a stale localStorage copy over IndexedDB when localStorage throws QuotaExceededError', async () => {
    await storage.idbStorage.setItem('quota-1', '{"v":"fresh-in-idb"}')
    await storage.flushPersistedWrites()
    // Seed an older copy in localStorage as if left over from earlier.
    window.localStorage.setItem('quota-1', '{"v":"stale-old"}')

    await storage.idbStorage.setItem('quota-1', '{"v":"very-large-pending"}')
    const setSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation((key) => {
      if (key === 'quota-1') throw new DOMException('Quota exceeded', 'QuotaExceededError')
    })
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' })
    document.dispatchEvent(new Event('visibilitychange'))
    setSpy.mockRestore()

    expect(window.localStorage.getItem('quota-1:fallback')).toBeNull()
    expect(window.localStorage.getItem('quota-1')).toBeNull()
    await storage.flushPersistedWrites()
    await expect(storage.idbStorage.getItem('quota-1')).resolves.toBe('{"v":"very-large-pending"}')
  })
})

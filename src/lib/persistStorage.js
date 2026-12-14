import { openDB } from 'idb'

const DB_NAME = 'blank-editor'
const STORE_NAME = 'kv'
const DB_VERSION = 1
const CHANNEL_NAME = 'blank-editor-sync'
const WRITE_DEBOUNCE_MS = 100

let dbPromise = null
let channel = null
const listeners = new Set()
const pendingWrites = new Map()
let flushTimer = null
let flushPromise = null

function getDB() {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME)
      },
    }).catch((err) => {
      dbPromise = null
      throw err
    })
  }
  return dbPromise
}

function legacyGet(name) {
  try {
    return window.localStorage.getItem(name)
  } catch {
    return null
  }
}

function legacySet(name, value) {
  try {
    window.localStorage.setItem(name, value)
  } catch {
    // storage unavailable or full; nothing else to do
  }
}

function legacyRemove(name) {
  try {
    window.localStorage.removeItem(name)
  } catch {
    // ignore
  }
}

function getChannel() {
  if (channel || typeof BroadcastChannel === 'undefined') return channel
  channel = new BroadcastChannel(CHANNEL_NAME)
  channel.onmessage = (event) => {
    if (!event.data || event.data.type !== 'persisted-state-written') return
    for (const listener of listeners) {
      try {
        listener()
      } catch (err) {
        console.warn('[storage] tab sync listener failed', err)
      }
    }
  }
  return channel
}

/** Notify when another tab writes the persisted store (used to rehydrate). */
export function subscribeToExternalWrites(listener) {
  listeners.add(listener)
  getChannel()
  return () => listeners.delete(listener)
}

function announceWrite(name) {
  try {
    getChannel()?.postMessage({ type: 'persisted-state-written', name })
  } catch {
    // BroadcastChannel can throw in private/unsupported contexts
  }
}

async function flushPendingWrites() {
  flushTimer = null
  if (pendingWrites.size === 0) return
  const entries = Array.from(pendingWrites.entries())
  pendingWrites.clear()

  let db
  try {
    db = await getDB()
  } catch {
    for (const [name, value] of entries) legacySet(name, value)
    return
  }

  try {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    for (const [name, value] of entries) {
      tx.store.put(value, name)
      legacyRemove(name)
    }
    await tx.done
    for (const [name] of entries) announceWrite(name)
  } catch {
    for (const [name, value] of entries) legacySet(name, value)
  }
}

export function flushPersistedWrites() {
  if (flushTimer) {
    clearTimeout(flushTimer)
    flushTimer = null
  }
  flushPromise = flushPendingWrites()
  return flushPromise
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    void flushPersistedWrites()
  })
}

/**
 * Zustand persist storage backed by IndexedDB (blank.page-style document store).
 * Writes are coalesced (100ms) so fast typing does not hammer IndexedDB or spam
 * other tabs. The legacy localStorage entry is migrated on first read and
 * removed after the first successful IndexedDB write. Falls back to
 * localStorage when IndexedDB is unavailable (private mode, tests, locked-down
 * browsers).
 */
export const idbStorage = {
  async getItem(name) {
    if (pendingWrites.has(name)) return pendingWrites.get(name)
    if (flushPromise) await flushPromise
    try {
      const db = await getDB()
      const value = await db.get(STORE_NAME, name)
      if (value != null) return value
      const legacy = legacyGet(name)
      if (legacy != null) {
        await db.put(STORE_NAME, legacy, name)
        legacyRemove(name)
        return legacy
      }
      return null
    } catch (err) {
      console.warn('[storage] IndexedDB unavailable, using localStorage fallback', err)
      return legacyGet(name)
    }
  },

  setItem(name, value) {
    pendingWrites.set(name, value)
    if (flushTimer) clearTimeout(flushTimer)
    flushTimer = setTimeout(() => {
      flushTimer = null
      flushPromise = flushPendingWrites()
    }, WRITE_DEBOUNCE_MS)
    return Promise.resolve()
  },

  async removeItem(name) {
    pendingWrites.delete(name)
    try {
      const db = await getDB()
      await db.delete(STORE_NAME, name)
      legacyRemove(name)
      announceWrite(name)
    } catch {
      legacyRemove(name)
    }
  },
}

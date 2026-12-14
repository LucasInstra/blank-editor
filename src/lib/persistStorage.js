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
const inFlightWrites = new Map()
let flushTimer = null
let flushPromise = null
let initialReadDone = false
let ignorePendingOnce = false
let suppressAnnounceOnce = false

const fallbackKey = (name) => `${name}:fallback`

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

/** Skip the next broadcast (used after merging a remote update to avoid loops). */
export function suppressNextWriteAnnounce() {
  suppressAnnounceOnce = true
}

/** Read the persisted value even if this tab has unsent local writes. */
export function ignorePendingForNextRead() {
  ignorePendingOnce = true
}

/**
 * createJSONStorage parses the returned string with JSON.parse and turns a
 * parse error into a rejected hydration. Validate here so corrupt values are
 * dropped with a warning instead of leaving the app stuck on "Loading…".
 */
function validStored(raw, name) {
  if (raw == null) return null
  if (typeof raw !== 'string') return raw
  try {
    JSON.parse(raw)
    return raw
  } catch (err) {
    console.warn(`[storage] dropping corrupt persisted value for "${name}"`, err)
    return null
  }
}

function writeFallback(entries) {
  const merged = new Map(entries)
  // Pending writes are newer than the batch that just failed.
  for (const [name, value] of pendingWrites.entries()) merged.set(name, value)
  for (const [name, value] of merged.entries()) {
    legacySet(name, value)
    legacySet(fallbackKey(name), '1')
  }
  const suppress = suppressAnnounceOnce
  suppressAnnounceOnce = false
  if (!suppress) {
    for (const name of merged.keys()) announceWrite(name)
  }
}

async function flushPendingWrites() {
  flushTimer = null
  if (pendingWrites.size === 0) return
  const entries = Array.from(pendingWrites.entries())
  pendingWrites.clear()
  for (const [name, value] of entries) inFlightWrites.set(name, value)

  let db
  try {
    db = await getDB()
  } catch (err) {
    for (const [name, value] of entries) {
      if (inFlightWrites.get(name) === value) inFlightWrites.delete(name)
    }
    console.warn('[storage] IndexedDB unavailable, keeping localStorage fallback', err)
    writeFallback(entries)
    return
  }

  try {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    for (const [name, value] of entries) tx.store.put(value, name)
    await tx.done
    for (const [name, value] of entries) {
      if (inFlightWrites.get(name) === value) inFlightWrites.delete(name)
      // A newer edit is pending or in another flush: leave its fallback copy alone.
      if (pendingWrites.has(name) || inFlightWrites.has(name)) continue
      const fallbackValue = legacyGet(fallbackKey(name)) === '1' ? legacyGet(name) : null
      if (fallbackValue != null && fallbackValue !== value) continue
      legacyRemove(name)
      legacyRemove(fallbackKey(name))
    }
    const suppress = suppressAnnounceOnce
    suppressAnnounceOnce = false
    if (!suppress) {
      for (const [name] of entries) announceWrite(name)
    }
  } catch (err) {
    for (const [name, value] of entries) {
      if (inFlightWrites.get(name) === value) inFlightWrites.delete(name)
    }
    console.warn('[storage] IndexedDB write failed, keeping localStorage fallback', err)
    writeFallback(entries)
  }
}

export function flushPersistedWrites() {
  if (flushTimer) {
    clearTimeout(flushTimer)
    flushTimer = null
  }
  const run = () => flushPendingWrites()
  flushPromise = flushPromise ? flushPromise.then(run, run) : run()
  return flushPromise
}

/**
 * Copy pending and in-flight writes synchronously to localStorage before the
 * page goes away. IndexedDB transactions started during unload are not
 * guaranteed to commit, so the fallback copy (marked with ":fallback") is what
 * getItem reads next time. Pending writes win over older in-flight batches.
 */
function preservePendingForUnload() {
  if (pendingWrites.size === 0 && inFlightWrites.size === 0) return
  const merged = new Map(inFlightWrites)
  for (const [name, value] of pendingWrites.entries()) merged.set(name, value)
  for (const [name, value] of merged.entries()) {
    legacySet(name, value)
    legacySet(fallbackKey(name), '1')
  }
}

function handleLifecycleFlush() {
  preservePendingForUnload()
  void flushPersistedWrites()
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', handleLifecycleFlush)
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') handleLifecycleFlush()
    })
  }
}

function scheduleFlush() {
  if (flushTimer) clearTimeout(flushTimer)
  flushTimer = setTimeout(() => {
    flushTimer = null
    flushPersistedWrites()
  }, WRITE_DEBOUNCE_MS)
}

async function readStored(name, skipLocalWait) {
  // Emergency/fallback copy wins over possibly stale IndexedDB data.
  if (legacyGet(fallbackKey(name)) === '1') {
    const fallback = validStored(legacyGet(name), name)
    if (fallback != null) {
      try {
        const db = await getDB()
        await db.put(STORE_NAME, fallback, name)
        if (!pendingWrites.has(name)) {
          legacyRemove(name)
          legacyRemove(fallbackKey(name))
        }
      } catch {
        // Keep using the localStorage fallback while IndexedDB is unavailable.
      }
      return fallback
    }
    legacyRemove(name)
    legacyRemove(fallbackKey(name))
  }

  if (!skipLocalWait && flushPromise) {
    try {
      await flushPromise
    } catch {
      // handled inside flushPendingWrites
    }
  }

  try {
    const db = await getDB()
    const value = await db.get(STORE_NAME, name)
    if (value != null) {
      const valid = validStored(value, name)
      if (valid != null) return valid
      try {
        await db.delete(STORE_NAME, name)
      } catch {
        // ignore delete failures
      }
      return null
    }
    const legacy = legacyGet(name)
    if (legacy != null) {
      legacyRemove(name)
      const valid = validStored(legacy, name)
      if (valid == null) return null
      try {
        await db.put(STORE_NAME, valid, name)
      } catch {
        legacySet(name, valid)
        legacySet(fallbackKey(name), '1')
      }
      return valid
    }
    return null
  } catch (err) {
    console.warn('[storage] IndexedDB unavailable, using localStorage fallback', err)
    return validStored(legacyGet(name), name)
  }
}

/**
 * Zustand persist storage backed by IndexedDB (blank.page-style document store).
 * Writes are coalesced (100ms) so fast typing does not hammer IndexedDB or spam
 * other tabs. A legacy localStorage entry is migrated on first read. Whenever
 * IndexedDB fails or the tab unloads, a newer localStorage copy marked as
 * fallback takes precedence on the next read and is promoted back to IndexedDB.
 */
export const idbStorage = {
  async getItem(name) {
    const skipLocal = ignorePendingOnce
    ignorePendingOnce = false
    if (!skipLocal && pendingWrites.has(name)) return pendingWrites.get(name)
    let result = null
    try {
      result = await readStored(name, skipLocal)
    } catch (err) {
      console.warn('[storage] IndexedDB read failed, using localStorage fallback', err)
      result = validStored(legacyGet(name), name)
    } finally {
      // Writes made before the first read settles are buffered and flushed now.
      initialReadDone = true
      if (pendingWrites.size > 0) scheduleFlush()
    }
    return result
  },

  setItem(name, value) {
    pendingWrites.set(name, value)
    // Never write before the initial read settles, otherwise the default state
    // could overwrite the stored library while hydration is still running.
    if (initialReadDone) scheduleFlush()
    return Promise.resolve()
  },

  async removeItem(name) {
    pendingWrites.delete(name)
    try {
      const db = await getDB()
      await db.delete(STORE_NAME, name)
      legacyRemove(name)
      legacyRemove(fallbackKey(name))
      announceWrite(name)
    } catch {
      legacyRemove(name)
      legacyRemove(fallbackKey(name))
    }
  },
}

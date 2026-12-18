import { deletedMapToList } from '../../shared/libraryMerge.js'
import { useStore } from '../store/useStore'
import {
  CloudApiError,
  getMe,
  logout as apiLogout,
  syncLibrary,
} from './cloudApi'

const SYNC_DEBOUNCE_MS = 1800
const SYNC_INTERVAL_MS = 60000

let initialized = false
let unsubscribeStore = null
let debounceTimer = null
let intervalTimer = null
let onlineHandler = null
let visibilityHandler = null
let syncInFlight = null
let lastSyncedSignature = null
let lastSyncedUserId = null
let failedAttempts = 0

function cleanPageForCloud(page) {
  return {
    id: page.id,
    title: page.title || '',
    content: page.content || '',
    updatedAt: page.updatedAt || 0,
    modifiedAt: page.modifiedAt || page.updatedAt || 0,
    createdAt: page.createdAt ?? null,
    pinnedAt: page.pinnedAt ?? null,
    isCustomTitle: Boolean(page.isCustomTitle),
    goalType: page.goalType ?? null,
    goalValue: page.goalValue ?? null,
  }
}

function librarySnapshot(state) {
  return {
    pages: state.pages.map(cleanPageForCloud),
    deleted: deletedMapToList(state.deletedPages),
  }
}

function signatureOf(snapshot) {
  return JSON.stringify(snapshot)
}

function scheduleSync(delay = SYNC_DEBOUNCE_MS) {
  if (debounceTimer) clearTimeout(debounceTimer)
  debounceTimer = setTimeout(() => {
    debounceTimer = null
    void syncNow()
  }, delay)
}

function handleStoreChange(state, previous) {
  if (!state.accountUser) return
  if (state.pages === previous.pages && state.deletedPages === previous.deletedPages) return
  scheduleSync()
}

function cleanAuthParams() {
  if (typeof window === 'undefined') return null
  const url = new URL(window.location.href)
  const signedIn = url.searchParams.has('signed_in')
  const authError = url.searchParams.get('auth_error')
  if (!signedIn && !authError) return null
  url.searchParams.delete('signed_in')
  url.searchParams.delete('auth_error')
  window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`)
  return { signedIn, authError }
}

export async function probeCloud() {
  const authNotice = cleanAuthParams()
  try {
    const data = await getMe()
    const store = useStore.getState()
    store.setCloudMeta({
      available: true,
      authEnabled: Boolean(data.authEnabled),
      authMethods: data.authMethods,
    })
    store.setAccountUser(data.user || null)
    if (data.user) {
      if (lastSyncedUserId !== data.user.id) {
        lastSyncedUserId = data.user.id
        lastSyncedSignature = null
      }
      scheduleSync(0)
    } else {
      lastSyncedUserId = null
      lastSyncedSignature = null
      if (authNotice?.authError) {
        store.setSyncStatus('error', 'Sign-in failed. Please try again.')
      }
    }
    return data
  } catch {
    const store = useStore.getState()
    store.setCloudMeta({ available: false, authEnabled: false })
    store.setAccountUser(null)
    return null
  }
}

export async function syncNow({ force = false } = {}) {
  const state = useStore.getState()
  if (!state.accountUser || !state.cloudAvailable) return { ok: false, skipped: true }
  if (syncInFlight) return syncInFlight

  const snapshot = librarySnapshot(state)
  const signature = signatureOf(snapshot)
  if (!force && signature === lastSyncedSignature) return { ok: true, skipped: true }

  const requestUserId = state.accountUser.id
  state.setSyncStatus('syncing')

  syncInFlight = (async () => {
    try {
      const data = await syncLibrary(snapshot)
      const live = useStore.getState()
      if (!live.accountUser || live.accountUser.id !== requestUserId) {
        // A different account signed in while this request was in flight; its own
        // syncNow() was coalesced into this one, so it still needs a push.
        if (live.accountUser) {
          lastSyncedSignature = null
          scheduleSync(0)
        }
        return { ok: false }
      }
      live.applyCloudSync({ pages: data.pages || [], deleted: data.deleted || [] })
      const afterSignature = signatureOf(librarySnapshot(useStore.getState()))
      lastSyncedSignature = afterSignature
      failedAttempts = 0
      useStore.getState().setSyncStatus('synced')
      // Local edits made while the request was in flight still need a push.
      if (afterSignature !== signature) scheduleSync(1200)
      return { ok: true }
    } catch (err) {
      const live = useStore.getState()
      if (err instanceof CloudApiError && err.status === 401) {
        lastSyncedUserId = null
        lastSyncedSignature = null
        failedAttempts = 0
        live.setAccountUser(null)
        return { ok: false, error: err }
      }
      const offline =
        (typeof navigator !== 'undefined' && navigator.onLine === false) ||
        (err instanceof CloudApiError && err.status === 0)
      live.setSyncStatus(offline ? 'offline' : 'error', err?.message || 'Sync failed')
      // Retry with exponential backoff (5s, 10s, ... capped at the 60s poll interval).
      failedAttempts += 1
      scheduleSync(Math.min(SYNC_INTERVAL_MS, 5000 * 2 ** (failedAttempts - 1)))
      return { ok: false, error: err }
    } finally {
      syncInFlight = null
    }
  })()

  return syncInFlight
}

export async function signOut() {
  await apiLogout()
  if (debounceTimer) clearTimeout(debounceTimer)
  debounceTimer = null
  failedAttempts = 0
  lastSyncedUserId = null
  lastSyncedSignature = null
  const store = useStore.getState()
  store.setAccountUser(null)
  store.setSyncStatus('idle')
}

export function initCloudSync() {
  if (initialized) return () => {}
  initialized = true
  unsubscribeStore = useStore.subscribe(handleStoreChange)
  onlineHandler = () => {
    const state = useStore.getState()
    if (state.accountUser) {
      state.setSyncStatus('idle')
      void syncNow({ force: true })
    }
  }
  visibilityHandler = () => {
    if (document.visibilityState === 'visible' && useStore.getState().accountUser) {
      void syncNow()
    }
  }
  window.addEventListener('online', onlineHandler)
  document.addEventListener('visibilitychange', visibilityHandler)
  intervalTimer = setInterval(() => {
    if (document.visibilityState === 'visible' && useStore.getState().accountUser) {
      void syncNow()
    }
  }, SYNC_INTERVAL_MS)
  void probeCloud()

  return () => {
    initialized = false
    if (debounceTimer) clearTimeout(debounceTimer)
    debounceTimer = null
    unsubscribeStore?.()
    unsubscribeStore = null
    window.removeEventListener('online', onlineHandler)
    document.removeEventListener('visibilitychange', visibilityHandler)
    clearInterval(intervalTimer)
  }
}

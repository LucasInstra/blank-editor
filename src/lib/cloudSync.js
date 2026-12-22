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
const VISIBILITY_PULL_COOLDOWN_MS = 10000

let initialized = false
let unsubscribeStore = null
let debounceTimer = null
let intervalTimer = null
let onlineHandler = null
let visibilityHandler = null
let syncInFlight = null
let lastSyncedSignature = null
let lastSyncedUserId = null
let lastPullAt = 0
let failedAttempts = 0
let applyingRemoteSync = false
let authEpoch = 0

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

function scheduleSync(delay = SYNC_DEBOUNCE_MS, { force = false } = {}) {
  if (debounceTimer) clearTimeout(debounceTimer)
  debounceTimer = setTimeout(() => {
    debounceTimer = null
    void syncNow({ force })
  }, delay)
}

function handleStoreChange(state, previous) {
  if (applyingRemoteSync || !state.accountUser || !state.cloudAvailable) return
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
  const epoch = authEpoch
  const authNotice = cleanAuthParams()
  try {
    const data = await getMe()
    if (epoch !== authEpoch) return null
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
      scheduleSync(0, { force: true })
    } else {
      lastSyncedUserId = null
      lastSyncedSignature = null
      if (authNotice?.authError && authNotice.authError !== 'cancelled') {
        store.setSyncStatus('error', 'Sign-in failed. Please try again.')
      }
    }
    return data
  } catch {
    if (epoch !== authEpoch) return null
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
          scheduleSync(0, { force: true })
        }
        return { ok: false }
      }
      const liveBeforeApplySignature = signatureOf(librarySnapshot(live))
      const localEditedInFlight = liveBeforeApplySignature !== signature
      applyingRemoteSync = true
      try {
        live.applyCloudSync({ pages: data.pages || [], deleted: data.deleted || [] })
      } finally {
        applyingRemoteSync = false
      }
      lastPullAt = Date.now()
      const afterSignature = signatureOf(librarySnapshot(useStore.getState()))
      failedAttempts = 0
      useStore.getState().setSyncStatus('synced')
      if (localEditedInFlight) {
        // Local edits made while the request was in flight still need a push.
        lastSyncedSignature = null
        scheduleSync(1200)
      } else {
        lastSyncedSignature = afterSignature
      }
      return { ok: true }
    } catch (err) {
      const live = useStore.getState()
      if (!live.accountUser || live.accountUser.id !== requestUserId) {
        if (live.accountUser) {
          lastSyncedSignature = null
          scheduleSync(0, { force: true })
        }
        return { ok: false, error: err }
      }
      if (err instanceof CloudApiError && err.status === 401) {
        lastSyncedUserId = null
        lastSyncedSignature = null
        failedAttempts = 0
        live.setAccountUser(null)
        return { ok: false, error: err }
      }
      const browserOffline = typeof navigator !== 'undefined' && navigator.onLine === false
      const offline = browserOffline || (err instanceof CloudApiError && err.status === 0)
      live.setSyncStatus(offline ? 'offline' : 'error', err?.message || 'Sync failed')
      // Retry with exponential backoff when the browser is online and tab is visible.
      // When offline or hidden, onlineHandler / visibilityHandler resumes sync.
      const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden'
      if (!browserOffline && !hidden) {
        failedAttempts += 1
        scheduleSync(Math.min(SYNC_INTERVAL_MS, 5000 * 2 ** (failedAttempts - 1)), {
          force: true,
        })
      }
      return { ok: false, error: err }
    } finally {
      syncInFlight = null
    }
  })()

  return syncInFlight
}

export async function signOut() {
  authEpoch += 1
  if (debounceTimer) clearTimeout(debounceTimer)
  debounceTimer = null
  try {
    await apiLogout()
  } finally {
    failedAttempts = 0
    lastSyncedUserId = null
    lastSyncedSignature = null
    const store = useStore.getState()
    store.setAccountUser(null)
    store.setSyncStatus('idle')
  }
}

export function initCloudSync() {
  if (initialized || typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {}
  }
  initialized = true
  unsubscribeStore = useStore.subscribe(handleStoreChange)
  onlineHandler = () => {
    const state = useStore.getState()
    if (!state.cloudAvailable) {
      void probeCloud()
      return
    }
    if (state.accountUser) {
      failedAttempts = 0
      state.setSyncStatus('idle')
      void syncNow({ force: true })
    }
  }
  visibilityHandler = () => {
    if (document.visibilityState !== 'visible') return
    const state = useStore.getState()
    if (!state.accountUser || !state.cloudAvailable) return
    if (Date.now() - lastPullAt < VISIBILITY_PULL_COOLDOWN_MS && state.syncStatus === 'synced') {
      return
    }
    void syncNow({ force: true })
  }
  window.addEventListener('online', onlineHandler)
  document.addEventListener('visibilitychange', visibilityHandler)
  intervalTimer = setInterval(() => {
    if (document.visibilityState === 'visible' && useStore.getState().accountUser) {
      void syncNow({ force: true })
    }
  }, SYNC_INTERVAL_MS)
  void probeCloud()

  return () => {
    initialized = false
    if (debounceTimer) clearTimeout(debounceTimer)
    debounceTimer = null
    unsubscribeStore?.()
    unsubscribeStore = null
    if (onlineHandler) window.removeEventListener('online', onlineHandler)
    onlineHandler = null
    if (visibilityHandler) document.removeEventListener('visibilitychange', visibilityHandler)
    visibilityHandler = null
    if (intervalTimer) clearInterval(intervalTimer)
    intervalTimer = null
    failedAttempts = 0
    lastSyncedSignature = null
    lastSyncedUserId = null
    lastPullAt = 0
  }
}

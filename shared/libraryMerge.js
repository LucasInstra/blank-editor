// Shared by the browser store and the Cloudflare Worker so both sides resolve
// conflicts with exactly the same rules.

/** Effective edit timestamp for a page (metadata edits use modifiedAt). */
export function pageTimestamp(page) {
  const modified = Number(page?.modifiedAt)
  if (Number.isFinite(modified) && modified > 0) return modified
  const updated = Number(page?.updatedAt)
  return Number.isFinite(updated) && updated > 0 ? updated : 0
}

/** Convert a deleted map ({ id: deletedAt }) to a plain timestamp map. */
export function toDeletedMap(value) {
  if (!value) return {}
  if (Array.isArray(value)) {
    const result = {}
    for (const item of value) {
      if (!item || typeof item.id !== 'string') continue
      const ts = Number(item.deletedAt)
      if (Number.isFinite(ts) && ts > 0) result[item.id] = ts
    }
    return result
  }
  if (typeof value !== 'object') return {}
  const result = {}
  for (const [id, rawTs] of Object.entries(value)) {
    const ts = Number(rawTs)
    if (Number.isFinite(ts) && ts > 0) result[id] = ts
  }
  return result
}

/**
 * Merge two library snapshots.
 * - Newest timestamp wins per page, considering both active pages and tombstones.
 * - On equal page timestamps the remote copy wins (cross-tab behavior); an active
 *   page wins a tie against a tombstone so a recreate is not lost.
 * - Local page order is preserved, then remote-only pages are appended.
 */
export function mergeLibraries({
  localPages = [],
  localDeleted = {},
  remotePages = [],
  remoteDeleted = {},
}) {
  const tombstones = { ...toDeletedMap(localDeleted) }
  for (const [id, ts] of Object.entries(toDeletedMap(remoteDeleted))) {
    if (!tombstones[id] || ts > tombstones[id]) tombstones[id] = ts
  }

  const byId = new Map()
  const order = []
  for (const page of localPages) {
    if (!page || typeof page.id !== 'string') continue
    if (!byId.has(page.id)) order.push(page.id)
    byId.set(page.id, page)
  }
  const remoteOnly = []
  const seenRemote = new Set()
  for (const page of remotePages) {
    if (!page || typeof page.id !== 'string') continue
    const existing = byId.get(page.id)
    if (!existing) {
      if (!seenRemote.has(page.id)) {
        seenRemote.add(page.id)
        remoteOnly.push(page)
      }
      continue
    }
    if (pageTimestamp(page) >= pageTimestamp(existing)) {
      byId.set(page.id, page)
    }
  }

  const pages = []
  for (const id of order) {
    const page = byId.get(id)
    const deletedAt = tombstones[id]
    if (deletedAt != null && deletedAt > pageTimestamp(page)) continue
    if (deletedAt != null) delete tombstones[id]
    pages.push(page)
  }
  for (const page of remoteOnly) {
    const deletedAt = tombstones[page.id]
    if (deletedAt != null && deletedAt > pageTimestamp(page)) continue
    if (deletedAt != null) delete tombstones[page.id]
    pages.push(page)
  }

  return { pages, deletedPages: tombstones }
}

/** Serialize a deleted map for API responses. */
export function deletedMapToList(deletedPages) {
  return Object.entries(toDeletedMap(deletedPages))
    .map(([id, deletedAt]) => ({ id, deletedAt }))
    .sort((a, b) => b.deletedAt - a.deletedAt)
}

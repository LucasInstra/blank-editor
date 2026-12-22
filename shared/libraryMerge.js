// Shared by the browser store and the Cloudflare Worker so both sides resolve
// conflicts with exactly the same rules.

/** Effective edit timestamp for a page (metadata edits use modifiedAt). */
export function pageTimestamp(page) {
  const modified = Number(page?.modifiedAt)
  const updated = Number(page?.updatedAt)
  const modValid = Number.isFinite(modified) && modified > 0 ? modified : 0
  const updValid = Number.isFinite(updated) && updated > 0 ? updated : 0
  return Math.max(modValid, updValid)
}

/** Copy a Map<string, number> into a plain object safely (even for keys like "__proto__"). */
function mapToPlainObject(map) {
  const out = {}
  for (const [id, ts] of map.entries()) {
    Object.defineProperty(out, id, {
      value: ts,
      enumerable: true,
      writable: true,
      configurable: true,
    })
  }
  return out
}

function toDeletedEntriesMap(value) {
  const result = new Map()
  if (!value) return result
  if (Array.isArray(value)) {
    for (const item of value) {
      if (!item || typeof item.id !== 'string' || !item.id) continue
      const ts = Number(item.deletedAt)
      if (!Number.isFinite(ts) || ts <= 0) continue
      const prev = result.get(item.id)
      if (prev == null || ts > prev) result.set(item.id, ts)
    }
    return result
  }
  if (typeof value !== 'object') return result
  for (const [id, rawTs] of Object.entries(value)) {
    if (!id) continue
    const ts = Number(rawTs)
    if (!Number.isFinite(ts) || ts <= 0) continue
    const prev = result.get(id)
    if (prev == null || ts > prev) result.set(id, ts)
  }
  return result
}

/** Convert a deleted map ({ id: deletedAt }) or list to a plain timestamp map. */
export function toDeletedMap(value) {
  return mapToPlainObject(toDeletedEntriesMap(value))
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
  const tombstones = toDeletedEntriesMap(localDeleted)
  for (const [id, ts] of toDeletedEntriesMap(remoteDeleted).entries()) {
    const prev = tombstones.get(id)
    if (prev == null || ts > prev) tombstones.set(id, ts)
  }

  const byId = new Map()
  const order = []
  for (const page of localPages) {
    if (!page || typeof page.id !== 'string' || !page.id) continue
    const existing = byId.get(page.id)
    if (!existing) {
      order.push(page.id)
      byId.set(page.id, page)
    } else if (pageTimestamp(page) >= pageTimestamp(existing)) {
      byId.set(page.id, page)
    }
  }

  const remoteOnly = new Map()
  const remoteOrder = []
  for (const page of remotePages) {
    if (!page || typeof page.id !== 'string' || !page.id) continue
    const existing = byId.get(page.id)
    if (!existing) {
      const prevRemote = remoteOnly.get(page.id)
      if (!prevRemote) {
        remoteOrder.push(page.id)
        remoteOnly.set(page.id, page)
      } else if (pageTimestamp(page) >= pageTimestamp(prevRemote)) {
        remoteOnly.set(page.id, page)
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
    const deletedAt = tombstones.get(id)
    if (deletedAt != null && deletedAt > pageTimestamp(page)) continue
    if (deletedAt != null) tombstones.delete(id)
    pages.push(page)
  }
  for (const id of remoteOrder) {
    const page = remoteOnly.get(id)
    const deletedAt = tombstones.get(id)
    if (deletedAt != null && deletedAt > pageTimestamp(page)) continue
    if (deletedAt != null) tombstones.delete(id)
    pages.push(page)
  }

  return { pages, deletedPages: mapToPlainObject(tombstones) }
}

/** Serialize a deleted map for API responses. */
export function deletedMapToList(deletedPages) {
  return Array.from(toDeletedEntriesMap(deletedPages).entries())
    .map(([id, deletedAt]) => ({ id, deletedAt }))
    .sort((a, b) => b.deletedAt - a.deletedAt)
}

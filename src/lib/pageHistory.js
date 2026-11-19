import { nanoid } from 'nanoid'

export const MAX_SNAPSHOTS_PER_PAGE = 20
export const SNAPSHOT_IDLE_MS = 2 * 60 * 1000
export const LARGE_EDIT_CHARS = 500

export function createSnapshot(content, { source = 'auto', label = '' } = {}) {
  return {
    id: nanoid(8),
    content: content || '',
    createdAt: Date.now(),
    source,
    label: label || (source === 'manual' ? 'Saved version' : 'Auto save'),
  }
}

export function trimSnapshots(list, max = MAX_SNAPSHOTS_PER_PAGE) {
  return (list || []).slice(0, max)
}

export function formatSnapshotTime(ts) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(ts))
  } catch {
    return new Date(ts).toLocaleString()
  }
}

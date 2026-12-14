import { nanoid } from 'nanoid'
import { getTextStats } from './wordStats.js'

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

export function formatSnapshotClock(ts) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(ts))
  } catch {
    return new Date(ts).toLocaleTimeString()
  }
}

export function formatRelativeUpdated(ts, now = Date.now()) {
  if (!ts) return ''
  const seconds = Math.max(0, Math.floor((now - ts) / 1000))
  if (seconds < 60) return 'just now'
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`
  return `${Math.floor(seconds / 86400)}d ago`
}

export function sameDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

export function dayLabel(ts, now = Date.now()) {
  const date = new Date(ts)
  const today = new Date(now)
  if (sameDay(date, today)) return 'Today'
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)
  if (sameDay(date, yesterday)) return 'Yesterday'
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      ...(date.getFullYear() !== today.getFullYear() ? { year: 'numeric' } : {}),
    }).format(date)
  } catch {
    return date.toLocaleDateString()
  }
}

export function formatWordChange(delta) {
  if (!delta) return 'No change in words'
  const abs = Math.abs(delta)
  return `${delta > 0 ? '+' : '−'}${abs.toLocaleString()} ${abs === 1 ? 'word' : 'words'}`
}

/** Component-facing helper that anchors day labels to the current time. */
export function buildHistoryGroups(snapshots) {
  return groupSnapshotsByDay(snapshots, Date.now())
}

/**
 * Snapshots are stored newest-first. Each snapshot's word change compares it
 * with the next older snapshot (or an empty page for the oldest one).
 */
export function groupSnapshotsByDay(snapshots, now = Date.now()) {
  const list = [...(snapshots || [])].sort((a, b) => b.createdAt - a.createdAt)
  const groups = []
  for (let i = 0; i < list.length; i += 1) {
    const snap = list[i]
    const older = list[i + 1]
    const newerWords = getTextStats(snap.content).wordCount
    const olderWords = older ? getTextStats(older.content).wordCount : 0
    const row = {
      ...snap,
      wordChange: newerWords - olderWords,
    }
    const label = dayLabel(snap.createdAt, now)
    const last = groups[groups.length - 1]
    if (last && last.label === label) last.rows.push(row)
    else groups.push({ key: `${label}-${groups.length}`, label, rows: [row] })
  }
  return groups
}

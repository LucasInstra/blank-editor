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

/**
 * Cap snapshots while preserving user-created manual snapshots whenever
 * auto-saves would otherwise evict them.
 */
export function trimSnapshots(list, max = MAX_SNAPSHOTS_PER_PAGE) {
  const items = list || []
  if (items.length <= max) return items.slice()
  const kept = items.slice()
  // Evict oldest auto snapshots first.
  for (let i = kept.length - 1; i >= 0 && kept.length > max; i -= 1) {
    if (kept[i]?.source !== 'manual') kept.splice(i, 1)
  }
  return kept.slice(0, max)
}

function validDate(ts) {
  if (!Number.isFinite(Number(ts))) return null
  const date = new Date(Number(ts))
  return Number.isNaN(date.getTime()) ? null : date
}

export function formatSnapshotTime(ts, language = undefined) {
  const date = validDate(ts)
  if (!date) return ''
  try {
    return new Intl.DateTimeFormat(language || undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(date)
  } catch {
    return date.toLocaleString()
  }
}

export function formatSnapshotClock(ts, language = undefined) {
  const date = validDate(ts)
  if (!date) return ''
  try {
    return new Intl.DateTimeFormat(language || undefined, {
      hour: 'numeric',
      minute: '2-digit',
    }).format(date)
  } catch {
    return date.toLocaleTimeString()
  }
}

export function formatRelativeUpdated(ts, now = Date.now(), language = 'en') {
  if (!ts || !Number.isFinite(Number(ts))) return ''
  const isPt = language === 'pt-BR'
  const seconds = Math.max(0, Math.floor((now - Number(ts)) / 1000))
  if (seconds < 60) return isPt ? 'agora mesmo' : 'just now'
  if (seconds < 3600) {
    const mins = Math.floor(seconds / 60)
    return isPt ? `há ${mins} min` : `${mins}m ago`
  }
  if (seconds < 86400) {
    const hrs = Math.floor(seconds / 3600)
    return isPt ? `há ${hrs}h` : `${hrs}h ago`
  }
  const days = Math.floor(seconds / 86400)
  return isPt ? `há ${days}d` : `${days}d ago`
}

export function sameDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

export function dayLabel(ts, now = Date.now(), language = 'en') {
  const date = validDate(ts)
  const today = validDate(now)
  if (!date || !today) return ''
  const isPt = language === 'pt-BR'
  if (sameDay(date, today)) return isPt ? 'Hoje' : 'Today'
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)
  if (sameDay(date, yesterday)) return isPt ? 'Ontem' : 'Yesterday'
  try {
    return new Intl.DateTimeFormat(language || undefined, {
      month: 'short',
      day: 'numeric',
      ...(date.getFullYear() !== today.getFullYear() ? { year: 'numeric' } : {}),
    }).format(date)
  } catch {
    return date.toLocaleDateString()
  }
}

export function formatWordChange(delta, language = 'en') {
  const isPt = language === 'pt-BR'
  if (!delta) return isPt ? 'Sem alteração de palavras' : 'No change in words'
  const abs = Math.abs(delta)
  const unit = isPt ? (abs === 1 ? 'palavra' : 'palavras') : abs === 1 ? 'word' : 'words'
  return `${delta > 0 ? '+' : '−'}${abs.toLocaleString(language === 'pt-BR' ? 'pt-BR' : undefined)} ${unit}`
}

/** Component-facing helper that anchors day labels to the current time. */
export function buildHistoryGroups(snapshots, language = 'en') {
  return groupSnapshotsByDay(snapshots, Date.now(), language)
}

/**
 * Snapshots are stored newest-first. Each snapshot's word change compares it
 * with the next older snapshot (or an empty page for the oldest one).
 */
export function groupSnapshotsByDay(snapshots, now = Date.now(), language = 'en') {
  const list = [...(snapshots || [])].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
  const wordCounts = list.map((snap) => getTextStats(snap.content).wordCount)
  const groups = []
  for (let i = 0; i < list.length; i += 1) {
    const snap = list[i]
    const olderWords = i + 1 < list.length ? wordCounts[i + 1] : 0
    const row = {
      ...snap,
      wordChange: wordCounts[i] - olderWords,
    }
    const label = dayLabel(snap.createdAt, now, language)
    const last = groups[groups.length - 1]
    if (last && last.label === label) last.rows.push(row)
    else groups.push({ key: `${label}-${groups.length}`, label, rows: [row] })
  }
  return groups
}

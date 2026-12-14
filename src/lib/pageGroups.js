const DAY_MS = 86400000

export const DATE_GROUP_LABELS = ['Today', 'Past week', 'Past month', 'Older']

export function startOfDay(ts) {
  const d = new Date(ts)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

export function dateGroupLabel(ts, todayStart) {
  const start = startOfDay(ts)
  const diff = Math.round((todayStart - start) / DAY_MS)
  if (diff <= 0) return 'Today'
  if (diff < 7) return 'Past week'
  if (diff < 30) return 'Past month'
  return 'Older'
}

/** Groups pages (already in display order) into date buckets, dropping empty buckets. */
export function groupPagesByDate(pages, now = Date.now()) {
  const todayStart = startOfDay(now)
  const groups = DATE_GROUP_LABELS.map((label) => ({ label, pages: [] }))
  for (const page of pages || []) {
    const label = dateGroupLabel(page.updatedAt || now, todayStart)
    const group = groups.find((g) => g.label === label)
    if (group) group.pages.push(page)
  }
  return groups.filter((g) => g.pages.length > 0)
}

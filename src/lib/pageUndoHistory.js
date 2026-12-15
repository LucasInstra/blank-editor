const histories = new Map()
const MAX_HISTORY = 100

function getHistory(pageId) {
  let history = histories.get(pageId)
  if (!history) {
    history = { past: [], future: [], typingAt: 0 }
    histories.set(pageId, history)
  }
  return history
}

/**
 * Record the snapshot taken before an edit. Consecutive typing edits within
 * the coalesce delay share the first snapshot so Ctrl+Z undoes a typing burst
 * rather than one character at a time.
 */
export function recordPageHistory(
  pageId,
  snapshot,
  { coalesce = false, delay = 600, now = Date.now() } = {}
) {
  if (!pageId || !snapshot) return
  const history = getHistory(pageId)
  if (coalesce && history.typingAt && now - history.typingAt < delay) {
    history.typingAt = now
    history.future = []
    return
  }
  history.past.push(snapshot)
  if (history.past.length > MAX_HISTORY) history.past.shift()
  history.future = []
  history.typingAt = coalesce ? now : 0
}

export function undoPageHistory(pageId, currentSnapshot) {
  if (!pageId) return null
  const history = getHistory(pageId)
  if (history.past.length === 0) return null
  history.future.push(currentSnapshot)
  history.typingAt = 0
  return history.past.pop()
}

export function redoPageHistory(pageId, currentSnapshot) {
  if (!pageId) return null
  const history = getHistory(pageId)
  if (history.future.length === 0) return null
  history.past.push(currentSnapshot)
  if (history.past.length > MAX_HISTORY) history.past.shift()
  history.typingAt = 0
  return history.future.pop()
}

export function breakPageHistoryGroup(pageId) {
  const history = histories.get(pageId)
  if (history) history.typingAt = 0
}

export function clearPageHistory(pageId) {
  if (pageId) histories.delete(pageId)
}

export function clearAllPageHistory() {
  histories.clear()
}

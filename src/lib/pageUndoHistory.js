const histories = new Map()
const MAX_HISTORY = 100
// Cap total retained undo characters across all pages (~20 MB UTF-16) so large
// embedded base64 images cannot exhaust tab memory across long sessions.
const MAX_TOTAL_CHARS = 10 * 1024 * 1024

function snapshotText(snapshot) {
  if (typeof snapshot?.markdown === 'string') return snapshot.markdown
  if (typeof snapshot?.content === 'string') return snapshot.content
  return null
}

function snapshotSize(snapshot) {
  const text = snapshotText(snapshot)
  return text ? text.length : 0
}

function totalHistoryChars() {
  let total = 0
  for (const history of histories.values()) {
    total += history.bytes
  }
  return total
}

function touchHistory(pageId, history) {
  // Maintain LRU insertion order in the Map.
  histories.delete(pageId)
  histories.set(pageId, history)
}

function getOrCreateHistory(pageId) {
  let history = histories.get(pageId)
  if (!history) {
    history = { past: [], future: [], typingAt: 0, bytes: 0 }
  }
  touchHistory(pageId, history)
  return history
}

function pushStack(history, stack, snapshot) {
  stack.push(snapshot)
  history.bytes += snapshotSize(snapshot)
  while (stack.length > MAX_HISTORY) {
    const dropped = stack.shift()
    history.bytes = Math.max(0, history.bytes - snapshotSize(dropped))
  }
}

function popStack(history, stack) {
  const item = stack.pop()
  if (item) history.bytes = Math.max(0, history.bytes - snapshotSize(item))
  return item
}

function clearFuture(history) {
  for (const item of history.future) {
    history.bytes = Math.max(0, history.bytes - snapshotSize(item))
  }
  history.future = []
}

function enforceBudget(activePageId) {
  let total = totalHistoryChars()
  if (total <= MAX_TOTAL_CHARS) return
  // Evict oldest inactive pages first.
  for (const [id, history] of histories.entries()) {
    if (total <= MAX_TOTAL_CHARS) break
    if (id === activePageId) continue
    total -= history.bytes
    histories.delete(id)
  }
  // If the active page itself exceeds the budget, drop oldest past entries while keeping >= 2.
  const active = histories.get(activePageId)
  if (active) {
    while (total > MAX_TOTAL_CHARS && active.past.length > 2) {
      const dropped = active.past.shift()
      const size = snapshotSize(dropped)
      active.bytes = Math.max(0, active.bytes - size)
      total -= size
    }
  }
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
  const history = getOrCreateHistory(pageId)
  if (
    coalesce &&
    history.typingAt &&
    now >= history.typingAt &&
    now - history.typingAt < delay
  ) {
    history.typingAt = now
    clearFuture(history)
    return
  }
  const top = history.past[history.past.length - 1]
  const nextText = snapshotText(snapshot)
  if (
    top &&
    nextText !== null &&
    snapshotText(top) === nextText &&
    top.caret === snapshot.caret &&
    top.selectionStart === snapshot.selectionStart &&
    top.selectionEnd === snapshot.selectionEnd &&
    top.from === snapshot.from &&
    top.to === snapshot.to
  ) {
    clearFuture(history)
    history.typingAt = coalesce ? now : 0
    return
  }
  pushStack(history, history.past, snapshot)
  clearFuture(history)
  history.typingAt = coalesce ? now : 0
  enforceBudget(pageId)
}

export function undoPageHistory(pageId, currentSnapshot) {
  if (!pageId) return null
  const history = histories.get(pageId)
  if (!history || history.past.length === 0) return null
  touchHistory(pageId, history)
  if (currentSnapshot) pushStack(history, history.future, currentSnapshot)
  history.typingAt = 0
  return popStack(history, history.past)
}

export function redoPageHistory(pageId, currentSnapshot) {
  if (!pageId) return null
  const history = histories.get(pageId)
  if (!history || history.future.length === 0) return null
  touchHistory(pageId, history)
  if (currentSnapshot) pushStack(history, history.past, currentSnapshot)
  history.typingAt = 0
  return popStack(history, history.future)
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

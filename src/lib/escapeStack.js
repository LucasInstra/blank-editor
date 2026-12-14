/**
 * Single Escape dispatcher shared by every overlay (menus, panels, dialogs).
 * Each visible layer registers a handler when it opens; Escape always goes to
 * the most recently registered layer only, then unwinds one layer per press.
 */
const STACK_KEY = '__blankEscapeStack'

function getStack() {
  if (typeof window === 'undefined') return []
  if (!window[STACK_KEY]) {
    const stack = []
    window[STACK_KEY] = stack
    window.addEventListener(
      'keydown',
      (event) => {
        if (event.key !== 'Escape') return
        const layers = window[STACK_KEY]
        const top = layers[layers.length - 1]
        if (!top) return
        event.preventDefault()
        event.stopImmediatePropagation()
        top()
      },
      true
    )
  }
  return window[STACK_KEY]
}

/** Register an Escape handler for a layer; call the returned function to remove it. */
export function registerEscape(handler) {
  const stack = getStack()
  stack.push(handler)
  return () => {
    const index = stack.lastIndexOf(handler)
    if (index >= 0) stack.splice(index, 1)
  }
}

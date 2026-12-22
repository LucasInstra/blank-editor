import { useEffect, useRef } from 'react'
import { registerEscape } from './escapeStack'

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

const TRAP_STACK_KEY = '__blankModalTrapStack'
const SCROLL_LOCK_KEY = '__blankModalScrollLocks'

function getTrapStack() {
  if (typeof window === 'undefined') return []
  if (!window[TRAP_STACK_KEY]) window[TRAP_STACK_KEY] = []
  return window[TRAP_STACK_KEY]
}

function lockBodyScroll() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return () => {}
  const count = Number(window[SCROLL_LOCK_KEY] || 0)
  if (count === 0) {
    document.body.dataset.prevOverflow = document.body.style.overflow || ''
    document.body.style.overflow = 'hidden'
  }
  window[SCROLL_LOCK_KEY] = count + 1
  let unlocked = false
  return () => {
    if (unlocked) return
    unlocked = true
    const next = Math.max(0, Number(window[SCROLL_LOCK_KEY] || 1) - 1)
    window[SCROLL_LOCK_KEY] = next
    if (next === 0) {
      document.body.style.overflow = document.body.dataset.prevOverflow || ''
      delete document.body.dataset.prevOverflow
    }
  }
}

function isElementVisible(el) {
  if (!el || el.closest('[hidden], [aria-hidden="true"], [inert], .hidden')) return false
  if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
    const style = window.getComputedStyle(el)
    if (style.display === 'none' || style.visibility === 'hidden') return false
  }
  return true
}

function focusableItems(node) {
  if (!node) return []
  return Array.from(node.querySelectorAll(FOCUSABLE)).filter(isElementVisible)
}

/**
 * Dialog focus management: moves focus inside on mount, traps Tab, closes on
 * Escape (before lower layers), locks background scroll, and restores focus to
 * the opener on unmount. Pass `onEscape` to customize what Escape does.
 */
export function useModalFocus(onClose, { onEscape, returnFocusTo, lockScroll = true } = {}) {
  const ref = useRef(null)
  const onCloseRef = useRef(onClose)
  const onEscapeRef = useRef(onEscape)
  const returnFocusRef = useRef(returnFocusTo)

  useEffect(() => {
    onCloseRef.current = onClose
    onEscapeRef.current = onEscape
    returnFocusRef.current = returnFocusTo
  })

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const unlockScroll = lockScroll ? lockBodyScroll() : () => {}
    const frame = requestAnimationFrame(() => {
      const node = ref.current
      if (!node || node.contains(document.activeElement)) return
      const first = focusableItems(node)[0]
      ;(first || node).focus?.()
    })
    const unregisterEscape = registerEscape(() => {
      if (onEscapeRef.current) onEscapeRef.current()
      else onCloseRef.current?.()
    })
    const trapStack = getTrapStack()
    const trapToken = {}
    trapStack.push(trapToken)
    const onKey = (e) => {
      const node = ref.current
      if (e.key !== 'Tab' || e.ctrlKey || e.metaKey || e.altKey || !node) return
      if (trapStack[trapStack.length - 1] !== trapToken) return
      const items = focusableItems(node)
      if (items.length === 0) {
        e.preventDefault()
        node.focus?.()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      const active = document.activeElement
      if (!node.contains(active)) {
        e.preventDefault()
        first.focus()
        return
      }
      if (e.shiftKey && active === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && active === last) {
        e.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('keydown', onKey, true)
      unregisterEscape()
      unlockScroll()
      const trapIndex = trapStack.indexOf(trapToken)
      if (trapIndex >= 0) trapStack.splice(trapIndex, 1)
      const explicitTarget = returnFocusRef.current?.current ?? returnFocusRef.current
      if (explicitTarget instanceof HTMLElement && document.contains(explicitTarget)) {
        explicitTarget.focus?.()
      } else if (previous && document.contains(previous)) {
        previous.focus?.()
      }
    }
  }, [lockScroll])

  return ref
}

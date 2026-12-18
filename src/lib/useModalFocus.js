import { useEffect, useRef } from 'react'
import { registerEscape } from './escapeStack'

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

// Open dialogs, oldest first. Only the topmost one traps Tab, so a dialog opened
// over another (for example a confirmation over a modal) is not fought by it.
const trapStack = []

function focusableItems(node) {
  return Array.from(node.querySelectorAll(FOCUSABLE)).filter(
    (el) => el.getAttribute('aria-hidden') !== 'true' && !el.classList.contains('hidden')
  )
}

/**
 * Dialog focus management: moves focus inside on mount, traps Tab, closes on
 * Escape (before lower layers) and restores focus to the opener on unmount.
 * Pass `onEscape` to customize what Escape does inside the dialog.
 */
export function useModalFocus(onClose, { onEscape } = {}) {
  const ref = useRef(null)
  const onCloseRef = useRef(onClose)
  const onEscapeRef = useRef(onEscape)

  useEffect(() => {
    onCloseRef.current = onClose
    onEscapeRef.current = onEscape
  })

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const node = ref.current
    const frame = requestAnimationFrame(() => {
      if (!node || node.contains(document.activeElement)) return
      const first = focusableItems(node)[0]
      ;(first || node).focus?.()
    })
    const unregisterEscape = registerEscape(() => {
      if (onEscapeRef.current) onEscapeRef.current()
      else onCloseRef.current?.()
    })
    const trapToken = {}
    trapStack.push(trapToken)
    const onKey = (e) => {
      if (e.key !== 'Tab' || !node) return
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
      const trapIndex = trapStack.indexOf(trapToken)
      if (trapIndex >= 0) trapStack.splice(trapIndex, 1)
      if (previous && document.contains(previous)) previous.focus?.()
    }
  }, [])

  return ref
}

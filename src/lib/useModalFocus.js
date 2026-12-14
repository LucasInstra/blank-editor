import { useEffect, useRef } from 'react'
import { registerEscape } from './escapeStack'

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

function focusableItems(node) {
  return Array.from(node.querySelectorAll(FOCUSABLE)).filter(
    (el) => el.getAttribute('aria-hidden') !== 'true' && !el.classList.contains('hidden')
  )
}

/**
 * Dialog focus management: moves focus inside on mount, traps Tab, closes on
 * Escape (before the global shortcut ladder), and restores focus on unmount.
 */
export function useModalFocus(onClose) {
  const ref = useRef(null)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  })

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const node = ref.current
    const frame = requestAnimationFrame(() => {
      if (!node || node.contains(document.activeElement)) return
      const first = focusableItems(node)[0]
      ;(first || node).focus?.()
    })
    const unregisterEscape = registerEscape(() => onCloseRef.current?.())
    const onKey = (e) => {
      if (e.key !== 'Tab' || !node) return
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
      if (previous && document.contains(previous)) previous.focus?.()
    }
  }, [])

  return ref
}

import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import { useModalFocus } from './useModalFocus'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

function Dialog({ id, onClose = () => {} }) {
  const ref = useModalFocus(onClose)
  return createElement(
    'div',
    { ref, tabIndex: -1, id },
    createElement('button', { id: id + '-a' }, 'a'),
    createElement('button', { id: id + '-b' }, 'b')
  )
}

describe('useModalFocus', () => {
  let root
  let host
  afterEach(() => {
    act(() => root?.unmount())
    host?.remove()
  })

  it('only the topmost dialog wraps Tab focus', () => {
    host = document.createElement('div')
    document.body.appendChild(host)
    root = createRoot(host)
    act(() => {
      root.render(
        createElement('div', null, createElement(Dialog, { id: 'low' }), createElement(Dialog, { id: 'top' }))
      )
    })
    const first = document.getElementById('top-a')
    first.focus()
    const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    first.dispatchEvent(event)
    // Tab between two controls inside the top dialog must stay native: the lower
    // dialog must not cancel it or pull focus into itself.
    expect(event.defaultPrevented).toBe(false)
    expect(document.activeElement.id).toBe('top-a')
  })
})

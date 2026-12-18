import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import SearchDialog from './SearchDialog'
import { useStore } from '../store/useStore'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

describe('SearchDialog IME handling', () => {
  let root
  let host
  let prevPages
  let prevActivePageId
  let prevScrollIntoView

  afterEach(() => {
    act(() => root?.unmount())
    host?.remove()
    if (prevPages !== undefined) {
      useStore.setState({ pages: prevPages, activePageId: prevActivePageId })
    }
    if (prevScrollIntoView === undefined) {
      delete Element.prototype.scrollIntoView
    } else {
      Element.prototype.scrollIntoView = prevScrollIntoView
    }
  })

  it('ignores Enter while IME composition is active, and selects on normal Enter', () => {
    prevScrollIntoView = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = vi.fn()
    prevPages = useStore.getState().pages
    prevActivePageId = useStore.getState().activePageId
    useStore.setState({
      pages: [
        { id: 'p1', title: 'First page', content: 'Hello', updatedAt: 2 },
        { id: 'p2', title: 'Second page', content: 'World', updatedAt: 1 },
      ],
      activePageId: 'p1',
    })

    const onClose = vi.fn()
    host = document.createElement('div')
    document.body.appendChild(host)
    root = createRoot(host)

    act(() => {
      root.render(createElement(SearchDialog, { open: true, onClose }))
    })

    const input = host.querySelector('input')
    expect(input).not.toBeNull()

    const composingEnter = new KeyboardEvent('keydown', {
      key: 'Enter',
      isComposing: true,
      bubbles: true,
      cancelable: true,
    })
    act(() => {
      input.dispatchEvent(composingEnter)
    })
    expect(onClose).not.toHaveBeenCalled()

    const normalEnter = new KeyboardEvent('keydown', {
      key: 'Enter',
      isComposing: false,
      bubbles: true,
      cancelable: true,
    })
    act(() => {
      input.dispatchEvent(normalEnter)
    })
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

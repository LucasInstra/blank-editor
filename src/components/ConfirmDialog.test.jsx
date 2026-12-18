import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import { ConfirmDialog } from './ConfirmDialog'
import { useStore } from '../store/useStore'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

describe('ConfirmDialog', () => {
  let root
  let host

  afterEach(() => {
    act(() => root?.unmount())
    host?.remove()
    useStore.setState({ language: 'en' })
  })

  it('uses localized default Cancel and Delete labels in pt-BR', () => {
    useStore.setState({ language: 'pt-BR' })
    host = document.createElement('div')
    document.body.appendChild(host)
    root = createRoot(host)

    act(() => {
      root.render(
        createElement(ConfirmDialog, {
          title: 'Excluir página',
          onConfirm: () => {},
          onCancel: () => {},
        })
      )
    })

    const labels = Array.from(host.querySelectorAll('button')).map((btn) => btn.textContent.trim())
    expect(labels).toContain('Cancelar')
    expect(labels).toContain('Excluir')
  })
})

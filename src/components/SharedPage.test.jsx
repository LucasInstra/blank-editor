import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import SharedPage from './SharedPage'
import { CloudApiError, getPublicShare } from '../lib/cloudApi'
import { useStore } from '../store/useStore'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

vi.mock('../lib/cloudApi', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    getPublicShare: vi.fn(),
  }
})

describe('SharedPage localization', () => {
  let root
  let host

  afterEach(() => {
    act(() => root?.unmount())
    host?.remove()
    useStore.setState({ language: 'en' })
    vi.clearAllMocks()
  })

  function mount(slug = 'demo') {
    host = document.createElement('div')
    document.body.appendChild(host)
    root = createRoot(host)
    act(() => {
      root.render(createElement(SharedPage, { slug }))
    })
  }

  it('renders Portuguese loading, empty and CTA strings in pt-BR', async () => {
    useStore.setState({ language: 'pt-BR' })
    let resolveShare
    getPublicShare.mockReturnValue(
      new Promise((resolve) => {
        resolveShare = resolve
      })
    )

    mount('empty-note')
    expect(host.textContent).toContain('Carregando…')

    await act(async () => {
      resolveShare({ share: { title: 'Nota', content: '', updatedAt: null } })
      await Promise.resolve()
    })

    expect(host.textContent).toContain('Esta nota está vazia.')
    expect(host.textContent).toContain('Começar a escrever no Padly')
  })

  it('renders Portuguese missing and error messages in pt-BR', async () => {
    useStore.setState({ language: 'pt-BR' })
    getPublicShare.mockRejectedValueOnce(new CloudApiError('Not found', 404))

    mount('missing-note')
    await act(async () => {
      await Promise.resolve()
    })
    expect(host.textContent).toContain(
      'Esta nota não está disponível. Ela pode ter sido despublicada.'
    )

    act(() => root.unmount())
    host.remove()

    getPublicShare.mockRejectedValueOnce(new Error('Network error'))
    mount('error-note')
    await act(async () => {
      await Promise.resolve()
    })
    expect(host.textContent).toContain(
      'Não foi possível carregar esta nota. Tente novamente em instantes.'
    )
  })
})

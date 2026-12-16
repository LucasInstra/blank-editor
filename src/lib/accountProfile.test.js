import { beforeEach, describe, expect, it } from 'vitest'
import { resolveAccountProfile } from './accountProfile.js'
import { useStore } from '../store/useStore.js'

const account = {
  id: 'google_1',
  login: 'lucas',
  name: 'Lucas Henrique',
  email: 'lucas@example.com',
  avatarUrl: 'https://images.example/lucas.png',
}

beforeEach(() => {
  useStore.setState({
    accountUser: null,
    accountProfiles: {},
    profileName: '',
    profileAvatar: null,
  })
})

describe('account profile resolution', () => {
  it('uses the provider name and avatar when there is no override', () => {
    expect(resolveAccountProfile(account, {})).toEqual({
      name: 'Lucas Henrique',
      avatar: 'https://images.example/lucas.png',
    })
    expect(resolveAccountProfile({ ...account, name: '', avatarUrl: '' }, {})).toEqual({
      name: 'lucas',
      avatar: null,
    })
    expect(resolveAccountProfile(null, {})).toBeNull()
  })

  it('uses the browser override when the user edits their cloud profile', () => {
    expect(
      resolveAccountProfile(account, {
        google_1: { name: 'Lucas Editado', avatar: 'data:image/png;base64,AAAA' },
      })
    ).toEqual({ name: 'Lucas Editado', avatar: 'data:image/png;base64,AAAA' })
    expect(resolveAccountProfile(account, { google_1: { name: '', avatar: null } })).toEqual({
      name: 'Lucas Henrique',
      avatar: null,
    })
  })

  it('stores edits per signed-in account without touching the local profile', () => {
    useStore.getState().setProfile({ name: 'Local Name', avatar: 'local.png' })
    useStore.getState().setAccountUser(account)
    useStore.getState().setAccountProfile({ name: 'Lucas Editado', avatar: 'edited.png' })
    expect(useStore.getState().accountProfiles.google_1).toEqual({
      name: 'Lucas Editado',
      avatar: 'edited.png',
    })
    expect(useStore.getState().profileName).toBe('Local Name')
    expect(resolveAccountProfile(account, useStore.getState().accountProfiles)).toEqual({
      name: 'Lucas Editado',
      avatar: 'edited.png',
    })
    useStore.getState().setAccountUser(null)
    useStore.getState().setAccountProfile({ name: 'Ignored', avatar: null })
    expect(useStore.getState().accountProfiles).toEqual({
      google_1: { name: 'Lucas Editado', avatar: 'edited.png' },
    })
  })
})

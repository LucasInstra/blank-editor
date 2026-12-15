import { describe, expect, it } from 'vitest'
import {
  COMMAND_ACTIONS,
  QUICK_ACTION_IDS,
  filterCommandActions,
} from './commandPalette.js'

describe('command palette actions', () => {
  it('exposes every action when no query is given', () => {
    expect(filterCommandActions('')).toHaveLength(COMMAND_ACTIONS.length)
    expect(filterCommandActions(undefined)).toHaveLength(COMMAND_ACTIONS.length)
  })

  it('returns only the quick actions for an empty quick query', () => {
    expect(filterCommandActions('', { quick: true }).map((a) => a.id)).toEqual(QUICK_ACTION_IDS)
  })

  it('matches labels, keywords and multiple terms', () => {
    expect(filterCommandActions('theme').map((a) => a.id)).toEqual(['toggle-theme', 'settings'])
    expect(filterCommandActions('dark').map((a) => a.id)).toEqual(['toggle-theme'])
    expect(filterCommandActions('new page').map((a) => a.id)).toEqual(['new-page'])
    expect(filterCommandActions('export file').map((a) => a.id)).toEqual(['export-markdown'])
    expect(filterCommandActions('zzzz')).toEqual([])
  })

  it('keeps the quick filter when searching', () => {
    expect(filterCommandActions('theme', { quick: true }).map((a) => a.id)).toEqual([
      'toggle-theme',
      'settings',
    ])
    expect(filterCommandActions('spellcheck', { quick: true })).toEqual([])
  })
})

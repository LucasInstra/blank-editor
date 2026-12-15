import { describe, expect, it } from 'vitest'
import {
  PAGE_WIDTH_OPTIONS,
  TEXT_SIZE_OPTIONS,
  THEME_OPTIONS,
  TYPEFACE_OPTIONS,
  cycleOption,
  optionLabel,
  resolveTheme,
} from './editorPreferences.js'

describe('editor preferences helpers', () => {
  it('cycles options and wraps around', () => {
    expect(cycleOption(THEME_OPTIONS, 'system')).toBe('light')
    expect(cycleOption(THEME_OPTIONS, 'dark')).toBe('system')
    expect(cycleOption(TYPEFACE_OPTIONS, 'mono')).toBe('serif')
    expect(cycleOption(TEXT_SIZE_OPTIONS, 'large')).toBe('small')
  })

  it('falls back to the first label for unknown ids', () => {
    expect(optionLabel(THEME_OPTIONS, 'dark')).toBe('Dark')
    expect(optionLabel(TEXT_SIZE_OPTIONS, 'nope')).toBe('Small')
    expect(optionLabel(PAGE_WIDTH_OPTIONS, 'wide')).toBe('Wide')
    expect(optionLabel(PAGE_WIDTH_OPTIONS, 'unknown')).toBe('Standard')
  })

  it('resolves theme against the system preference', () => {
    expect(resolveTheme('dark', false)).toBe(true)
    expect(resolveTheme('light', true)).toBe(false)
    expect(resolveTheme('system', true)).toBe(true)
    expect(resolveTheme('system', false)).toBe(false)
  })
})

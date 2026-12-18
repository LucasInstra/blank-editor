import { describe, expect, it } from 'vitest'
import { sanitizeFilename } from './fileTransfer.js'

describe('sanitizeFilename', () => {
  it('avoids Windows reserved names and trailing dots/spaces', () => {
    expect(sanitizeFilename('CON')).toBe('_CON')
    expect(sanitizeFilename('nul.txt')).toBe('_nul.txt')
    expect(sanitizeFilename('notes. . ')).toBe('notes')
    expect(sanitizeFilename('...')).toBe('untitled')
    expect(sanitizeFilename('a/b:c')).toBe('a_b_c')
  })
  it('does not leave a lone surrogate when truncating', () => {
    const name = sanitizeFilename('a'.repeat(79) + '😀')
    expect(name).toBe('a'.repeat(79))
  })
})

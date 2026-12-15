import { describe, expect, it } from 'vitest'
import {
  alignToOffset,
  normalizeImageOffset,
  offsetAttributes,
  offsetToAlign,
} from './imageOffset.js'

describe('image offset helpers', () => {
  it('clamps offsets and maps exact alignments', () => {
    expect(normalizeImageOffset(-2)).toBe(0)
    expect(normalizeImageOffset(2)).toBe(1)
    expect(normalizeImageOffset('0.35')).toBeCloseTo(0.35, 5)
    expect(normalizeImageOffset('nope')).toBe(0)
    expect(alignToOffset('left')).toBe(0)
    expect(alignToOffset('center')).toBe(0.5)
    expect(alignToOffset('right')).toBe(1)
    expect(offsetToAlign(0)).toBe('left')
    expect(offsetToAlign(0.5)).toBe('center')
    expect(offsetToAlign(1)).toBe('right')
    expect(offsetToAlign(0.37)).toBeNull()
  })

  it('serializes exact alignments as data-align and free positions as data-offset', () => {
    expect(offsetAttributes(0)).toEqual({})
    expect(offsetAttributes(0.5)).toEqual({ 'data-align': 'center' })
    expect(offsetAttributes(1)).toEqual({ 'data-align': 'right' })
    expect(offsetAttributes(0.374)).toEqual({ 'data-offset': '0.37' })
  })
})

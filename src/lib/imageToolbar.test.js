import { describe, expect, it } from 'vitest'
import { computeImageToolbarPosition } from './imageToolbar.js'

const viewport = { viewportWidth: 1200, viewportHeight: 800 }
const toolbarSize = { width: 300, height: 40 }
const imageRect = { top: 300, left: 400, right: 800, bottom: 600, width: 400, height: 300 }

describe('computeImageToolbarPosition', () => {
  it('opens above the image when the pointer is in its top half', () => {
    const position = computeImageToolbarPosition({
      imageRect,
      toolbarSize,
      pointerY: 360,
      ...viewport,
    })
    expect(position.placement).toBe('above')
    expect(position.top).toBe(250)
    expect(position.left).toBe(450)
  })

  it('opens below the image when the pointer is in its bottom half', () => {
    const position = computeImageToolbarPosition({
      imageRect,
      toolbarSize,
      pointerY: 560,
      ...viewport,
    })
    expect(position.placement).toBe('below')
    expect(position.top).toBe(610)
  })

  it('flips away from a viewport edge when there is no room', () => {
    const nearTop = computeImageToolbarPosition({
      imageRect: { ...imageRect, top: 10, bottom: 310 },
      toolbarSize,
      pointerY: 20,
      ...viewport,
    })
    expect(nearTop.placement).toBe('below')
    expect(nearTop.top).toBe(320)

    const nearBottom = computeImageToolbarPosition({
      imageRect: { ...imageRect, top: 700, bottom: 795 },
      toolbarSize,
      pointerY: 790,
      ...viewport,
    })
    expect(nearBottom.placement).toBe('above')
    expect(nearBottom.top).toBe(650)
  })

  it('keeps a preferred side stable even if the pointer now falls in the other half', () => {
    const shrunkImage = { top: 300, left: 500, right: 700, bottom: 450, width: 200, height: 150 }
    const position = computeImageToolbarPosition({
      imageRect: shrunkImage,
      toolbarSize,
      pointerY: 560,
      preferredPlacement: 'above',
      ...viewport,
    })
    expect(position.placement).toBe('above')
    expect(position.top).toBe(250)

    const flipped = computeImageToolbarPosition({
      imageRect: { top: 15, bottom: 150, left: 500, right: 700, width: 200, height: 135 },
      toolbarSize,
      preferredPlacement: 'above',
      ...viewport,
    })
    expect(flipped.placement).toBe('below')
  })

  it('clamps horizontally and vertically inside the viewport', () => {
    const leftEdge = computeImageToolbarPosition({
      imageRect: { top: 100, left: 0, right: 50, bottom: 200, width: 50, height: 100 },
      toolbarSize,
      pointerY: 150,
      ...viewport,
    })
    expect(leftEdge.left).toBe(8)

    const rightEdge = computeImageToolbarPosition({
      imageRect: { top: 100, left: 1150, right: 1200, bottom: 200, width: 50, height: 100 },
      toolbarSize,
      pointerY: 150,
      ...viewport,
    })
    expect(rightEdge.left).toBe(1200 - 300 - 8)

    const tinyViewport = computeImageToolbarPosition({
      imageRect,
      toolbarSize,
      pointerY: 560,
      viewportWidth: 320,
      viewportHeight: 700,
    })
    expect(tinyViewport.left).toBe(320 - 300 - 8)
    expect(tinyViewport.top).toBeLessThanOrEqual(700 - 40 - 8)
  })
})

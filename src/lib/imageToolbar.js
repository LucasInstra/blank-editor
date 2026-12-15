export const TOOLBAR_GAP = 10
export const VIEWPORT_MARGIN = 8

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

/** Which side of the image a pointer click prefers (null if outside the image). */
export function preferredPlacementForPointer(imageRect, pointerY) {
  if (
    Number.isFinite(pointerY) &&
    pointerY >= imageRect.top &&
    pointerY <= imageRect.bottom
  ) {
    return pointerY < imageRect.top + imageRect.height / 2 ? 'above' : 'below'
  }
  return null
}

/**
 * Place a floating image toolbar above or below the image.
 * - `preferredPlacement` keeps the side chosen on click stable while the image
 *   is resized; without it, the pointer's half decides.
 * - If that side lacks room (or the image is near a viewport edge), it flips.
 * - The result is clamped so the toolbar stays inside the viewport.
 */
export function computeImageToolbarPosition({
  imageRect,
  toolbarSize,
  pointerY,
  preferredPlacement = null,
  viewportWidth,
  viewportHeight,
  gap = TOOLBAR_GAP,
  margin = VIEWPORT_MARGIN,
}) {
  const toolbarWidth = Math.max(1, toolbarSize?.width || 300)
  const toolbarHeight = Math.max(1, toolbarSize?.height || 40)
  const spaceAbove = imageRect.top - margin
  const spaceBelow = viewportHeight - imageRect.bottom - margin

  let placement =
    preferredPlacement === 'above' || preferredPlacement === 'below'
      ? preferredPlacement
      : 'below'
  if (!preferredPlacement) {
    placement = preferredPlacementForPointer(imageRect, pointerY) || 'below'
  }

  const needed = toolbarHeight + gap
  if (
    placement === 'above' &&
    spaceAbove < needed &&
    spaceBelow >= needed &&
    spaceBelow > spaceAbove
  ) {
    placement = 'below'
  } else if (
    placement === 'below' &&
    spaceBelow < needed &&
    spaceAbove >= needed &&
    spaceAbove > spaceBelow
  ) {
    placement = 'above'
  } else if (spaceAbove < needed && spaceBelow < needed && spaceAbove > spaceBelow) {
    placement = 'above'
  } else if (spaceAbove < needed && spaceBelow < needed && spaceBelow > spaceAbove) {
    placement = 'below'
  }

  const desiredTop =
    placement === 'above' ? imageRect.top - gap - toolbarHeight : imageRect.bottom + gap
  const maxTop = Math.max(margin, viewportHeight - toolbarHeight - margin)
  const top = clamp(desiredTop, margin, maxTop)
  const desiredLeft = imageRect.left + imageRect.width / 2 - toolbarWidth / 2
  const maxLeft = Math.max(margin, viewportWidth - toolbarWidth - margin)
  const left = clamp(desiredLeft, margin, maxLeft)

  return {
    top: Math.round(top),
    left: Math.round(left),
    placement,
  }
}

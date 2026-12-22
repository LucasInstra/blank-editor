export const ALIGN_OFFSETS = { left: 0, center: 0.5, right: 1 }

export function normalizeImageOffset(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return 0
  return Math.min(1, Math.max(0, number))
}

export function offsetToAlign(offset) {
  const value = normalizeImageOffset(offset)
  if (value === 0) return 'left'
  if (value === 0.5) return 'center'
  if (value === 1) return 'right'
  return null
}

export function alignToOffset(align) {
  return ALIGN_OFFSETS[align] ?? 0
}

/** Read an image's horizontal offset from data-offset or legacy data-align. */
export function readElementOffset(element) {
  if (!element) return 0
  const rawOffset = element.getAttribute('data-offset')
  if (rawOffset != null) {
    const value = Number(rawOffset)
    if (Number.isFinite(value)) return normalizeImageOffset(value)
  }
  const align = element.getAttribute('data-align')
  if (align === 'center') return 0.5
  if (align === 'right') return 1
  return 0
}

/** HTML attributes for a serialized image offset (exact alignments keep data-align). */
export function offsetAttributes(offset) {
  const value = normalizeImageOffset(offset)
  if (value === 0) return {}
  if (value === 0.5) return { 'data-align': 'center' }
  if (value === 1) return { 'data-align': 'right' }
  return { 'data-offset': String(Math.round(value * 100) / 100) }
}

function positionPlainImage(img, offset) {
  const value = normalizeImageOffset(offset)
  if (!(value > 0)) {
    img.style.marginLeft = ''
    img.style.marginRight = ''
    return
  }
  const parent = img.parentElement
  if (!parent) return
  const parentStyle = getComputedStyle(parent)
  const contentWidth =
    parent.clientWidth -
    (parseFloat(parentStyle.paddingLeft) || 0) -
    (parseFloat(parentStyle.paddingRight) || 0)
  const imageWidth = img.getBoundingClientRect().width || img.naturalWidth || 0
  if (!(imageWidth > 0)) {
    img.style.marginLeft = ''
    img.style.marginRight = ''
    return
  }
  const free = Math.max(0, contentWidth - imageWidth)
  img.style.marginLeft = `${Math.round(free * value)}px`
  img.style.marginRight = '0px'
}

/** Position plain rendered images (previews, public pages) from their data offset. */
export function applyPlainImageOffsets(root) {
  if (!root) return
  for (const img of root.querySelectorAll('img')) {
    positionPlainImage(img, readElementOffset(img))
  }
}

/**
 * Position image nodes inside the rich-text editor. ResizableNodeView wraps each
 * image in a full-width flex container, so the offset moves its wrapper by a
 * fraction of the available horizontal space.
 */
export function applyEditorImageOffsets(editor) {
  if (!editor || editor.isDestroyed) return
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name !== 'image') return true
    const offset = normalizeImageOffset(node.attrs.offset)
    const dom = editor.view.nodeDOM(pos)
    if (!dom) return true
    const container = dom.matches?.('[data-resize-container]')
      ? dom
      : dom.closest?.('[data-resize-container]') || dom.querySelector?.('[data-resize-container]')
    const wrapper = container?.querySelector?.('[data-resize-wrapper]')
    if (container && wrapper) {
      container.style.justifyContent = 'flex-start'
      if (!(offset > 0)) {
        wrapper.style.marginLeft = '0px'
        return true
      }
      const img = wrapper.querySelector('img')
      const imageWidth = img?.offsetWidth || wrapper.offsetWidth
      const free = Math.max(0, container.clientWidth - imageWidth)
      wrapper.style.marginLeft = `${Math.round(free * offset)}px`
      return true
    }
    const img = dom.matches?.('img') ? dom : dom.querySelector?.('img')
    if (img) positionPlainImage(img, offset)
    return true
  })
}

import StarterKit from '@tiptap/starter-kit'
import { Markdown } from '@tiptap/markdown'
import Link from '@tiptap/extension-link'
import Placeholder from '@tiptap/extension-placeholder'
import Underline from '@tiptap/extension-underline'
import Strike from '@tiptap/extension-strike'
import Highlight from '@tiptap/extension-highlight'
import { Table } from '@tiptap/extension-table'
import TableRow from '@tiptap/extension-table-row'
import TableCell from '@tiptap/extension-table-cell'
import TableHeader from '@tiptap/extension-table-header'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import Image from '@tiptap/extension-image'
import {
  Extension,
  ResizableNodeView,
  getRenderedAttributes,
  mergeAttributes,
} from '@tiptap/core'
import { NodeSelection, Plugin, PluginKey } from '@tiptap/pm/state'
import { normalizeImageOffset, offsetAttributes } from '../../lib/imageOffset'
import {
  escapeHtmlAttr,
  markdownImageAlt,
  markdownImageDestination,
  markdownImageTitle,
} from '../../lib/markdownImages'
import { pasteWithoutFormatting } from './pastePlain'
import { ImagePasteDrop } from './imagePasteDrop'
import { useStore } from '../../store/useStore'
import { translate } from '../../lib/i18n'

const PastePlainShortcut = Extension.create({
  name: 'pastePlainShortcut',
  addKeyboardShortcuts() {
    return {
      'Mod-Shift-v': () => {
        // Fall back to native plain-text paste when Clipboard API is unavailable.
        if (typeof navigator === 'undefined' || !navigator.clipboard?.readText) return false
        void pasteWithoutFormatting(this.editor)
        return true
      },
    }
  },
})

// Strikethrough on Mod-Shift-X (Mod-Shift-S opens Share, Mod-Shift-H opens History).
const StrikeShortcut = Strike.extend({
  addKeyboardShortcuts() {
    return {
      'Mod-Shift-x': () => this.editor.commands.toggleStrike(),
    }
  },
})

// The Highlight extension ships with Mod-Shift-H, which opens Version history.
const HighlightNoShortcut = Highlight.extend({
  addKeyboardShortcuts() {
    return {}
  },
})

// Images with an explicit display size are stored as <img width height> in
// Markdown; unsized images keep standard ![alt](src) syntax.
const ResizableImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      offset: {
        default: 0,
        parseHTML: (element) => {
          const rawOffset = element.getAttribute('data-offset')
          if (rawOffset != null && Number.isFinite(Number(rawOffset))) {
            return normalizeImageOffset(Number(rawOffset))
          }
          const align = element.getAttribute('data-align')
          if (align === 'center') return 0.5
          if (align === 'right') return 1
          return 0
        },
        renderHTML: (attributes) => offsetAttributes(attributes.offset),
      },
    }
  },
  addNodeView() {
    if (!this.options.resize?.enabled || typeof document === 'undefined') return null
    const { directions, minWidth, minHeight, alwaysPreserveAspectRatio } = this.options.resize
    const resizeManagedAttributes = new Set(['src', 'width', 'height'])
    return ({ node, getPos, HTMLAttributes, editor }) => {
      const el = document.createElement('img')
      el.draggable = false
      const mergedAttributes = mergeAttributes(this.options.HTMLAttributes, HTMLAttributes)
      Object.entries(mergedAttributes).forEach(([key, value]) => {
        if (value == null) return
        if (key === 'src' || key === 'width' || key === 'height') return
        el.setAttribute(key, value)
      })
      let previousHTMLAttributes = { ...HTMLAttributes }
      const syncImageDimensions = (width, height) => {
        const w = Number(width)
        const h = Number(height)
        el.style.width = Number.isFinite(w) && w > 0 ? `${Math.round(w)}px` : ''
        el.style.height = Number.isFinite(h) && h > 0 ? `${Math.round(h)}px` : ''
      }
      const syncImageSource = (src) => {
        if (typeof src === 'string' && src !== '') {
          if (el.getAttribute('src') !== src) el.src = src
          return
        }
        if (el.hasAttribute('src')) el.removeAttribute('src')
        if (el.src !== '') el.src = ''
      }
      let nodeView = null
      // Re-anchor the horizontal offset while the image changes size. Without
      // this, a right/center-aligned image keeps its old flex margin and the
      // flex container shrinks it instead of letting it grow.
      const positionWrapper = (measuredWidth) => {
        if (!nodeView) return
        const { container, wrapper } = nodeView
        if (!container || !wrapper) return
        container.style.justifyContent = 'flex-start'
        const offset = normalizeImageOffset(nodeView.node?.attrs?.offset)
        const imageWidth = measuredWidth ?? (el.offsetWidth || wrapper.offsetWidth)
        const free = Math.max(0, container.clientWidth - imageWidth)
        wrapper.style.marginLeft = offset > 0 ? `${Math.round(free * offset)}px` : '0px'
      }
      const onUpdate = (updatedNode) => {
        if (updatedNode.type !== node.type) return false
        const extensionAttributes = editor.extensionManager.attributes.filter(
          (attribute) => attribute.type === updatedNode.type.name
        )
        const newHTMLAttributes = getRenderedAttributes(updatedNode, extensionAttributes)
        Object.keys(previousHTMLAttributes).forEach((key) => {
          if (!resizeManagedAttributes.has(key) && !(key in newHTMLAttributes)) {
            el.removeAttribute(key)
          }
        })
        Object.entries(newHTMLAttributes).forEach(([key, value]) => {
          if (resizeManagedAttributes.has(key)) return
          if (value != null) el.setAttribute(key, value)
          else el.removeAttribute(key)
        })
        syncImageDimensions(updatedNode.attrs?.width, updatedNode.attrs?.height)
        syncImageSource(newHTMLAttributes.src)
        previousHTMLAttributes = newHTMLAttributes
        positionWrapper()
        return true
      }
      nodeView = new ResizableNodeView({
        element: el,
        editor,
        node,
        getPos,
        onResize: (width, height) => {
          el.style.width = `${width}px`
          el.style.height = `${height}px`
          positionWrapper()
        },
        onCommit: (width, height) => {
          const pos = getPos()
          if (pos === void 0) return
          positionWrapper()
          this.editor.chain().setNodeSelection(pos).updateAttributes(this.name, {
            width,
            height,
          }).run()
        },
        onUpdate,
        options: {
          directions,
          min: { width: minWidth, height: minHeight },
          preserveAspectRatio: alwaysPreserveAspectRatio === true,
        },
      })
      // Flex items shrink by default; that caps a wrapper at container width
      // minus its existing margin. Let it size to the image and re-anchor.
      nodeView.wrapper.style.flexShrink = '0'
      const dom = nodeView.dom
      const reveal = () => {
        dom.style.visibility = ''
        dom.style.pointerEvents = ''
        positionWrapper()
      }
      dom.style.visibility = 'hidden'
      dom.style.pointerEvents = 'none'
      // Bind load/error BEFORE setting src so cached, data-URL and broken images never stay hidden.
      el.onload = reveal
      el.onerror = reveal
      syncImageDimensions(node.attrs?.width, node.attrs?.height)
      syncImageSource(HTMLAttributes.src ?? mergedAttributes.src)
      if (!el.getAttribute('src') || el.complete) {
        reveal()
      }
      return nodeView
    }
  },
  renderMarkdown(node) {
    const src = node?.attrs?.src ?? ''
    const alt = node?.attrs?.alt ?? ''
    const title = node?.attrs?.title ?? ''
    const rawW = Number(node?.attrs?.width)
    const rawH = Number(node?.attrs?.height)
    const width = Number.isFinite(rawW) && rawW > 0 ? Math.round(rawW) : null
    const height = Number.isFinite(rawH) && rawH > 0 ? Math.round(rawH) : null
    const offset = normalizeImageOffset(node?.attrs?.offset)
    if (width || height || offset > 0) {
      const attrs = [`src="${escapeHtmlAttr(src)}"`, `alt="${escapeHtmlAttr(alt)}"`]
      if (width) attrs.push(`width="${width}"`)
      if (height) attrs.push(`height="${height}"`)
      for (const [key, value] of Object.entries(offsetAttributes(offset))) {
        attrs.push(`${key}="${escapeHtmlAttr(value)}"`)
      }
      if (title) attrs.push(`title="${escapeHtmlAttr(title)}"`)
      return `<img ${attrs.join(' ')} />`
    }
    const destination = markdownImageDestination(src)
    const label = markdownImageAlt(alt)
    return title
      ? `![${label}](${destination} ${markdownImageTitle(title)})`
      : `![${label}](${destination})`
  },
}).configure({
  allowBase64: true,
  inline: false,
  resize: {
    enabled: true,
    directions: ['top-left', 'top-right', 'bottom-left', 'bottom-right'],
    minWidth: 64,
    minHeight: 40,
    alwaysPreserveAspectRatio: true,
  },
})

function findImageHit(view, target) {
  if (!(target instanceof Element)) return null
  if (target.closest('[data-resize-handle]')) return null
  const img = target.closest('.ProseMirror [data-resize-container] img, .ProseMirror img')
  if (!img) return null
  let hit = null
  view.state.doc.descendants((node, pos) => {
    if (hit) return false
    if (node.type.name === 'image') {
      const dom = view.nodeDOM(pos)
      const nodeImg = dom?.matches?.('img') ? dom : dom?.querySelector?.('img')
      if (dom === img || nodeImg === img || dom?.contains?.(img)) {
        hit = { pos, node, img }
        return false
      }
    }
    return true
  })
  return hit
}

/** Drag the selected image horizontally to place it anywhere between the margins. */
const ImageMoveDrag = Extension.create({
  name: 'imageMoveDrag',
  addProseMirrorPlugins() {
    let lastClick = null
    let activeCleanup = null

    const cancelActiveDrag = () => {
      if (activeCleanup) {
        const fn = activeCleanup
        activeCleanup = null
        fn()
      }
    }

    const startDrag = (view, event, point, isTouch) => {
      if (!isTouch && event.button !== 0) return false
      const hit = findImageHit(view, event.target)
      if (!hit) {
        lastClick = null
        return false
      }
      const container = hit.img.closest('[data-resize-container]')
      const wrapper = container?.querySelector('[data-resize-wrapper]')
      if (!container || !wrapper) return false
      cancelActiveDrag()

      const now = Date.now()
      const selectImage = () => {
        const selection = view.state.selection
        if (!(selection instanceof NodeSelection) || selection.from !== hit.pos) {
          view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, hit.pos)))
        }
        window.dispatchEvent(new CustomEvent('blank:image-select', { detail: { pos: hit.pos } }))
        view.focus()
      }
      const isDoubleClick =
        (!isTouch && event.detail >= 2) ||
        (lastClick &&
          lastClick.pos === hit.pos &&
          now - lastClick.time < 400 &&
          Math.hypot(point.x - lastClick.x, point.y - lastClick.y) < 6)
      if (isDoubleClick) {
        lastClick = null
        event.preventDefault()
        selectImage()
        window.dispatchEvent(new CustomEvent('blank:edit-image', { detail: { pos: hit.pos } }))
        return true
      }
      lastClick = { pos: hit.pos, time: now, x: point.x, y: point.y }
      event.preventDefault()
      const previousUserSelect = view.dom.style.userSelect
      view.dom.style.userSelect = 'none'
      selectImage()
      const from = hit.pos
      const nodeSize = hit.node.nodeSize
      const startX = point.x
      const startY = point.y
      const startOffset = normalizeImageOffset(hit.node.attrs.offset)
      const imageWidth = hit.img.offsetWidth || wrapper.offsetWidth
      const free = Math.max(0, container.clientWidth - imageWidth)
      let mode = null
      let currentOffset = startOffset
      let verticalTarget = null
      let dropLine = null

      const setDropLine = (y) => {
        if (y == null) {
          if (dropLine) dropLine.style.display = 'none'
          return
        }
        if (!dropLine) {
          dropLine = document.createElement('div')
          dropLine.setAttribute('data-image-drop-line', 'true')
          dropLine.style.cssText =
            'position:fixed;height:3px;border-radius:9999px;background:#3b82f6;box-shadow:0 0 0 1px rgba(255,255,255,.75);z-index:70;pointer-events:none;'
          document.body.appendChild(dropLine)
        }
        const editorRect = view.dom.getBoundingClientRect()
        dropLine.style.display = 'block'
        dropLine.style.left = `${editorRect.left}px`
        dropLine.style.width = `${editorRect.width}px`
        dropLine.style.top = `${Math.round(y - 1)}px`
      }

      const computeVerticalTarget = (clientY) => {
        const draggedRect = container.getBoundingClientRect()
        if (clientY >= draggedRect.top && clientY <= draggedRect.bottom) {
          return { targetPos: from, lineY: null }
        }
        const blocks = []
        view.state.doc.forEach((child, offset) => {
          const dom = view.nodeDOM(offset)
          const rect = dom?.getBoundingClientRect?.()
          if (rect && rect.height > 0) {
            blocks.push({
              offset,
              end: offset + child.nodeSize,
              rect,
              dragged: offset === from,
            })
          }
        })
        let targetPos = null
        let lineY = null
        for (const block of blocks) {
          if (block.dragged) continue
          if (clientY < block.rect.top + block.rect.height / 2) {
            targetPos = block.offset
            lineY = block.rect.top
            break
          }
          targetPos = block.end
          lineY = block.rect.bottom
        }
        return { targetPos, lineY }
      }

      const onMove = (moveEvent) => {
        let clientX
        let clientY
        if (isTouch) {
          const touch = moveEvent.touches?.[0] || moveEvent.changedTouches?.[0]
          if (!touch) return
          clientX = touch.clientX
          clientY = touch.clientY
        } else {
          clientX = moveEvent.clientX
          clientY = moveEvent.clientY
        }
        const dx = clientX - startX
        const dy = clientY - startY
        if (!mode) {
          const distance = Math.max(Math.abs(dx), Math.abs(dy))
          if (distance < 4) return
          mode = Math.abs(dy) > Math.abs(dx) ? 'vertical' : 'horizontal'
          lastClick = null
        }
        if (mode === 'horizontal') {
          if (free > 0) {
            currentOffset = Math.min(1, Math.max(0, startOffset + dx / free))
            container.style.justifyContent = 'flex-start'
            wrapper.style.marginLeft = `${Math.round(free * currentOffset)}px`
            window.dispatchEvent(new CustomEvent('blank:image-drag'))
          }
        } else {
          container.style.opacity = '0.45'
          const target = computeVerticalTarget(clientY)
          verticalTarget = target
          setDropLine(target?.lineY ?? null)
        }
        if (moveEvent.cancelable) moveEvent.preventDefault()
      }

      const teardownListeners = () => {
        if (isTouch) {
          window.removeEventListener('touchmove', onMove)
          window.removeEventListener('touchend', onUp)
          window.removeEventListener('touchcancel', onCancel)
        } else {
          window.removeEventListener('mousemove', onMove)
          window.removeEventListener('mouseup', onUp)
        }
        window.removeEventListener('blur', onCancel)
        view.dom.style.userSelect = previousUserSelect
        container.style.opacity = ''
        if (dropLine) {
          dropLine.remove()
          dropLine = null
        }
      }

      const onCancel = () => {
        activeCleanup = null
        teardownListeners()
      }

      const onUp = () => {
        activeCleanup = null
        teardownListeners()
        if (!mode || view.isDestroyed) return
        if (mode === 'horizontal') {
          const offset = Math.round(currentOffset * 100) / 100
          if (Math.abs(offset - startOffset) < 0.005) return
          const nodeNow = view.state.doc.nodeAt(from)
          if (!nodeNow || nodeNow.type.name !== 'image') return
          view.dispatch(
            view.state.tr.setNodeMarkup(from, undefined, {
              ...nodeNow.attrs,
              offset,
            })
          )
          return
        }
        const targetPos = verticalTarget?.targetPos
        if (targetPos == null || targetPos === from || targetPos === from + nodeSize) {
          return
        }
        const nodeNow = view.state.doc.nodeAt(from)
        if (!nodeNow || nodeNow.type.name !== 'image') return
        const size = nodeNow.nodeSize
        try {
          const tr = view.state.tr.delete(from, from + size)
          const mappedPos = Math.max(0, Math.min(tr.doc.content.size, tr.mapping.map(targetPos)))
          tr.insert(mappedPos, nodeNow)
          tr.setSelection(NodeSelection.create(tr.doc, mappedPos))
          view.dispatch(tr)
          view.focus()
        } catch (err) {
          console.error('Image move failed', err)
        }
      }

      activeCleanup = teardownListeners
      if (isTouch) {
        window.addEventListener('touchmove', onMove, { passive: false })
        window.addEventListener('touchend', onUp)
        window.addEventListener('touchcancel', onCancel)
      } else {
        window.addEventListener('mousemove', onMove)
        window.addEventListener('mouseup', onUp)
      }
      window.addEventListener('blur', onCancel)
      return true
    }
    return [
      new Plugin({
        key: new PluginKey('imageMoveDrag'),
        props: {
          handleDOMEvents: {
            mousedown(view, event) {
              return startDrag(view, event, { x: event.clientX, y: event.clientY }, false)
            },
          },
        },
        view(view) {
          // ProseMirror's delegated touch listeners are passive, so bind
          // touchstart natively to allow preventing scroll while dragging.
          const onTouchStart = (event) => {
            if (event.touches?.length !== 1) return
            const target = event.target
            if (target instanceof Element && target.closest('[data-resize-handle]')) return
            const touch = event.touches[0]
            startDrag(view, event, { x: touch.clientX, y: touch.clientY }, true)
          }
          view.dom.addEventListener('touchstart', onTouchStart, { passive: false })
          return {
            destroy() {
              cancelActiveDrag()
              view.dom.removeEventListener('touchstart', onTouchStart)
            },
          }
        },
      }),
    ]
  },
})

const FormattingShortcuts = Extension.create({
  name: 'formattingShortcuts',
  priority: 1000,
  addKeyboardShortcuts() {
    return {
      'Mod-Shift-9': () => this.editor.commands.toggleBlockquote(),
      'Mod-Shift-u': () => {
        window.dispatchEvent(new CustomEvent('blank:edit-link'))
        return true
      },
    }
  },
})

// Stable list: re-creating extensions every render reconfigures TipTap and can loop.
// Code blocks, tables, task lists and highlight stay enabled so Markdown imported
// from files round-trips through the rich-text editor without losing content.
export const editorExtensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3, 4, 5, 6] },
    link: false,
    underline: false,
    strike: false,
    undoRedo: {
      depth: 100,
      newGroupDelay: 500,
    },
  }),
  Markdown,
  Link.configure({
    openOnClick: false,
    autolink: true,
    defaultProtocol: 'https',
  }),
  Underline,
  StrikeShortcut,
  HighlightNoShortcut.configure({ multicolor: false }),
  Placeholder.configure({
    placeholder: () => {
      const language = useStore.getState().language
      try {
        return window.localStorage.getItem('blank-editor-slash-hint') === '1'
          ? translate(language, 'editor.placeholderRichUsed')
          : translate(language, 'editor.placeholderRich')
      } catch {
        return translate(language, 'editor.placeholderRichUsed')
      }
    },
  }),
  Table.configure({ resizable: false }),
  TableRow,
  TableHeader,
  TableCell,
  TaskList,
  TaskItem.configure({ nested: true }),
  ResizableImage,
  ImageMoveDrag,
  ImagePasteDrop,
  PastePlainShortcut,
  FormattingShortcuts,
]

export function createEditorExtensions() {
  return editorExtensions
}

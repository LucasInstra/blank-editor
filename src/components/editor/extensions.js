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
  InputRule,
  ResizableNodeView,
  getRenderedAttributes,
  mergeAttributes,
} from '@tiptap/core'
import { NodeSelection, Plugin, PluginKey } from '@tiptap/pm/state'
import { normalizeImageOffset, offsetAttributes } from '../../lib/imageOffset'
import { pasteWithoutFormatting } from './pastePlain'
import { ImagePasteDrop } from './imagePasteDrop'
import { ModeSwitchHistory } from './modeSwitchHistory'

const PastePlainShortcut = Extension.create({
  name: 'pastePlainShortcut',
  addKeyboardShortcuts() {
    return {
      'Mod-Shift-v': () => {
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

function escapeHtmlAttr(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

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
      if (mergedAttributes.src != null) el.src = mergedAttributes.src
      let previousHTMLAttributes = { ...HTMLAttributes }
      const syncImageSource = (src) => {
        if (typeof src === 'string' && src !== '') {
          if (el.getAttribute('src') !== src) el.src = src
          return
        }
        if (el.hasAttribute('src')) el.removeAttribute('src')
        if (el.src !== '') el.src = ''
      }
      syncImageSource(HTMLAttributes.src)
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
        syncImageSource(newHTMLAttributes.src)
        previousHTMLAttributes = newHTMLAttributes
        return true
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
        const imageWidth = measuredWidth ?? el.offsetWidth ?? wrapper.offsetWidth
        const free = Math.max(0, container.clientWidth - imageWidth)
        wrapper.style.marginLeft = offset > 0 ? `${Math.round(free * offset)}px` : '0px'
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
      dom.style.visibility = 'hidden'
      dom.style.pointerEvents = 'none'
      el.onload = () => {
        dom.style.visibility = ''
        dom.style.pointerEvents = ''
        positionWrapper()
      }
      return nodeView
    }
  },
  renderMarkdown(node) {
    const src = node?.attrs?.src ?? ''
    const alt = node?.attrs?.alt ?? ''
    const title = node?.attrs?.title ?? ''
    const width = node?.attrs?.width
    const height = node?.attrs?.height
    const offset = normalizeImageOffset(node?.attrs?.offset)
    if (width || height || offset > 0) {
      const attrs = [`src="${escapeHtmlAttr(src)}"`, `alt="${escapeHtmlAttr(alt)}"`]
      if (width) attrs.push(`width="${Math.round(Number(width))}"`)
      if (height) attrs.push(`height="${Math.round(Number(height))}"`)
      for (const [key, value] of Object.entries(offsetAttributes(offset))) {
        attrs.push(`${key}="${escapeHtmlAttr(value)}"`)
      }
      if (title) attrs.push(`title="${escapeHtmlAttr(title)}"`)
      return `<img ${attrs.join(' ')} />`
    }
    return title ? `![${alt}](${src} "${title}")` : `![${alt}](${src})`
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
      const now = Date.now()
      const selectImage = () => {
        const selection = view.state.selection
        if (!(selection instanceof NodeSelection) || selection.from !== hit.pos) {
          view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, hit.pos)))
        }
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
        window.dispatchEvent(new CustomEvent('blank:edit-image'))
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

      const onUp = () => {
        if (isTouch) {
          window.removeEventListener('touchmove', onMove)
          window.removeEventListener('touchend', onUp)
          window.removeEventListener('touchcancel', onUp)
        } else {
          window.removeEventListener('mousemove', onMove)
          window.removeEventListener('mouseup', onUp)
        }
        view.dom.style.userSelect = previousUserSelect
        if (dropLine) {
          dropLine.remove()
          dropLine = null
        }
        if (!mode) return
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
        container.style.opacity = ''
        const targetPos = verticalTarget?.targetPos
        if (targetPos == null || targetPos === from || targetPos === from + nodeSize) {
          return
        }
        const nodeNow = view.state.doc.nodeAt(from)
        if (!nodeNow || nodeNow.type.name !== 'image') return
        const size = nodeNow.nodeSize
        const adjusted = targetPos > from ? targetPos - size : targetPos
        const tr = view.state.tr.delete(from, from + size).insert(adjusted, nodeNow)
        tr.setSelection(NodeSelection.create(tr.doc, adjusted))
        view.dispatch(tr)
        view.focus()
      }
      if (isTouch) {
        window.addEventListener('touchmove', onMove, { passive: false })
        window.addEventListener('touchend', onUp)
        window.addEventListener('touchcancel', onUp)
      } else {
        window.addEventListener('mousemove', onMove)
        window.addEventListener('mouseup', onUp)
      }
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
              view.dom.removeEventListener('touchstart', onTouchStart)
            },
          }
        },
      }),
    ]
  },
})

// TipTap's list input rules wrap a paragraph in a new list, which cannot run on
// an item that is already inside a list, leaving the typed "- " or "2. " as
// literal text. When a marker is typed at the start of an existing list item,
// just strip it so the text continues in that item.
function inputRuleIsInList(state, range) {
  const $from = state.doc.resolve(range.from)
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const name = $from.node(depth).type.name
    if (name === 'listItem' || name === 'taskItem') return true
  }
  return false
}

const ListMarkerInputRules = Extension.create({
  name: 'listMarkerInputRules',
  addInputRules() {
    const stripMarker = (find) =>
      new InputRule({
        find,
        handler: ({ state, range }) => {
          if (!inputRuleIsInList(state, range)) return null
          state.tr.delete(range.from, range.to)
          return undefined
        },
      })
    const taskMarker = new InputRule({
      find: /^\s*\[\s?\]\s$/,
      handler: ({ state, range, chain }) => {
        if (inputRuleIsInList(state, range)) {
          state.tr.delete(range.from, range.to)
          return undefined
        }
        chain().deleteRange(range).toggleTaskList().run()
        return undefined
      },
    })
    return [
      stripMarker(/^\s*([-+*])\s$/),
      stripMarker(/^(\d+)[.)]\s$/),
      taskMarker,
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
      try {
        return window.localStorage.getItem('blank-editor-slash-hint') === '1'
          ? 'Start writing...'
          : 'Start writing, or type / for commands'
      } catch {
        return 'Start writing...'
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
  ModeSwitchHistory,
  PastePlainShortcut,
  ListMarkerInputRules,
  FormattingShortcuts,
]

export function createEditorExtensions() {
  return editorExtensions
}

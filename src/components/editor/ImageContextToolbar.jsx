import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Maximize2,
  Minus,
  Plus,
  SlidersHorizontal,
} from 'lucide-react'
import {
  computeImageToolbarPosition,
  preferredPlacementForPointer,
} from '../../lib/imageToolbar'
import {
  alignToOffset,
  applyEditorImageOffsets,
  normalizeImageOffset,
  offsetToAlign,
} from '../../lib/imageOffset'

const MIN_WIDTH = 64
const MAX_WIDTH = 2400
const STEP_FACTOR = 0.1

function clampWidth(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return null
  return Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(number)))
}

function buttonClass(extra = '') {
  return `flex h-7 min-w-7 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-50 ${extra}`
}

/**
 * Floating contextual toolbar anchored above or below the selected image.
 * The image is resized through the width control here or by dragging its
 * corner handles (TipTap ResizableNodeView).
 */
export default function ImageContextToolbar({ editor, pos, pointerY }) {
  const toolbarRef = useRef(null)
  const preferredPlacementRef = useRef(null)
  const lastPointerYRef = useRef(undefined)
  const [placement, setPlacement] = useState(null)
  const [imageState, setImageState] = useState(null)

  const readImageState = useCallback(() => {
    if (!editor) return null
    const node = editor.state.doc.nodeAt(pos)
    if (!node || node.type.name !== 'image') return null
    const nodeDom = editor.view.nodeDOM(pos)
    const img = nodeDom?.matches?.('img') ? nodeDom : nodeDom?.querySelector?.('img')
    const rect = (img || nodeDom)?.getBoundingClientRect?.()
    if (!rect || rect.width <= 0 || rect.height <= 0) return null
    const naturalWidth = img?.naturalWidth || rect.width
    const naturalHeight = img?.naturalHeight || rect.height
    const attrWidth = Number(node.attrs.width) || null
    const attrHeight = Number(node.attrs.height) || null
    const ratio = naturalWidth > 0 && naturalHeight > 0 ? naturalHeight / naturalWidth : 1
    const width = attrWidth || Math.round(rect.width)
    const height = attrHeight || Math.round(width * ratio)
    const offset = normalizeImageOffset(node.attrs.offset)
    const align = offsetToAlign(offset)
    return {
      width,
      height: Math.round(height),
      offset,
      align,
      naturalWidth,
      naturalHeight,
      hasCustomWidth: Boolean(attrWidth),
      rect: {
        top: rect.top,
        left: rect.left,
        right: rect.right,
        bottom: rect.bottom,
        width: rect.width,
        height: rect.height,
      },
    }
  }, [editor, pos])

  const updateLayout = useCallback(() => {
    const next = readImageState()
    if (!next) return
    setImageState((previous) => {
      if (
        previous &&
        previous.width === next.width &&
        previous.height === next.height &&
        previous.align === next.align &&
        previous.hasCustomWidth === next.hasCustomWidth &&
        previous.rect.top === next.rect.top &&
        previous.rect.left === next.rect.left &&
        previous.rect.width === next.rect.width &&
        previous.rect.height === next.rect.height
      ) {
        return previous
      }
      return next
    })
    if (lastPointerYRef.current !== pointerY) {
      lastPointerYRef.current = pointerY
      preferredPlacementRef.current = preferredPlacementForPointer(next.rect, pointerY)
    }
    const toolbar = toolbarRef.current
    const toolbarSize = toolbar
      ? { width: toolbar.offsetWidth, height: toolbar.offsetHeight }
      : { width: 340, height: 36 }
    const nextPlacement = computeImageToolbarPosition({
      imageRect: next.rect,
      toolbarSize,
      pointerY,
      preferredPlacement: preferredPlacementRef.current,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    })
    setPlacement(nextPlacement)
  }, [pointerY, readImageState])

  useLayoutEffect(() => {
    let frame = requestAnimationFrame(() => updateLayout())
    const onScrollOrResize = () => updateLayout()
    window.addEventListener('scroll', onScrollOrResize, true)
    window.addEventListener('resize', onScrollOrResize)
    window.addEventListener('blank:image-drag', onScrollOrResize)
    window.addEventListener('blank:image-layout', onScrollOrResize)
    editor.on('transaction', onScrollOrResize)
    editor.on('update', onScrollOrResize)
    let observer = null
    if (typeof ResizeObserver !== 'undefined' && toolbarRef.current) {
      observer = new ResizeObserver(() => updateLayout())
      observer.observe(toolbarRef.current)
    }
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScrollOrResize, true)
      window.removeEventListener('resize', onScrollOrResize)
      window.removeEventListener('blank:image-drag', onScrollOrResize)
      window.removeEventListener('blank:image-layout', onScrollOrResize)
      editor.off('transaction', onScrollOrResize)
      editor.off('update', onScrollOrResize)
      observer?.disconnect()
    }
  }, [editor, updateLayout])

  const applySize = (width, height) => {
    if (!editor) return
    editor
      .chain()
      .setNodeSelection(pos)
      .updateAttributes('image', { width, height })
      .run()
    // ResizableNodeView only applies width/height when it is first created,
    // so mirror toolbar-driven changes onto the live image element as well.
    const nodeDom = editor.view.nodeDOM(pos)
    const img = nodeDom?.matches?.('img') ? nodeDom : nodeDom?.querySelector?.('img')
    if (img) {
      img.style.width = width ? `${width}px` : ''
      img.style.height = height ? `${height}px` : ''
    }
    applyEditorImageOffsets(editor)
    updateLayout()
  }

  const setWidth = (value) => {
    if (!imageState) return
    const width = clampWidth(value)
    if (width == null) return
    const ratio =
      imageState.naturalWidth > 0 && imageState.naturalHeight > 0
        ? imageState.naturalHeight / imageState.naturalWidth
        : imageState.height / Math.max(1, imageState.width)
    applySize(width, Math.max(1, Math.round(width * ratio)))
  }

  const stepWidth = (direction) => {
    if (!imageState) return
    const factor = direction > 0 ? 1 + STEP_FACTOR : 1 - STEP_FACTOR
    setWidth(imageState.width * factor)
  }

  const resetSize = () => {
    applySize(null, null)
  }

  const applyAlign = (align) => {
    if (!editor) return
    editor
      .chain()
      .setNodeSelection(pos)
      .updateAttributes('image', { offset: alignToOffset(align) })
      .run()
    applyEditorImageOffsets(editor)
    updateLayout()
  }

  const commitInput = (input) => {
    if (!imageState) return
    const width = clampWidth(input.value)
    if (width == null) {
      input.value = String(imageState.width)
      return
    }
    input.value = String(width)
    if (width !== imageState.width || !imageState.hasCustomWidth) setWidth(width)
  }

  if (!imageState) return null
  const disabled = !imageState

  const toolbar = (
    <div
      ref={toolbarRef}
      data-image-toolbar="true"
      role="toolbar"
      aria-label="Image tools"
      style={{
        top: placement?.top ?? -9999,
        left: placement?.left ?? -9999,
        visibility: placement ? 'visible' : 'hidden',
      }}
      className="fixed z-[60] flex max-w-[calc(100vw-1rem)] items-center gap-0.5 overflow-x-auto rounded-lg border border-zinc-200 bg-white px-1.5 py-1 text-zinc-900 shadow-[0_4px_20px_rgba(0,0,0,0.12)] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:shadow-[0_4px_20px_rgba(0,0,0,0.4)]"
      onMouseDown={(event) => {
        if (event.target instanceof HTMLElement && event.target.closest('button')) {
          event.preventDefault()
        }
      }}
    >
      <button
        type="button"
        aria-label="Edit image"
        title="Edit image"
        className={buttonClass('gap-1.5 px-2')}
        onClick={() => window.dispatchEvent(new CustomEvent('blank:edit-image'))}
      >
        <SlidersHorizontal size={15} />
        <span className="hidden text-xs font-medium sm:inline">Edit</span>
      </button>
      <span className="mx-1 h-5 w-px bg-zinc-200 dark:bg-zinc-700" aria-hidden="true" />
      <div className="flex items-center gap-0.5" role="group" aria-label="Image alignment">
        <button
          type="button"
          aria-label="Align image left"
          title="Align left"
          aria-pressed={imageState.align === 'left'}
          className={buttonClass(
            imageState.align === 'left'
              ? 'bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-50'
              : ''
          )}
          onClick={() => applyAlign('left')}
        >
          <AlignLeft size={15} />
        </button>
        <button
          type="button"
          aria-label="Align image center"
          title="Align center"
          aria-pressed={imageState.align === 'center'}
          className={buttonClass(
            imageState.align === 'center'
              ? 'bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-50'
              : ''
          )}
          onClick={() => applyAlign('center')}
        >
          <AlignCenter size={15} />
        </button>
        <button
          type="button"
          aria-label="Align image right"
          title="Align right"
          aria-pressed={imageState.align === 'right'}
          className={buttonClass(
            imageState.align === 'right'
              ? 'bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-50'
              : ''
          )}
          onClick={() => applyAlign('right')}
        >
          <AlignRight size={15} />
        </button>
      </div>
      <span className="mx-1 h-5 w-px bg-zinc-200 dark:bg-zinc-700" aria-hidden="true" />
      <button
        type="button"
        aria-label="Decrease image width"
        title="Decrease width"
        className={buttonClass()}
        disabled={disabled || imageState.width <= MIN_WIDTH}
        onClick={() => stepWidth(-1)}
      >
        <Minus size={15} />
      </button>
      <label className="flex items-center gap-1 rounded-md px-1 text-xs text-zinc-400 dark:text-zinc-500">
        <span className="sr-only">Image width in pixels</span>
        <input
          key={`${pos}-${imageState.width}-${imageState.hasCustomWidth}`}
          type="number"
          aria-label="Image width"
          min={MIN_WIDTH}
          max={MAX_WIDTH}
          defaultValue={imageState.width}
          onFocus={(event) => event.currentTarget.select()}
          onBlur={(event) => commitInput(event.currentTarget)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              event.currentTarget.blur()
            } else if (event.key === 'Escape') {
              event.currentTarget.value = String(imageState.width)
              event.currentTarget.blur()
            }
          }}
          className="w-14 rounded border border-zinc-200 bg-white px-1.5 py-1 text-right text-xs text-zinc-800 outline-none focus:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
        />
        <span>px</span>
      </label>
      <button
        type="button"
        aria-label="Increase image width"
        title="Increase width"
        className={buttonClass()}
        disabled={disabled || imageState.width >= MAX_WIDTH}
        onClick={() => stepWidth(1)}
      >
        <Plus size={15} />
      </button>
      <button
        type="button"
        aria-label="Reset image size"
        title="Reset size"
        className={buttonClass()}
        disabled={!imageState.hasCustomWidth}
        onClick={resetSize}
      >
        <Maximize2 size={14} />
      </button>
    </div>
  )

  return createPortal(toolbar, document.body)
}

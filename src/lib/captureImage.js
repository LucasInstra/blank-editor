import { Editor } from '@tiptap/core'
import { editorExtensions } from '../components/editor/extensions'
import { applyEditorImageOffsets } from './imageOffset'

function remPx(rem) {
  const root = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
  return Math.round(rem * root)
}

async function waitForImages(root, timeoutMs = 4000) {
  const images = Array.from(root.querySelectorAll('img'))
  if (images.length === 0) return
  await Promise.all(
    images.map(
      (img) =>
        new Promise((resolve) => {
          let settled = false
          const done = () => {
            if (settled) return
            settled = true
            clearTimeout(timer)
            resolve()
          }
          const timer = setTimeout(done, timeoutMs)
          if (img.complete) {
            if (typeof img.decode === 'function') {
              img.decode().then(done, done)
            } else {
              done()
            }
            return
          }
          img.addEventListener('load', done, { once: true })
          img.addEventListener('error', done, { once: true })
        })
    )
  )
}

/** Content column width for the current width mode (matches editor text surface). */
export function exportContentWidth(pageWidth = 'standard') {
  const main = document.getElementById('main-content')
  if (main) {
    const surface =
      main.querySelector('.ProseMirror') ||
      main.querySelector('textarea') ||
      null
    if (surface) {
      return Math.max(280, Math.ceil(surface.getBoundingClientRect().width))
    }
    const rect = main.getBoundingClientRect()
    const cs = getComputedStyle(main)
    const padL = parseFloat(cs.paddingLeft) || 0
    const padR = parseFloat(cs.paddingRight) || 0
    return Math.max(280, Math.ceil(rect.width - padL - padR))
  }

  if (pageWidth === 'wide') return remPx(64) - remPx(4)
  if (pageWidth === 'full') return Math.min(window.innerWidth - 48, 1100)
  return remPx(48) - remPx(4)
}

/**
 * Render page via TipTap into an off-DOM node with equal padding, then JPEG-capture.
 * Avoids live TipTap chrome (toolbars, table grips) that skew L/R margins.
 */
export async function capturePageJpeg(page, pageWidth = 'standard', options = {}) {
  const marginPx = options.marginPx ?? 48
  const pixelRatio = options.pixelRatio ?? Math.min(window.devicePixelRatio || 1, 2)
  const isDark =
    options.isDark ?? document.documentElement.classList.contains('dark')
  const backgroundColor = isDark ? '#09090b' : '#ffffff'
  const textColor = isDark ? '#f4f4f5' : '#18181b'
  const contentWidth = exportContentWidth(pageWidth)
  const totalWidth = contentWidth + marginPx * 2

  const host = document.createElement('div')
  host.setAttribute('data-blank-page-export', 'true')
  host.style.cssText = [
    'position: fixed',
    'left: 0',
    'top: 0',
    'opacity: 0',
    'pointer-events: none',
    'z-index: -1',
    `width: ${totalWidth}px`,
    `padding: ${marginPx}px`,
    'box-sizing: border-box',
    `background: ${backgroundColor}`,
    `color: ${textColor}`,
    'font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif',
    'font-size: 1.125rem',
    'line-height: 1.625',
    'overflow: hidden',
  ].join(';')

  const article = document.createElement('div')
  article.className = 'prose-editor'
  article.style.cssText = 'width: 100%; max-width: 100%; box-sizing: border-box;'
  const cleanupStyle = document.createElement('style')
  cleanupStyle.textContent = [
    '[data-blank-page-export] .column-resize-handle { display: none !important; }',
    '[data-blank-page-export] .tableWrapper { margin: 0; padding: 0; overflow: visible; width: 100%; }',
    '[data-blank-page-export] table { width: 100% !important; table-layout: fixed; }',
    '[data-blank-page-export] img { max-width: 100%; height: auto; display: block; margin: 0.85em 0; }',
    '[data-blank-page-export] .ProseMirror { min-height: 0 !important; outline: none; width: 100%; }',
    '[data-blank-page-export] .ProseMirror-focused { outline: none; }',
  ].join('\n')
  host.appendChild(cleanupStyle)
  host.appendChild(article)

  let editor = null
  try {
    document.body.appendChild(host)
    editor = new Editor({
      element: article,
      extensions: editorExtensions,
      content: page?.content || '',
      contentType: 'markdown',
      editable: false,
    })

    await waitForImages(host)
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    applyEditorImageOffsets(editor)
    await new Promise((resolve) => requestAnimationFrame(resolve))

    const height = Math.ceil(Math.max(host.scrollHeight, host.offsetHeight, marginPx * 2 + 1))

    const htmlToImage = await import('html-to-image')
    const dataUrl = await htmlToImage.toJpeg(host, {
      quality: 0.95,
      backgroundColor,
      pixelRatio,
      width: totalWidth,
      height,
      style: {
        position: 'relative',
        left: '0',
        top: '0',
        right: 'auto',
        bottom: 'auto',
        opacity: '1',
        transform: 'none',
        margin: '0',
        width: `${totalWidth}px`,
        padding: `${marginPx}px`,
        boxSizing: 'border-box',
        backgroundColor,
        overflow: 'hidden',
        zIndex: '0',
      },
    })

    return {
      dataUrl,
      cssWidth: totalWidth,
      cssHeight: height,
      pixelRatio,
    }
  } finally {
    editor?.destroy()
    host.remove()
  }
}

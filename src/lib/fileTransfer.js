import { Editor } from '@tiptap/core'
import * as htmlToImage from 'html-to-image'
import { editorExtensions } from '../components/editor/extensions'

export function sanitizeFilename(name) {
  const base = (name || 'untitled').trim() || 'untitled'
  // eslint-disable-next-line no-control-regex -- strip control characters from filenames
  return base.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').slice(0, 80)
}

export function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function downloadText(filename, text, mime = 'text/plain;charset=utf-8') {
  downloadBlob(filename, new Blob([text], { type: mime }))
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** Convert stored Markdown to HTML body via TipTap (same extensions as the editor). */
export function markdownToHtml(markdown) {
  const editor = new Editor({
    extensions: editorExtensions,
    content: markdown || '',
    contentType: 'markdown',
  })
  const html = editor.getHTML()
  editor.destroy()
  return html
}

function remPx(rem) {
  const root = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
  return Math.round(rem * root)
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
  document.body.appendChild(host)

  const editor = new Editor({
    element: article,
    extensions: editorExtensions,
    content: page?.content || '',
    contentType: 'markdown',
    editable: false,
  })

  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))

  const height = Math.ceil(Math.max(host.scrollHeight, host.offsetHeight, marginPx * 2 + 1))

  try {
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
    editor.destroy()
    host.remove()
  }
}


export function wrapHtmlDocument(title, bodyHtml, pageWidth = 'standard') {
  const safeTitle = escapeHtml(title || 'Untitled')
  const widthCss =
    pageWidth === 'full'
      ? 'max-width: none; width: 100%;'
      : pageWidth === 'wide'
        ? 'max-width: 64rem;' /* matches app Wide (max-w-5xl) */
        : 'max-width: 48rem;' /* matches app Default (max-w-3xl) */
  const sidePad = pageWidth === 'full' ? '1.5rem' : '1.25rem'

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${safeTitle}</title>
  <style>
    :root { color-scheme: light dark; }
    body {
      font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif;
      ${widthCss}
      margin: 2.5rem auto;
      padding: 0 ${sidePad} 3rem;
      box-sizing: border-box;
      line-height: 1.65;
      color: #18181b;
      background: #fff;
    }
    @media (prefers-color-scheme: dark) {
      body { color: #f4f4f5; background: #09090b; }
      a { color: #60a5fa; }
      pre, code { background: #27272a; }
      blockquote { border-color: #3f3f46; color: #a1a1aa; }
      th, td { border-color: #3f3f46; }
      mark { background: #854d0e; color: #fef9c3; }
    }
    h1, h2, h3, h4, h5, h6 { line-height: 1.25; margin: 1.4em 0 0.5em; font-weight: 600; }
    h1 { font-size: 1.75em; }
    h2 { font-size: 1.4em; }
    h3 { font-size: 1.2em; }
    p { margin: 0 0 0.85em; }
    ul, ol { padding-left: 1.4em; margin: 0 0 0.85em; }
    blockquote {
      margin: 0 0 0.85em;
      padding-left: 1em;
      border-left: 3px solid #d4d4d8;
      color: #71717a;
    }
    pre {
      background: #f4f4f5;
      border-radius: 0.375rem;
      padding: 0.75em 1em;
      overflow-x: auto;
      font-size: 0.9em;
    }
    code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 0.9em;
    }
    :not(pre) > code {
      background: #f4f4f5;
      border-radius: 0.25rem;
      padding: 0.1em 0.35em;
    }
    a { color: #2563eb; }
    table { border-collapse: collapse; width: 100%; margin: 0 0 0.85em; }
    th, td { border: 1px solid #e4e4e7; padding: 0.4em 0.6em; }
    img {
      display: block;
      max-width: 100%;
      height: auto;
      margin: 0.85em 0;
      border-radius: 0.25rem;
    }
    mark {
      background: #fef08a;
      border-radius: 0.15em;
      padding: 0.05em 0.15em;
    }
    u { text-decoration: underline; }
  </style>
</head>
<body>
${bodyHtml}
</body>
</html>
`
}

export function exportMarkdown(page) {
  const name = sanitizeFilename(page?.title)
  downloadText(`${name}.md`, page?.content || '', 'text/markdown;charset=utf-8')
}

export function exportPlainText(page) {
  const name = sanitizeFilename(page?.title)
  downloadText(`${name}.txt`, page?.content || '', 'text/plain;charset=utf-8')
}

export function exportHtml(page, pageWidth = 'standard') {
  const name = sanitizeFilename(page?.title)
  const title = page?.title || 'Untitled'
  const body = markdownToHtml(page?.content || '')
  const doc = wrapHtmlDocument(title, body, pageWidth)
  downloadText(`${name}.html`, doc, 'text/html;charset=utf-8')
}

/** Title from a file name like "notes.md" → "notes" */
export function titleFromFilename(filename) {
  const base = (filename || '').split(/[/\\]/).pop() || ''
  const withoutExt = base.replace(/\.(md|txt|markdown|text)$/i, '')
  return withoutExt.trim() || 'Imported page'
}

/** Download every page as Markdown files inside a single zip archive. */
export async function exportAllPagesZip(pages) {
  const list = pages || []
  if (list.length === 0) return 0
  const { default: JSZip } = await import('jszip')
  const zip = new JSZip()
  const used = new Map()
  for (const page of list) {
    const original = sanitizeFilename(page?.title || 'untitled')
    const count = used.get(original) || 0
    used.set(original, count + 1)
    const name = count === 0 ? original : `${original}-${count + 1}`
    zip.file(`${name}.md`, page?.content || '')
  }
  const blob = await zip.generateAsync({ type: 'blob' })
  downloadBlob('blank-editor-pages.zip', blob)
  return list.length
}

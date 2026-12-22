import { markdownToSafeHtml } from './markdown'

export function sanitizeFilename(name) {
  let safe = baseSanitizeFilename(name)
  // slice(0, 80) can cut an emoji in half; drop a dangling high surrogate.
  const last = safe.charCodeAt(safe.length - 1)
  if (last >= 0xd800 && last <= 0xdbff) safe = safe.slice(0, -1)
  // Windows silently strips trailing dots/spaces and rejects reserved device names.
  safe = safe.replace(/[. ]+$/, '').replace(/^\.+/, '_')
  if (!safe) return 'untitled'
  if (/^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i.test(safe)) safe = `_${safe}`
  return safe
}

function baseSanitizeFilename(name) {
  const raw = name == null ? '' : String(name)
  const base = raw.trim() || 'untitled'
  // Strip filesystem-reserved chars, ASCII/C1 controls, DEL, and Unicode BiDi controls.
  // eslint-disable-next-line no-control-regex
  return base.replace(/[<>:"/\\|?*\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, '_').slice(0, 80)
}

export function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  try {
    link.click()
  } finally {
    if (link.parentNode) link.parentNode.removeChild(link)
    // Revoking synchronously can cancel the download in some browsers.
    setTimeout(() => URL.revokeObjectURL(url), 30000)
  }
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
    .replace(/'/g, '&#39;')
}

/** Convert stored Markdown to readable plain text without Markdown syntax or base64 blobs. */
export function markdownToPlainText(markdown) {
  return String(markdown || '')
    .replace(/\r\n?/g, '\n')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, (_, alt) => (alt ? `[${alt}]` : ''))
    .replace(/<img\b[^>]*>/gi, (tag) => {
      const altMatch = /\balt=(?:"([^"]*)"|'([^']*)')/i.exec(tag)
      const alt = altMatch ? (altMatch[1] || altMatch[2] || '').trim() : ''
      return alt ? `[${alt}]` : ''
    })
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
    .replace(/^```[^\n]*\n?([\s\S]*?)^```[ \t]*$/gm, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/(\*\*|__|~~|\+\+|==)/g, '')
    .replace(/(^|[^\w])\*([^*\n]+)\*(?!\w)/g, '$1$2')
    .replace(/(^|[^\w])_([^_\n]+)_(?!\w)/g, '$1$2')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** Convert stored Markdown to a sanitized HTML body (marked + DOMPurify). */
export function markdownToHtml(markdown) {
  return markdownToSafeHtml(markdown)
}

export function wrapHtmlDocument(title, bodyHtml, pageWidth = 'standard', lang = 'en') {
  const safeTitle = escapeHtml(title || 'Untitled')
  const safeLang = lang === 'pt-BR' ? 'pt-BR' : 'en'
  const widthCss =
    pageWidth === 'full'
      ? 'max-width: none; width: 100%;'
      : pageWidth === 'wide'
        ? 'max-width: 64rem;' /* matches app Wide (max-w-5xl) */
        : 'max-width: 51.25rem;' /* matches app Default (max-w-[820px]) */
  const sidePad = pageWidth === 'full' ? '1.5rem' : '1.25rem'

  return `<!DOCTYPE html>
<html lang="${safeLang}">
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
    img[data-align="center"] { margin-left: auto; margin-right: auto; }
    img[data-align="right"] { margin-left: auto; margin-right: 0; }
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
  downloadText(`${name}.txt`, markdownToPlainText(page?.content || ''), 'text/plain;charset=utf-8')
}

export function exportHtml(page, pageWidth = 'standard', lang = 'en') {
  const name = sanitizeFilename(page?.title)
  const title = page?.title || 'Untitled'
  const body = markdownToHtml(page?.content || '')
  const doc = wrapHtmlDocument(title, body, pageWidth, lang)
  downloadText(`${name}.html`, doc, 'text/html;charset=utf-8')
}

/** Title from a file name like "notes.md" → "notes" */
export function titleFromFilename(filename) {
  const base = (filename || '').split(/[/\\]/).pop() || ''
  const withoutExt = base.replace(/\.(md|txt|markdown|text)$/i, '')
  return withoutExt.trim() || 'Imported page'
}

/** Download every non-empty page as Markdown files inside a single zip archive. */
export async function exportAllPagesZip(pages) {
  const list = (pages || []).filter(
    (page) =>
      page &&
      (page.isCustomTitle || (page.title || '').trim() || (page.content || '').trim())
  )
  if (list.length === 0) return 0
  const { default: JSZip } = await import('jszip')
  const zip = new JSZip()
  const used = new Set()
  for (const page of list) {
    const original = sanitizeFilename(page?.title || 'untitled')
    // Case-insensitive: Windows/macOS extraction treats "A" and "a" as one file.
    let name = original
    for (let n = 2; used.has(name.toLowerCase()); n += 1) name = `${original}-${n}`
    used.add(name.toLowerCase())
    zip.file(`${name}.md`, page?.content || '')
  }
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' })
  downloadBlob('blank-editor-pages.zip', blob)
  return list.length
}

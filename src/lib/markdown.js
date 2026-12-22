import TurndownService from 'turndown'
import { gfm } from 'turndown-plugin-gfm'
import { marked } from 'marked'
import DOMPurify from 'dompurify'

const turndown = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced',
  bulletListMarker: '-',
})
turndown.use(gfm)
turndown.remove(['script', 'style', 'noscript'])
// Keep marks that TipTap serializes with custom syntax when pasting HTML.
turndown.addRule('underline', {
  filter: ['u'],
  replacement: (content) => (content.trim() ? `++${content}++` : content),
})
turndown.addRule('highlight', {
  filter: ['mark'],
  replacement: (content) => (content.trim() ? `==${content}==` : content),
})

// TipTap serializes underline as ++text++ and highlight as ==text==; teach marked both.
// Allow single occurrences of the marker char inside (e.g. "++1 + 1++", "==a = b==").
function markedPairExtension(name, marker, tag) {
  const ch = marker[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const escaped = ch + ch
  const pattern = new RegExp(`^${escaped}((?:[^${ch}\\n]|${ch}(?!${ch}))+?)${escaped}`)
  return {
    name,
    level: 'inline',
    start(src) {
      const index = src.indexOf(marker)
      return index === -1 ? undefined : index
    },
    tokenizer(src) {
      const match = pattern.exec(src)
      if (!match) return undefined
      return {
        type: name,
        raw: match[0],
        text: match[1],
        tokens: this.lexer.inlineTokens(match[1]),
      }
    },
    renderer(token) {
      return `<${tag}>${this.parser.parseInline(token.tokens)}</${tag}>`
    },
  }
}

marked.use({
  extensions: [
    markedPairExtension('underline', '++', 'u'),
    markedPairExtension('highlight', '==', 'mark'),
  ],
})
marked.setOptions({ gfm: true, breaks: false })

const PURIFY_CONFIG = {
  USE_PROFILES: { html: true },
  FORBID_TAGS: [
    'style',
    'form',
    'button',
    'textarea',
    'select',
    'option',
    'label',
    'fieldset',
    'legend',
    'datalist',
    'video',
    'audio',
    'marquee',
    'object',
    'embed',
    'iframe',
  ],
  FORBID_ATTR: ['style', 'class', 'id', 'name'],
  ADD_ATTR: ['data-align', 'data-offset'],
}

let purifyHookInstalled = false
function ensurePurifyHooks() {
  if (purifyHookInstalled || typeof DOMPurify?.addHook !== 'function') return
  purifyHookInstalled = true
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    const tag = node.tagName ? node.tagName.toLowerCase() : ''
    if (tag === 'input') {
      if ((node.getAttribute('type') || '').toLowerCase() !== 'checkbox') {
        node.remove()
        return
      }
      node.setAttribute('disabled', '')
    }
    if (tag === 'img') {
      const src = (node.getAttribute('src') || '').trim().toLowerCase()
      if (src.startsWith('data:image/svg+xml') || src.startsWith('javascript:')) {
        node.removeAttribute('src')
      }
    }
    if (tag === 'a' && node.hasAttribute('href')) {
      node.setAttribute('rel', 'noopener noreferrer')
    }
  })
}

/**
 * Markdown to sanitized HTML for previews and HTML exports. Rendering with
 * marked avoids booting a full editor instance just to display read-only text,
 * and DOMPurify strips any unsafe markup from raw HTML embedded in the page.
 */
export function markdownToSafeHtml(markdown) {
  try {
    ensurePurifyHooks()
    const html = marked.parse(markdown || '')
    return DOMPurify.sanitize(typeof html === 'string' ? html : '', PURIFY_CONFIG)
  } catch {
    return ''
  }
}

/**
 * Sanitized HTML for read-only previews with wide <table> elements wrapped via
 * DOM manipulation (never regex) so attribute values can never break markup.
 */
export function markdownToPreviewHtml(markdown) {
  const safe = markdownToSafeHtml(markdown)
  if (!safe || !safe.includes('<table') || typeof document === 'undefined') return safe
  const template = document.createElement('template')
  template.innerHTML = safe
  const tables = template.content.querySelectorAll('table')
  for (const table of tables) {
    if (!table.parentNode) continue
    const wrapper = document.createElement('div')
    wrapper.className = 'w-full max-w-full overflow-x-auto'
    table.parentNode.insertBefore(wrapper, table)
    wrapper.appendChild(table)
  }
  return template.innerHTML
}

/** Unwrap a whole-document Markdown fence only if no inner closing fence breaks it. */
export function unwrapWholeDocumentMarkdownFence(text) {
  const trimmed = String(text || '').trim()
  const fence = /^(`{3,}|~{3,})(?:markdown|md)[ \t]*\n([\s\S]*?)\n\1[ \t]*$/i.exec(trimmed)
  if (!fence) return null
  const fenceChar = fence[1][0]
  const fenceLen = fence[1].length
  const inner = fence[2]
  const innerFenceRe = new RegExp(`^[ \\t]*${fenceChar === '`' ? '`' : '~'}{${fenceLen},}[ \\t]*$`, 'm')
  if (innerFenceRe.test(inner)) return null
  return inner
}

/** Normalize pasted Markdown source and unwrap a whole-document Markdown fence. */
export function normalizePastedMarkdown(raw) {
  const text = String(raw || '').replace(/\r\n?/g, '\n')
  const unwrapped = unwrapWholeDocumentMarkdownFence(text)
  return unwrapped !== null ? unwrapped : text
}

const DIVIDER_LINE = /^[-*_](\s*[-*_]){2,}\s*$/
const FENCE_LINE = /^\s*(`{3,}|~{3,})/

export function htmlToMarkdown(html) {
  if (!html || !html.trim()) return ''
  try {
    return turndown.turndown(html).trim()
  } catch {
    return ''
  }
}

const RICH_HTML_SELECTOR =
  'a[href], strong, b, em, i, u, s, del, mark, h1, h2, h3, h4, h5, h6, ul, ol, li, table, blockquote, img, hr'

/**
 * True when clipboard HTML carries formatting worth converting to Markdown.
 * Plain/monospace wrappers (pre, code, span, div, p, br) carry the user's raw
 * Markdown source; running those through Turndown would escape headings,
 * backticks and underscores instead of pasting the text as-is.
 */
export function htmlHasRichFormatting(html) {
  if (!html || typeof html !== 'string') return false
  if (typeof DOMParser === 'undefined') return true
  const doc = new DOMParser().parseFromString(html, 'text/html')
  return Boolean(doc.body.querySelector(RICH_HTML_SELECTOR))
}

export function stripMarkdownForCount(markdown) {
  if (!markdown) return ''
  return markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]+`/g, ' ')
    .replace(/<img\b[^>]*>/gi, (tag) => {
      const altMatch = /\balt=(?:"([^"]*)"|'([^']*)')/i.exec(tag)
      return altMatch ? ` ${altMatch[1] || altMatch[2] || ''} ` : ' '
    })
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+\[[ xX]\]\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\+\+|==/g, ' ')
    .replace(/(?<![\p{L}\p{N}])_+|_+(?![\p{L}\p{N}])/gu, ' ')
    .replace(/[*~>`|#]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function countWordsFromPlainText(text) {
  const plain = (text || '').trim()
  if (!plain) return 0
  return plain.split(/\s+/).filter((w) => w.length > 0).length
}

export function countWordsFromMarkdown(markdown) {
  return countWordsFromPlainText(stripMarkdownForCount(markdown))
}

/**
 * Title derived from the first non-empty line that is not a divider or image tag.
 * Headings keep their full text (minus markers and a trailing period);
 * plain lines keep the first four words and are capped at maxLen with "...".
 * Returns an empty string when there is nothing to derive.
 */
export function titleFromMarkdown(markdown, maxLen = 32) {
  const lines = (markdown || '').split('\n')
  let first = ''
  for (const raw of lines) {
    const cleaned = raw
      .replace(/<img\b[^>]*>/gi, '')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .trim()
    if (cleaned.length > 0 && !DIVIDER_LINE.test(cleaned) && !FENCE_LINE.test(cleaned)) {
      first = cleaned
      break
    }
  }
  if (!first) return ''
  const unwrapped = first
    .replace(/\+\+((?:[^+\n]|\+(?!\+))+?)\+\+/g, '$1')
    .replace(/==((?:[^=\n]|=(?!=))+?)==/g, '$1')
  if (/^#{1,6}/.test(unwrapped)) {
    return unwrapped
      .replace(/^#{1,6}\s*/, '')
      .replace(/\s+/g, ' ')
      .replace(/\.$/, '')
      .trim()
  }
  const words = unwrapped
    .replace(/[.,;:!?](\s|$)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 4)
    .join(' ')
  return words.length > maxLen ? `${words.slice(0, maxLen).trimEnd()}...` : words
}

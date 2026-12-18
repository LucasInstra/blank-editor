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
function markedPairExtension(name, marker, tag) {
  const escaped = marker
    .split('')
    .map((ch) => ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('')
  const pattern = new RegExp(`^${escaped}([^${marker[0]}\\n]+?)${escaped}`)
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

/**
 * Markdown to sanitized HTML for previews and HTML exports. Rendering with
 * marked avoids booting a full editor instance just to display read-only text,
 * and DOMPurify strips any unsafe markup from raw HTML embedded in the page.
 */
export function markdownToSafeHtml(markdown) {
  try {
    const html = marked.parse(markdown || '')
    return DOMPurify.sanitize(typeof html === 'string' ? html : '', {
      FORBID_TAGS: ['style', 'form', 'button', 'textarea', 'select', 'option'],
      FORBID_ATTR: ['style'],
    })
  } catch {
    return ''
  }
}

/** Normalize pasted Markdown source and unwrap a whole-document Markdown fence. */
export function normalizePastedMarkdown(raw) {
  const text = String(raw || '').replace(/\r\n?/g, '\n')
  const trimmed = text.trim()
  const fence = /^(`{3,}|~{3,})(?:markdown|md)[ \t]*\n([\s\S]*?)\n\1[ \t]*$/i.exec(trimmed)
  if (fence) return fence[2]
  return text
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
 * Title derived from the first non-empty line that is not a divider.
 * Headings keep their full text (minus markers and a trailing period);
 * plain lines keep the first four words and are capped at maxLen with "...".
 * Returns an empty string when there is nothing to derive.
 */
export function titleFromMarkdown(markdown, maxLen = 32) {
  const lines = (markdown || '').split('\n')
  let first = ''
  for (const raw of lines) {
    const line = raw.trim()
    if (line.length > 0 && !DIVIDER_LINE.test(line) && !FENCE_LINE.test(line)) {
      first = line
      break
    }
  }
  if (!first) return ''
  const unwrapped = first
    .replace(/\+\+([^+\n]+?)\+\+/g, '$1')
    .replace(/==([^=\n]+?)==/g, '$1')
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

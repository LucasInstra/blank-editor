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

// TipTap serializes underline as ++text++; teach marked the same syntax.
const underlineExtension = {
  name: 'underline',
  level: 'inline',
  start(src) {
    const index = src.indexOf('++')
    return index === -1 ? undefined : index
  },
  tokenizer(src) {
    const match = /^\+\+([^+\n]+?)\+\+/.exec(src)
    if (!match) return undefined
    return {
      type: 'underline',
      raw: match[0],
      text: match[1],
      tokens: this.lexer.inlineTokens(match[1]),
    }
  },
  renderer(token) {
    return `<u>${this.parser.parseInline(token.tokens)}</u>`
  },
}

marked.use({ extensions: [underlineExtension] })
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

const DIVIDER_LINE = /^[-*_](\s*[-*_]){2,}\s*$/

export function htmlToMarkdown(html) {
  if (!html || !html.trim()) return ''
  try {
    return turndown.turndown(html).trim()
  } catch {
    return ''
  }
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
    .replace(/[*_~>`|#]/g, ' ')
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
    if (line.length > 0 && !DIVIDER_LINE.test(line)) {
      first = line
      break
    }
  }
  if (!first) return ''
  if (/^#{1,6}/.test(first)) {
    return first
      .replace(/^#{1,6}\s*/, '')
      .replace(/\s+/g, ' ')
      .replace(/\.$/, '')
      .trim()
  }
  const words = first
    .replace(/[.,;:!?](\s|$)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 4)
    .join(' ')
  return words.length > maxLen ? `${words.slice(0, maxLen).trimEnd()}...` : words
}

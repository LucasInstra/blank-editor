import TurndownService from 'turndown'
import { gfm } from 'turndown-plugin-gfm'

const turndown = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced',
  bulletListMarker: '-',
})
turndown.use(gfm)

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

export function titleFromMarkdown(markdown, maxLen = 30) {
  const firstLine = (markdown || '').split('\n')[0] || ''
  const withoutHeading = firstLine.replace(/^#{1,6}\s+/, '').trim()
  if (!withoutHeading) return 'Untitled Page'
  return withoutHeading.substring(0, maxLen)
}

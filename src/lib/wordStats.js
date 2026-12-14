import { stripMarkdownForCount } from './markdown.js'

export const WORDS_PER_MINUTE = 225

/** Stats for a markdown document or plain-text selection. */
export function getTextStats(markdown) {
  const plain = stripMarkdownForCount(markdown || '').trim()
  const words = plain ? plain.split(/\s+/).filter(Boolean) : []
  let characterCount = 0
  for (const word of words) characterCount += word.length
  return {
    wordCount: words.length,
    characterCount,
    readingTime: Math.ceil(words.length / WORDS_PER_MINUTE),
  }
}

/** Stats for a substring of plain text (used for the selection counter). */
export function getPlainTextStats(text) {
  const plain = (text || '').trim()
  const words = plain ? plain.split(/\s+/).filter(Boolean) : []
  let characterCount = 0
  for (const word of words) characterCount += word.length
  return {
    wordCount: words.length,
    characterCount,
    readingTime: Math.ceil(words.length / WORDS_PER_MINUTE),
  }
}

export function formatStatLabel(statKey, value) {
  if (statKey === 'readingTime') return `~${value}m reading time`
  const unit = statKey === 'characterCount' ? 'character' : 'word'
  const label = value === 1 ? unit : `${unit}s`
  return `${value.toLocaleString()} ${label}`
}

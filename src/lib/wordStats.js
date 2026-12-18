import { stripMarkdownForCount } from './markdown.js'

export const WORDS_PER_MINUTE = 225

// Han, Hiragana and Katakana are written without spaces: count each character as a word.
const CJK_CHAR = /[\u{3040}-\u{30ff}\u{3400}-\u{4dbf}\u{4e00}-\u{9fff}\u{f900}-\u{faff}]/gu

function splitWords(plain) {
  if (!plain) return []
  return plain.replace(CJK_CHAR, ' $& ').split(/\s+/).filter(Boolean)
}

/** Stats for a markdown document or plain-text selection. */
export function getTextStats(markdown) {
  const plain = stripMarkdownForCount(markdown || '').trim()
  const words = splitWords(plain)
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
  const words = splitWords(plain)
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

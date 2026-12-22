import { stripMarkdownForCount } from './markdown.js'

export const WORDS_PER_MINUTE = 225

// Han (incl. Ext B-G), Hiragana, Katakana (incl. Halfwidth) are written without spaces.
const CJK_CHAR =
  /[\u{3040}-\u{30ff}\u{3400}-\u{4dbf}\u{4e00}-\u{9fff}\u{f900}-\u{faff}\u{ff65}-\u{ff9f}\u{20000}-\u{323af}]/gu

function splitWords(plain) {
  if (!plain) return []
  return plain.replace(CJK_CHAR, ' $& ').split(/\s+/).filter(Boolean)
}

function countCodePoints(word) {
  let count = 0
  for (const _ of word) count += 1
  return count
}

/** Stats for a markdown document or plain-text selection. */
export function getTextStats(markdown) {
  const plain = stripMarkdownForCount(markdown || '').trim()
  const words = splitWords(plain)
  let characterCount = 0
  for (const word of words) characterCount += countCodePoints(word)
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
  for (const word of words) characterCount += countCodePoints(word)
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

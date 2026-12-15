function getLineBounds(value, start, end) {
  const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1
  let lineEnd = value.indexOf('\n', end)
  if (lineEnd === -1) lineEnd = value.length
  return { lineStart, lineEnd }
}

function linesOfRange(value, start, end) {
  const firstStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1
  let lastIndex = end
  if (end > start && value[end - 1] === '\n') lastIndex = end - 1
  let lastEnd = value.indexOf('\n', lastIndex)
  if (lastEnd === -1) lastEnd = value.length
  return { blockStart: firstStart, blockEnd: lastEnd }
}

export function normalizeLinkUrl(raw) {
  const trimmed = (raw || '').trim()
  if (!trimmed) return ''
  if (trimmed.startsWith('//')) return `https:${trimmed}`
  if (/^(https?:|mailto:|tel:|#|\/)/i.test(trimmed)) return trimmed
  return `https://${trimmed}`
}

/** Toggle inline Markdown markers around the selection or at the caret. */
export function toggleInlineMarkdown(value, start, end, marker, closeMarker = marker) {
  const selected = value.slice(start, end)
  if (start === end) {
    const before = value.slice(Math.max(0, start - marker.length), start)
    const after = value.slice(end, end + closeMarker.length)
    if (before === marker && after === closeMarker) {
      const next = value.slice(0, start - marker.length) + value.slice(end + closeMarker.length)
      return { value: next, selectionStart: start - marker.length, selectionEnd: start - marker.length }
    }
    const next = value.slice(0, start) + marker + closeMarker + value.slice(end)
    const caret = start + marker.length
    return { value: next, selectionStart: caret, selectionEnd: caret }
  }
  if (
    selected.length >= marker.length + closeMarker.length &&
    selected.startsWith(marker) &&
    selected.endsWith(closeMarker)
  ) {
    const inner = selected.slice(marker.length, selected.length - closeMarker.length)
    const next = value.slice(0, start) + inner + value.slice(end)
    return { value: next, selectionStart: start, selectionEnd: start + inner.length }
  }
  const before = value.slice(0, start)
  const after = value.slice(end)
  if (before.endsWith(marker) && after.startsWith(closeMarker)) {
    const next =
      value.slice(0, start - marker.length) +
      selected +
      value.slice(end + closeMarker.length)
    return {
      value: next,
      selectionStart: start - marker.length,
      selectionEnd: end - marker.length,
    }
  }
  const next = value.slice(0, start) + marker + selected + closeMarker + value.slice(end)
  return {
    value: next,
    selectionStart: start + marker.length,
    selectionEnd: end + marker.length,
  }
}

const PREFIX_PATTERNS = {
  bullet: { any: /^(\s*)[-*+]\s+/, exact: /^(\s*)[-*+]\s+/ },
  ordered: { any: /^(\s*)\d+[.)]\s+/, exact: /^(\s*)\d+[.)]\s+/ },
  quote: { any: /^(\s*)>\s?/, exact: /^(\s*)>\s?/ },
}

function removeBlockPrefix(line) {
  return line
    .replace(/^(\s*)(?:#{1,6}\s+)/, '$1')
    .replace(/^(\s*)(?:[-*+]|\d+[.)])\s+/, '$1')
    .replace(/^(\s*)>\s?/, '$1')
    .replace(/^(\s*)\[[ xX]\]\s+/, '$1')
}

/** Toggle a heading/list/quote prefix on every line touched by the selection. */
export function toggleBlockMarkdown(value, start, end, type, level = 1) {
  const { blockStart, blockEnd } = linesOfRange(value, start, end)
  const block = value.slice(blockStart, blockEnd)
  const lines = block.split('\n')
  let active = false
  if (type === 'heading') {
    const exact = new RegExp(`^\\s*#{${level}}\\s+`)
    active = lines.every((line) => exact.test(line))
  } else {
    active = lines.every((line) => PREFIX_PATTERNS[type].exact.test(line))
  }

  const nextLines = lines.map((line, index) => {
    if (active) {
      if (type === 'heading') return line.replace(new RegExp(`^(\\s*)#{${level}}\\s+`), '$1')
      return line.replace(PREFIX_PATTERNS[type].exact, '$1')
    }
    const indentMatch = /^(\s*)/.exec(line)
    const indent = indentMatch ? indentMatch[1] : ''
    let body = removeBlockPrefix(line).slice(indent.length)
    if (type === 'heading') return `${indent}${'#'.repeat(level)} ${body}`
    if (type === 'bullet') return `${indent}- ${body}`
    if (type === 'ordered') return `${indent}${index + 1}. ${body}`
    if (type === 'quote') return `${indent}> ${body}`
    return line
  })
  const nextBlock = nextLines.join('\n')
  const next = value.slice(0, blockStart) + nextBlock + value.slice(blockEnd)
  return {
    value: next,
    selectionStart: blockStart,
    selectionEnd: blockStart + nextBlock.length,
  }
}

export function insertMarkdownLink(value, start, end, text, rawHref) {
  const href = normalizeLinkUrl(rawHref)
  const selected = value.slice(start, end)
  const label = (text || '').trim() || selected || href
  if (!href || !label) {
    return { value, selectionStart: start, selectionEnd: end }
  }
  const snippet = `[${label}](${href})`
  const next = value.slice(0, start) + snippet + value.slice(end)
  return {
    value: next,
    selectionStart: start + 1,
    selectionEnd: start + 1 + label.length,
  }
}

function isWrapped(value, start, end, marker, closeMarker = marker) {
  const selected = value.slice(start, end)
  if (start !== end && selected.startsWith(marker) && selected.endsWith(closeMarker)) return true
  const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1
  let lineEnd = value.indexOf('\n', end)
  if (lineEnd === -1) lineEnd = value.length
  const before = value.slice(lineStart, start)
  const after = value.slice(end, lineEnd)
  const beforeIndex = before.lastIndexOf(marker)
  const afterIndex = after.indexOf(closeMarker)
  if (beforeIndex === -1 || afterIndex === -1) return false
  if (marker === '*') {
    const trailing = /(\*+)$/.exec(before)?.[1].length || 0
    const leading = /^(\*+)/.exec(after)?.[1].length || 0
    if (trailing >= 2 && leading >= 2) return trailing % 2 === 1 && leading % 2 === 1
  }
  return true
}

function isLinkActive(value, start, end) {
  const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1
  let lineEnd = value.indexOf('\n', end)
  if (lineEnd === -1) lineEnd = value.length
  const line = value.slice(lineStart, lineEnd)
  const relativeStart = start - lineStart
  const relativeEnd = end - lineStart
  const linkRe = /!?\[[^\]\n]*\]\([^)\n]*\)/g
  let match
  while ((match = linkRe.exec(line))) {
    const from = match.index
    const to = match.index + match[0].length
    if (relativeStart === relativeEnd) {
      if (relativeStart >= from && relativeStart <= to) return true
    } else if (relativeStart < to && relativeEnd > from) {
      return true
    }
  }
  return false
}

export function getMarkdownFormatState(value, start, end) {
  const { lineStart, lineEnd } = getLineBounds(value, start, end)
  const line = value.slice(lineStart, lineEnd)
  return {
    bold: isWrapped(value, start, end, '**') || isWrapped(value, start, end, '__'),
    italic: isWrapped(value, start, end, '*') || isWrapped(value, start, end, '_'),
    underline: isWrapped(value, start, end, '++'),
    strike: isWrapped(value, start, end, '~~'),
    code: isWrapped(value, start, end, '`'),
    link: isLinkActive(value, start, end),
    h1: /^\s*#\s+/.test(line),
    h2: /^\s*##\s+/.test(line),
    h3: /^\s*###\s+/.test(line),
    bulletList: /^\s*[-*+]\s+/.test(line),
    orderedList: /^\s*\d+[.)]\s+/.test(line),
    blockquote: /^\s*>\s?/.test(line),
  }
}

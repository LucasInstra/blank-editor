const MARKDOWN_IMAGE_RE = /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g

export function safeImageAlt(alt) {
  return String(alt ?? '').replace(/[[\]]/g, '')
}

export function markdownImageMarkup(src, alt = '') {
  return `![${safeImageAlt(alt)}](${src})`
}

/** Find Markdown image snippets and their source ranges. */
export function findMarkdownImages(markdown) {
  const text = String(markdown || '')
  if (!text.includes('![')) return []
  const pattern = new RegExp(MARKDOWN_IMAGE_RE.source, 'g')
  const images = []
  let match
  while ((match = pattern.exec(text))) {
    images.push({
      start: match.index,
      end: match.index + match[0].length,
      alt: match[1] || '',
      src: match[2],
      raw: match[0],
    })
  }
  return images
}

/** Replace a Markdown image target, falling back to matching its raw text. */
export function replaceMarkdownImage(markdown, target, newSrc, newAlt) {
  const text = String(markdown || '')
  if (!target || !newSrc) return text
  const alt = newAlt === undefined ? target.alt || '' : newAlt
  const replacement = markdownImageMarkup(newSrc, alt)
  if (
    typeof target.start === 'number' &&
    typeof target.end === 'number' &&
    text.slice(target.start, target.end).startsWith('![')
  ) {
    return text.slice(0, target.start) + replacement + text.slice(target.end)
  }
  const raw = target.raw || markdownImageMarkup(target.src, target.alt || '')
  const index = raw ? text.indexOf(raw) : -1
  if (index < 0) return text
  return text.slice(0, index) + replacement + text.slice(index + raw.length)
}

/** Remove a Markdown image target and trim excess blank space around it. */
export function removeMarkdownImage(markdown, target) {
  const text = String(markdown || '')
  if (!target) return text
  let start = target.start
  let end = target.end
  if (
    typeof start !== 'number' ||
    typeof end !== 'number' ||
    !text.slice(start, end).startsWith('![')
  ) {
    const raw = target.raw || ''
    const index = raw ? text.indexOf(raw) : -1
    if (index < 0) return text
    start = index
    end = index + raw.length
  }
  const joined = (text.slice(0, start) + text.slice(end)).replace(/\n{3,}/g, '\n\n')
  return joined.replace(/^\n+/, '').replace(/\n+$/, '')
}

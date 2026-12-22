const SYNTAX = 'md-syntax'
// Avoid running inline regexes over giant single lines (e.g. broken base64 image URIs).
const MAX_INLINE_HIGHLIGHT_LEN = 12000

function mergeClass(base, extra) {
  if (!base) return extra || ''
  if (!extra) return base
  return `${base} ${extra}`
}

function pushToken(tokens, text, className = '') {
  if (!text) return
  const last = tokens[tokens.length - 1]
  if (last && last.className === className) {
    last.text += text
  } else {
    tokens.push({ text, className })
  }
}

function isWordChar(ch) {
  return Boolean(ch) && /[\p{L}\p{N}]/u.test(ch)
}

// Sticky (/y) regexes match at exact lastIndex with zero substring allocations.
const INLINE_RULES_BY_CHAR = {
  '`': [
    {
      name: 'code',
      regex: /(`+)([^`\n]*?)\1/y,
      render(tokens, match, base) {
        pushToken(tokens, match[1], SYNTAX)
        pushToken(tokens, match[2], mergeClass(base, 'md-code'))
        pushToken(tokens, match[1], SYNTAX)
      },
    },
  ],
  '!': [
    {
      name: 'image',
      regex: /!\[([^\]\n]*)\]\(([^)\n]*)\)/y,
      render(tokens, match, base) {
        pushToken(tokens, '![', SYNTAX)
        pushToken(tokens, match[1], base)
        pushToken(tokens, '](', SYNTAX)
        pushToken(tokens, match[2], SYNTAX)
        pushToken(tokens, ')', SYNTAX)
      },
    },
  ],
  '[': [
    {
      name: 'link',
      regex: /\[([^\]\n]*)\]\(([^)\n]*)\)/y,
      render(tokens, match, base, tokenize) {
        pushToken(tokens, '[', SYNTAX)
        tokenize(match[1], mergeClass(base, 'md-link'))
        pushToken(tokens, '](', SYNTAX)
        pushToken(tokens, match[2], SYNTAX)
        pushToken(tokens, ')', SYNTAX)
      },
    },
  ],
  '*': [
    {
      name: 'bold',
      regex: /(\*\*)(?=\S)([\s\S]*?\S)\1/y,
      render(tokens, match, base, tokenize) {
        pushToken(tokens, match[1], SYNTAX)
        tokenize(match[2], mergeClass(base, 'md-bold'))
        pushToken(tokens, match[1], SYNTAX)
      },
    },
    {
      name: 'italic',
      regex: /(\*)(?=\S)([^\n]*?\S)\1/y,
      allow(match, index, source) {
        if (source.startsWith('**', index)) return false
        const afterIndex = index + match[0].length
        if (source[afterIndex] === '*') return false
        return true
      },
      render(tokens, match, base, tokenize) {
        pushToken(tokens, match[1], SYNTAX)
        tokenize(match[2], mergeClass(base, 'md-italic'))
        pushToken(tokens, match[1], SYNTAX)
      },
    },
  ],
  _: [
    {
      name: 'bold',
      regex: /(__)(?=\S)([\s\S]*?\S)\1/y,
      allow(match, index, source) {
        const before = source[index - 1]
        const after = source[index + match[0].length]
        return !isWordChar(before) && !isWordChar(after)
      },
      render(tokens, match, base, tokenize) {
        pushToken(tokens, match[1], SYNTAX)
        tokenize(match[2], mergeClass(base, 'md-bold'))
        pushToken(tokens, match[1], SYNTAX)
      },
    },
    {
      name: 'italic',
      regex: /(_)(?=\S)([^\n]*?\S)\1/y,
      allow(match, index, source) {
        if (source.startsWith('__', index)) return false
        const before = source[index - 1]
        const after = source[index + match[0].length]
        return !isWordChar(before) && !isWordChar(after)
      },
      render(tokens, match, base, tokenize) {
        pushToken(tokens, match[1], SYNTAX)
        tokenize(match[2], mergeClass(base, 'md-italic'))
        pushToken(tokens, match[1], SYNTAX)
      },
    },
  ],
  '~': [
    {
      name: 'strike',
      regex: /~~(?=\S)([\s\S]*?\S)~~/y,
      render(tokens, match, base, tokenize) {
        pushToken(tokens, '~~', SYNTAX)
        tokenize(match[1], mergeClass(base, 'md-strike'))
        pushToken(tokens, '~~', SYNTAX)
      },
    },
  ],
  '+': [
    {
      name: 'underline',
      regex: /\+\+(?=\S)([\s\S]*?\S)\+\+/y,
      render(tokens, match, base, tokenize) {
        pushToken(tokens, '++', SYNTAX)
        tokenize(match[1], mergeClass(base, 'md-underline'))
        pushToken(tokens, '++', SYNTAX)
      },
    },
  ],
  '=': [
    {
      name: 'highlight',
      regex: /==(?=\S)([\s\S]*?\S)==/y,
      render(tokens, match, base, tokenize) {
        pushToken(tokens, '==', SYNTAX)
        tokenize(match[1], mergeClass(base, 'md-highlight'))
        pushToken(tokens, '==', SYNTAX)
      },
    },
  ],
  '<': [
    {
      name: 'html',
      regex: /<\/?[a-zA-Z][^>\n]*>/y,
      render(tokens, match) {
        pushToken(tokens, match[0], SYNTAX)
      },
    },
  ],
}

function tokenizeInline(text, base = '', tokens = []) {
  if (!text) return tokens
  if (text.length > MAX_INLINE_HIGHLIGHT_LEN) {
    // Fast-path complete image/HTML-image lines (e.g. embedded base64 images).
    if (
      (text.startsWith('![') && text.endsWith(')')) ||
      (text.startsWith('<img') && text.endsWith('>'))
    ) {
      pushToken(tokens, text, SYNTAX)
      return tokens
    }
    pushToken(tokens, text, base)
    return tokens
  }
  let index = 0
  let plainStart = 0
  const flushPlain = (end) => {
    if (end > plainStart) {
      pushToken(tokens, text.slice(plainStart, end), base)
    }
  }
  while (index < text.length) {
    const rules = INLINE_RULES_BY_CHAR[text[index]]
    let matched = false
    if (rules) {
      for (const rule of rules) {
        rule.regex.lastIndex = index
        const match = rule.regex.exec(text)
        if (!match) continue
        if (rule.allow && !rule.allow(match, index, text)) continue
        flushPlain(index)
        rule.render(tokens, match, base, (inner, innerBase) => {
          tokenizeInline(inner, innerBase, tokens)
        })
        index += match[0].length
        plainStart = index
        matched = true
        break
      }
    }
    if (!matched) index += 1
  }
  flushPlain(text.length)
  return tokens
}

const HEADING_RE = /^(\s{0,3})(#{1,6})([ \t]+)(.*)$/
const QUOTE_RE = /^(\s*(?:>\s?)+)(.*)$/
const LIST_RE = /^(\s*)([-*+]|\d+[.)])([ \t]+)(\[[ xX]\][ \t]+)?(.*)$/
const RULE_RE = /^\s{0,3}(?:(-\s*){3,}|(\*\s*){3,}|(_\s*){3,})$/
const FENCE_RE = /^\s{0,3}(`{3,}|~{3,})(.*)$/
const TABLE_SEPARATOR_RE = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)+\|?\s*$/

function isOpeningFence(fenceMatch) {
  if (!fenceMatch) return false
  // Per CommonMark, a backtick fence info string cannot contain backticks
  // (so single-line inline code like ```code``` does not open a fenced block).
  if (fenceMatch[1][0] === '`' && fenceMatch[2].includes('`')) return false
  return true
}

function tokenizeTableLine(line, tokens) {
  const parts = line.split('|')
  parts.forEach((part, index) => {
    if (index > 0) pushToken(tokens, '|', SYNTAX)
    if (part) {
      if (TABLE_SEPARATOR_RE.test(line)) {
        pushToken(tokens, part, SYNTAX)
      } else {
        const inline = tokenizeInline(part)
        inline.forEach((token) => pushToken(tokens, token.text, token.className))
      }
    }
  })
}

function tokenizeLine(line, tokens) {
  if (!line) return
  if (RULE_RE.test(line)) {
    pushToken(tokens, line, SYNTAX)
    return
  }
  const heading = HEADING_RE.exec(line)
  if (heading) {
    pushToken(tokens, heading[1], '')
    pushToken(tokens, heading[2], SYNTAX)
    pushToken(tokens, heading[3], '')
    tokenizeInline(heading[4], 'md-heading', tokens)
    return
  }
  const quote = QUOTE_RE.exec(line)
  if (quote) {
    pushToken(tokens, quote[1], SYNTAX)
    tokenizeInline(quote[2], '', tokens)
    return
  }
  const list = LIST_RE.exec(line)
  if (list) {
    pushToken(tokens, list[1], '')
    pushToken(tokens, list[2], SYNTAX)
    pushToken(tokens, list[3], '')
    if (list[4]) pushToken(tokens, list[4], SYNTAX)
    tokenizeInline(list[5], '', tokens)
    return
  }
  if (line.includes('|') && /^\s*\|.*\|\s*$/.test(line)) {
    tokenizeTableLine(line, tokens)
    return
  }
  tokenizeInline(line, '', tokens)
}

/**
 * Split Markdown source into styled tokens that reconstruct the input exactly.
 * Used for the syntax-highlighted layer behind the Markdown mode textarea.
 */
export function tokenizeMarkdown(source) {
  const text = String(source || '')
  if (!text) return []
  const lines = text.split('\n')
  const tokens = []
  let fence = null
  lines.forEach((line, index) => {
    const fenceMatch = FENCE_RE.exec(line)
    if (fence) {
      pushToken(tokens, line, SYNTAX)
      if (
        fenceMatch &&
        fenceMatch[1][0] === fence[0] &&
        fenceMatch[1].length >= fence.length &&
        !fenceMatch[2].trim()
      ) {
        fence = null
      }
    } else if (isOpeningFence(fenceMatch)) {
      pushToken(tokens, line, SYNTAX)
      fence = fenceMatch[1]
    } else {
      tokenizeLine(line, tokens)
    }
    if (index < lines.length - 1) pushToken(tokens, '\n', '')
  })
  return tokens
}

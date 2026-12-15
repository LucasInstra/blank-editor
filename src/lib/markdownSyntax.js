const SYNTAX = 'md-syntax'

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

const INLINE_RULES = [
  {
    name: 'code',
    regex: /^(`+)([^`\n]*?)\1/,
    render(tokens, match, base) {
      pushToken(tokens, match[1], SYNTAX)
      pushToken(tokens, match[2], mergeClass(base, 'md-code'))
      pushToken(tokens, match[1], SYNTAX)
    },
  },
  {
    name: 'image',
    regex: /^!\[([^\]\n]*)\]\(([^)\n]*)\)/,
    render(tokens, match, base) {
      pushToken(tokens, '![', SYNTAX)
      pushToken(tokens, match[1], base)
      pushToken(tokens, '](', SYNTAX)
      pushToken(tokens, match[2], SYNTAX)
      pushToken(tokens, ')', SYNTAX)
    },
  },
  {
    name: 'link',
    regex: /^\[([^\]\n]*)\]\(([^)\n]*)\)/,
    render(tokens, match, base, tokenize) {
      pushToken(tokens, '[', SYNTAX)
      tokenize(match[1], mergeClass(base, 'md-link'))
      pushToken(tokens, '](', SYNTAX)
      pushToken(tokens, match[2], SYNTAX)
      pushToken(tokens, ')', SYNTAX)
    },
  },
  {
    name: 'bold',
    regex: /^(\*\*|__)(?=\S)([\s\S]*?\S)\1/,
    allow(tail, index, source) {
      if (tail.startsWith('__')) {
        const before = source[index - 1]
        const afterIndex = index + tail.indexOf('__', 2) + 2
        if (isWordChar(before) || isWordChar(source[afterIndex])) return false
      }
      return true
    },
    render(tokens, match, base, tokenize) {
      pushToken(tokens, match[1], SYNTAX)
      tokenize(match[2], mergeClass(base, 'md-bold'))
      pushToken(tokens, match[1], SYNTAX)
    },
  },
  {
    name: 'strike',
    regex: /^~~(?=\S)([\s\S]*?\S)~~/,
    render(tokens, match, base, tokenize) {
      pushToken(tokens, '~~', SYNTAX)
      tokenize(match[1], mergeClass(base, 'md-strike'))
      pushToken(tokens, '~~', SYNTAX)
    },
  },
  {
    name: 'underline',
    regex: /^\+\+(?=\S)([\s\S]*?\S)\+\+/,
    render(tokens, match, base, tokenize) {
      pushToken(tokens, '++', SYNTAX)
      tokenize(match[1], mergeClass(base, 'md-underline'))
      pushToken(tokens, '++', SYNTAX)
    },
  },
  {
    name: 'highlight',
    regex: /^==(?=\S)([\s\S]*?\S)==/,
    render(tokens, match, base, tokenize) {
      pushToken(tokens, '==', SYNTAX)
      tokenize(match[1], mergeClass(base, 'md-highlight'))
      pushToken(tokens, '==', SYNTAX)
    },
  },
  {
    name: 'italic',
    regex: /^(\*|_)(?=\S)([\s\S]*?\S)\1/,
    allow(tail, index, source) {
      const marker = tail[0]
      if (marker === '*') {
        if (tail.startsWith('**')) return false
        const close = tail.indexOf('*', 1)
        if (close > 0 && tail[close + 1] === '*') return false
        return true
      }
      if (tail.startsWith('__')) return false
      if (isWordChar(source[index - 1])) return false
      const close = tail.indexOf('_', 1)
      if (close < 0) return false
      if (isWordChar(source[index + close + 1])) return false
      return true
    },
    render(tokens, match, base, tokenize) {
      pushToken(tokens, match[1], SYNTAX)
      tokenize(match[2], mergeClass(base, 'md-italic'))
      pushToken(tokens, match[1], SYNTAX)
    },
  },
  {
    name: 'html',
    regex: /^<\/?[a-zA-Z][^>\n]*>/,
    render(tokens, match) {
      pushToken(tokens, match[0], SYNTAX)
    },
  },
]

function tokenizeInline(text, base = '', tokens = []) {
  let index = 0
  let plain = ''
  const flushPlain = () => {
    if (plain) {
      pushToken(tokens, plain, base)
      plain = ''
    }
  }
  while (index < text.length) {
    const tail = text.slice(index)
    let matched = false
    for (const rule of INLINE_RULES) {
      const match = rule.regex.exec(tail)
      if (!match) continue
      if (rule.allow && !rule.allow(tail, index, text)) continue
      flushPlain()
      rule.render(tokens, match, base, (inner, innerBase) => {
        tokenizeInline(inner, innerBase, tokens)
      })
      index += match[0].length
      matched = true
      break
    }
    if (!matched) {
      plain += text[index]
      index += 1
    }
  }
  flushPlain()
  return tokens
}

const HEADING_RE = /^(\s{0,3})(#{1,6})([ \t]+)(.*)$/
const QUOTE_RE = /^(\s*(?:>\s?)+)(.*)$/
const LIST_RE = /^(\s*)([-*+]|\d+[.)])([ \t]+)(\[[ xX]\][ \t]+)?(.*)$/
const RULE_RE = /^\s*(?:([-*_])\s*){3,}$/
const FENCE_RE = /^\s*(`{3,}|~{3,})(.*)$/
const TABLE_SEPARATOR_RE = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)+\|?\s*$/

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
    } else if (fenceMatch) {
      pushToken(tokens, line, SYNTAX)
      fence = fenceMatch[1]
    } else {
      tokenizeLine(line, tokens)
    }
    if (index < lines.length - 1) pushToken(tokens, '\n', '')
  })
  return tokens
}

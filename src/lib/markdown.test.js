import { describe, it, expect } from 'vitest'
import {
  countWordsFromMarkdown,
  titleFromMarkdown,
  htmlHasRichFormatting,
  htmlToMarkdown,
  markdownToPreviewHtml,
  markdownToSafeHtml,
  normalizePastedMarkdown,
} from './markdown.js'

describe('countWordsFromMarkdown', () => {
  it('ignores emphasis markers', () => {
    expect(countWordsFromMarkdown('hello **world**')).toBe(2)
  })

  it('returns 0 for empty', () => {
    expect(countWordsFromMarkdown('')).toBe(0)
    expect(countWordsFromMarkdown('   ')).toBe(0)
  })
})

describe('titleFromMarkdown', () => {
  it('strips ATX heading markers and a trailing period', () => {
    expect(titleFromMarkdown('# Hello World\n\nbody')).toBe('Hello World')
    expect(titleFromMarkdown('##  Section One.')).toBe('Section One')
  })

  it('uses the first non-empty, non-divider line', () => {
    expect(titleFromMarkdown('\n\n---\n\nMy meeting notes for today')).toBe('My meeting notes for')
  })

  it('keeps the first four words of a plain line', () => {
    expect(titleFromMarkdown('One two three four five six')).toBe('One two three four')
  })

  it('truncates long plain titles to 32 chars with an ellipsis', () => {
    const long = 'Supercalifragilisticexpialidocious ' + 'x'.repeat(40)
    const title = titleFromMarkdown(long)
    expect(title.endsWith('...')).toBe(true)
    expect(title.length).toBeLessThanOrEqual(35)
  })

  it('ignores leading code fence lines when deriving the title', () => {
    expect(titleFromMarkdown('```markdown\n# i.on ECG\n\nBody\n```')).toBe('i.on ECG')
  })

  it('returns an empty string when there is nothing to derive', () => {
    expect(titleFromMarkdown('')).toBe('')
    expect(titleFromMarkdown('---\n\n***')).toBe('')
  })

  it('ignores underline and highlight markers in titles and word counts', () => {
    expect(titleFromMarkdown('==hello== ++world++')).toBe('hello world')
    expect(countWordsFromMarkdown('==hello== ++world++')).toBe(2)
  })
})

describe('markdownToSafeHtml', () => {
  it('renders headings, emphasis and lists with marked', () => {
    const html = markdownToSafeHtml('# Title\n\nHello **world**\n\n- one\n- two')
    expect(html).toContain('<h1>Title</h1>')
    expect(html).toContain('<strong>world</strong>')
    expect(html).toContain('<li>one</li>')
  })

  it('renders GFM tables and task lists', () => {
    const html = markdownToSafeHtml('| a | b |\n| - | - |\n| 1 | 2 |\n\n- [x] done')
    expect(html).toContain('<table>')
    expect(html).toContain('type="checkbox"')
  })

  it('strips scripts and event handlers from raw HTML', () => {
    const html = markdownToSafeHtml(
      '<script>alert(1)</script>\n\n<img src="x" onerror="alert(2)">\n\n[ok](https://example.com)'
    )
    expect(html).not.toContain('<script')
    expect(html).not.toContain('onerror')
    expect(html).toContain('href="https://example.com"')
  })

  it('strips inline styles and form elements', () => {
    const html = markdownToSafeHtml(
      '<p style="color:red">styled</p>\n\n<form action="/x"><button>go</button></form>'
    )
    expect(html).not.toContain('style=')
    expect(html).not.toContain('<form')
    expect(html).not.toContain('<button')
    expect(html).toContain('styled')
  })

  it('renders TipTap underline and highlight syntax', () => {
    expect(markdownToSafeHtml('++hi++')).toContain('<u>hi</u>')
    expect(markdownToSafeHtml('a ++bold++ b')).toContain('<u>bold</u>')
    expect(markdownToSafeHtml('==hi==')).toContain('<mark>hi</mark>')
  })

  it('returns an empty string for empty input', () => {
    expect(markdownToSafeHtml('')).toBe('')
    expect(markdownToSafeHtml(null)).toBe('')
  })
})

describe('normalizePastedMarkdown', () => {
  it('unwraps a whole-document markdown code fence', () => {
    const md = '# i.on ECG\n\n## Pastas\n\n| A | B |\n|---|---|'
    expect(normalizePastedMarkdown('```markdown\n' + md + '\n```')).toBe(md)
    expect(normalizePastedMarkdown('```md\r\n' + md + '\r\n```\r\n')).toBe(md)
  })

  it('leaves normal markdown and inner fences alone', () => {
    const md = '# Title\n\n```js\nconst x = 1\n```'
    expect(normalizePastedMarkdown(md)).toBe(md)
    expect(normalizePastedMarkdown('```js\nconst x = 1\n```')).toBe('```js\nconst x = 1\n```')
  })

  it('normalizes CRLF line endings', () => {
    expect(normalizePastedMarkdown('a\r\nb\r\n')).toBe('a\nb\n')
  })
})

describe('htmlHasRichFormatting', () => {
  it('treats plain and code wrappers as raw source', () => {
    expect(htmlHasRichFormatting('<pre><code># Title\n<span>CPU_IO01</span></code></pre>')).toBe(false)
    expect(htmlHasRichFormatting('<div>\\# Title</div><div><code>x</code></div>')).toBe(false)
    expect(htmlHasRichFormatting('<meta charset="utf-8"><p>plain</p><br>')).toBe(false)
  })

  it('detects links, emphasis, headings, lists and tables', () => {
    expect(htmlHasRichFormatting('<p><strong>bold</strong></p>')).toBe(true)
    expect(htmlHasRichFormatting('<p><a href="https://example.com">link</a></p>')).toBe(true)
    expect(htmlHasRichFormatting('<h2>Section</h2>')).toBe(true)
    expect(htmlHasRichFormatting('<ul><li>one</li></ul>')).toBe(true)
    expect(htmlHasRichFormatting('<table><tr><td>1</td></tr></table>')).toBe(true)
  })

  it('returns false for empty input', () => {
    expect(htmlHasRichFormatting('')).toBe(false)
    expect(htmlHasRichFormatting(null)).toBe(false)
  })
})

describe('htmlToMarkdown', () => {
  it('converts bold and headings', () => {
    const md = htmlToMarkdown('<h1>Title</h1><p>Hello <strong>world</strong></p>')
    expect(md).toMatch(/Title/)
    expect(md).toMatch(/\*\*world\*\*/)
  })

  it('converts lists', () => {
    const md = htmlToMarkdown('<ul><li>one</li><li>two</li></ul>')
    expect(md).toMatch(/one/)
    expect(md).toMatch(/two/)
  })

  it('keeps underline and highlight marks like TipTap does', () => {
    const md = htmlToMarkdown('<p>Hello <u>under</u> and <mark>hi</mark></p>')
    expect(md).toContain('++under++')
    expect(md).toContain('==hi==')
  })
})

describe('XSS and markdown security hardening', () => {
  it('does not break out of image alt attributes when wrapping tables in preview HTML', () => {
    const payload = '![<table><img src=x onerror=alert(1)>](https://example.com/a.png)'
    const html = markdownToPreviewHtml(payload)
    const container = document.createElement('div')
    container.innerHTML = html
    const imgs = container.querySelectorAll('img')
    expect(imgs.length).toBe(1)
    expect(container.querySelectorAll('table, div').length).toBe(0)
    expect(imgs[0].getAttribute('onerror')).toBeNull()
    expect(imgs[0].getAttribute('alt')).toBe('<table><img src=x onerror=alert(1)>')
  })

  it('wraps real tables in overflow container while blocking class/id/password inputs/svg data URIs', () => {
    const md = [
      '| a | b |',
      '| - | - |',
      '| 1 | 2 |',
      '',
      '<div class="fixed inset-0" id="main-content">spoof</div>',
      '<input type="password" value="secret">',
      '<img src="data:image/svg+xml,<svg onload=alert(1)>">',
      '',
      '[safe](https://example.com)',
    ].join('\n')
    const html = markdownToPreviewHtml(md)
    expect(html).toContain('<div class="w-full max-w-full overflow-x-auto"><table>')
    expect(html).not.toContain('fixed inset-0')
    expect(html).not.toContain('id="main-content"')
    expect(html).not.toContain('type="password"')
    expect(html).not.toContain('data:image/svg+xml')
    expect(html).toContain('rel="noopener noreferrer"')
  })

  it('does not corrupt multi-fence markdown documents in normalizePastedMarkdown', () => {
    const doc = '```markdown\n# First\n```\n\nmiddle prose\n\n```js\nconst a = 1\n```'
    expect(normalizePastedMarkdown(doc)).toBe(doc)
  })

  it('supports single + inside ++...++ and = inside ==...==, and ignores HTML img tags in counts/titles', () => {
    expect(markdownToSafeHtml('++1 + 1++')).toContain('<u>1 + 1</u>')
    expect(markdownToSafeHtml('==a = b==')).toContain('<mark>a = b</mark>')
    const withImg = '<img src="data:image/webp;base64,' + 'A'.repeat(500) + '" width="200" />\n\n# Real Title'
    expect(titleFromMarkdown(withImg)).toBe('Real Title')
    expect(countWordsFromMarkdown(withImg)).toBe(2)
  })
})

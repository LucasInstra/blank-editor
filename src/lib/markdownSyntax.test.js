import { describe, expect, it } from 'vitest'
import { tokenizeMarkdown } from './markdownSyntax.js'

const join = (tokens) => tokens.map((token) => token.text).join('')

function classFor(tokens, needle) {
  return tokens.find((token) => token.text === needle)?.className || ''
}

describe('tokenizeMarkdown', () => {
  it('reconstructs the source exactly', () => {
    const source = [
      '# Heading with **bold**',
      '',
      'Paragraph with `CPU_IO01` and [a link](https://example.com).',
      '',
      '- item one',
      '> quote',
      '| a | b |',
      '|---|---|',
      '```js',
      '```',
      'tail',
    ].join('\n')
    expect(join(tokenizeMarkdown(source))).toBe(source)
  })

  it('styles heading markers and content separately', () => {
    const tokens = tokenizeMarkdown('# i.on ECG')
    expect(classFor(tokens, '#')).toBe('md-syntax')
    expect(classFor(tokens, 'i.on ECG')).toBe('md-heading')
  })

  it('styles inline syntax markers muted and keeps content styled', () => {
    const tokens = tokenizeMarkdown('a **bold** `code` [label](url)')
    expect(tokens.filter((t) => t.className === 'md-syntax').map((t) => t.text).join('')).toBe(
      '****``[](url)'
    )
    expect(classFor(tokens, 'bold')).toBe('md-bold')
    expect(classFor(tokens, 'code')).toBe('md-code')
    expect(classFor(tokens, 'label')).toBe('md-link')
  })

  it('does not style underscore inside identifiers as italic', () => {
    const tokens = tokenizeMarkdown('CPU_IO01 and `CPU_IO01`')
    expect(tokens.some((t) => t.className === 'md-italic')).toBe(false)
  })

  it('treats fenced code blocks as code syntax', () => {
    const tokens = tokenizeMarkdown('```markdown\n# not heading\n```')
    const headingToken = tokens.find((t) => t.text === '# not heading')
    expect(headingToken?.className).toBe('md-syntax')
    expect(tokens.some((t) => t.className === 'md-heading')).toBe(false)
  })

  it('styles table pipes and separator rows', () => {
    const tokens = tokenizeMarkdown('| A | B |\n|---|---|\n| 1 | 2 |')
    expect(tokens.filter((t) => t.className === 'md-syntax' && t.text.includes('|')).length).toBeGreaterThan(0)
  })
})

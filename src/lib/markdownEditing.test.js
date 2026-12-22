import { describe, expect, it } from 'vitest'
import {
  getMarkdownFormatState,
  insertMarkdownLink,
  normalizeLinkUrl,
  toggleBlockMarkdown,
  toggleInlineMarkdown,
} from './markdownEditing.js'

describe('markdown inline editing', () => {
  it('wraps and unwraps selected text', () => {
    const wrapped = toggleInlineMarkdown('hello world', 6, 11, '**')
    expect(wrapped).toMatchObject({ value: 'hello **world**', selectionStart: 8, selectionEnd: 13 })
    const unwrapped = toggleInlineMarkdown(wrapped.value, wrapped.selectionStart, wrapped.selectionEnd, '**')
    expect(unwrapped.value).toBe('hello world')
    expect(unwrapped.selectionStart).toBe(6)
  })

  it('inserts markers at a collapsed caret and removes them inside empty markers', () => {
    const inserted = toggleInlineMarkdown('ab', 1, 1, '*')
    expect(inserted).toMatchObject({ value: 'a**b', selectionStart: 2, selectionEnd: 2 })
    const removed = toggleInlineMarkdown('****', 2, 2, '**')
    expect(removed).toMatchObject({ value: '', selectionStart: 0, selectionEnd: 0 })
  })

  it('supports custom close markers', () => {
    const next = toggleInlineMarkdown('[text](url)', 1, 5, '**')
    expect(next.value).toBe('[**text**](url)')
  })
})

describe('markdown block editing', () => {
  it('toggles headings on all selected lines and replaces other heading levels', () => {
    const h2 = toggleBlockMarkdown('# One\nTwo', 0, 7, 'heading', 2)
    expect(h2.value).toBe('## One\n## Two')
    const plain = toggleBlockMarkdown(h2.value, h2.selectionStart, h2.selectionEnd, 'heading', 2)
    expect(plain.value).toBe('One\nTwo')
    const h1 = toggleBlockMarkdown('## One\n- item', 0, 12, 'heading', 1)
    expect(h1.value).toBe('# One\n# item')
  })

  it('toggles bullet, ordered and quote prefixes', () => {
    const bullets = toggleBlockMarkdown('one\ntwo', 0, 7, 'bullet')
    expect(bullets.value).toBe('- one\n- two')
    const ordered = toggleBlockMarkdown(bullets.value, bullets.selectionStart, bullets.selectionEnd, 'ordered')
    expect(ordered.value).toBe('1. one\n2. two')
    const quote = toggleBlockMarkdown(ordered.value, ordered.selectionStart, ordered.selectionEnd, 'quote')
    expect(quote.value).toBe('> one\n> two')
    const plain = toggleBlockMarkdown(quote.value, quote.selectionStart, quote.selectionEnd, 'quote')
    expect(plain.value).toBe('one\ntwo')
  })
})

describe('markdown links and state', () => {
  it('normalizes URLs and inserts links', () => {
    expect(normalizeLinkUrl('example.com')).toBe('https://example.com')
    expect(normalizeLinkUrl('//example.com')).toBe('https://example.com')
    expect(normalizeLinkUrl('mailto:a@b.com')).toBe('mailto:a@b.com')
    const next = insertMarkdownLink('see ', 4, 4, 'site', 'example.com')
    expect(next.value).toBe('see [site](https://example.com)')
    expect(next.selectionStart).toBe(5)
    expect(next.selectionEnd).toBe(9)
  })

  it('reports active inline and block formats', () => {
    const bold = getMarkdownFormatState('hello **world**', 8, 13)
    expect(bold.bold).toBe(true)
    expect(bold.italic).toBe(false)
    const heading = getMarkdownFormatState('## Title\nnext', 4, 4)
    expect(heading.h2).toBe(true)
    expect(heading.h1).toBe(false)
    const list = getMarkdownFormatState('- item', 2, 2)
    expect(list.bulletList).toBe(true)
  })

  it('handles leading newline at offset 0 and ignores images in link detection', () => {
    const headed = toggleBlockMarkdown('\nhello world', 0, 0, 'heading', 1)
    expect(headed.value).toBe('# \nhello world')
    const imgState = getMarkdownFormatState('![alt](https://example.com/a.png)', 4, 4)
    expect(imgState.link).toBe(false)
    expect(normalizeLinkUrl('javascript:alert(1)')).toBe('')
  })
})

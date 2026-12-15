import { describe, expect, it } from 'vitest'
import { Editor } from '@tiptap/core'
import { editorExtensions } from './extensions.js'
import { markdownToSafeHtml } from '../../lib/markdown.js'

function roundTrip(markdown) {
  const editor = new Editor({
    extensions: editorExtensions,
    content: markdown,
    contentType: 'markdown',
  })
  const out = editor.getMarkdown()
  editor.destroy()
  return out
}

describe('rich-text Markdown round trip', () => {
  it('keeps fenced code blocks instead of dropping them', () => {
    const out = roundTrip('```js\nconst x = 1\n```\n\nAfter')
    expect(out).toContain('const x = 1')
    expect(out).toContain('After')
  })

  it('keeps GFM tables instead of dropping them', () => {
    const out = roundTrip('| a | b |\n| - | - |\n| 1 | 2 |\n\nAfter')
    expect(out).toMatch(/\|\s*a\s*\|\s*b\s*\|/)
    expect(out).toMatch(/\|\s*1\s*\|\s*2\s*\|/)
    expect(out).toContain('After')
  })

  it('syncs external content without pushing undo history or emitting updates', () => {
    const editor = new Editor({
      extensions: editorExtensions,
      content: 'hello\n',
      contentType: 'markdown',
    })
    let updates = 0
    editor.on('update', () => {
      updates += 1
    })
    editor
      .chain()
      .setMeta('addToHistory', false)
      .setContent('hello', { contentType: 'markdown', emitUpdate: false })
      .run()
    expect(editor.can().undo()).toBe(false)
    expect(updates).toBe(0)
    editor.destroy()
  })

  it('keeps task list items and underline marks', () => {
    const out = roundTrip('- [x] done\n\n++under++')
    expect(out).toMatch(/\[[xX]\] done/)
    expect(markdownToSafeHtml(out)).toContain('<u>under</u>')
  })

  it('round-trips resized and aligned images as HTML img tags', () => {
    const markdown =
      '<img src="data:image/png;base64,AAAA" alt="diagram" width="300" height="200" data-align="center" />'
    const out = roundTrip(markdown)
    expect(out).toContain('width="300"')
    expect(out).toContain('height="200"')
    expect(out).toContain('alt="diagram"')
    expect(out).toContain('data-align="center"')
    const html = markdownToSafeHtml(out)
    expect(html).toContain('width="300"')
    expect(html).toContain('data-align="center"')
  })

  it('round-trips free horizontal image offsets', () => {
    const markdown =
      '<img src="data:image/png;base64,AAAA" alt="diagram" width="300" height="200" data-offset="0.37" />'
    const out = roundTrip(markdown)
    expect(out).toContain('width="300"')
    expect(out).toContain('data-offset="0.37"')
    expect(markdownToSafeHtml(out)).toContain('data-offset="0.37"')
  })
})

/** Insert clipboard text as plain text or paragraphs (no HTML marks/styles). */
export async function pasteWithoutFormatting(editor) {
  if (!editor || editor.isDestroyed) return false
  if (typeof navigator === 'undefined' || !navigator.clipboard?.readText) return false

  let text = ''
  try {
    text = await navigator.clipboard.readText()
  } catch {
    return false
  }

  if (!text || editor.isDestroyed) return false

  const normalized = text.replace(/\r\n?/g, '\n')
  if (!normalized.includes('\n')) {
    editor.chain().focus().insertContent(normalized).run()
    return true
  }

  const lines = normalized.split('\n')
  const content = lines.map((line) => ({
    type: 'paragraph',
    content: line.length > 0 ? [{ type: 'text', text: line }] : undefined,
  }))

  editor.chain().focus().insertContent(content).run()
  return true
}

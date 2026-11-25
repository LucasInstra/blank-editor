/** Insert clipboard text as plain paragraphs (no HTML marks/styles). */
export async function pasteWithoutFormatting(editor) {
  if (!editor) return false

  let text = ''
  try {
    text = await navigator.clipboard.readText()
  } catch {
    return false
  }

  if (!text) return false

  const lines = text.replace(/\r\n/g, '\n').split('\n')
  const content = lines.map((line) => ({
    type: 'paragraph',
    content: line.length > 0 ? [{ type: 'text', text: line }] : undefined,
  }))

  editor.chain().focus().insertContent(content).run()
  return true
}

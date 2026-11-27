export const SLASH_COMMANDS = [
  {
    id: 'heading1',
    label: 'Heading 1',
    description: 'Large section heading',
    keywords: 'h1 title heading big',
  },
  {
    id: 'heading2',
    label: 'Heading 2',
    description: 'Medium section heading',
    keywords: 'h2 subtitle heading',
  },
  {
    id: 'heading3',
    label: 'Heading 3',
    description: 'Small section heading',
    keywords: 'h3 heading',
  },
  {
    id: 'bulletList',
    label: 'Bullet list',
    description: 'Unordered list with bullets',
    keywords: 'ul unordered list bullets',
  },
  {
    id: 'orderedList',
    label: 'Numbered list',
    description: 'Ordered list with numbers',
    keywords: 'ol ordered numbered list',
  },
  {
    id: 'taskList',
    label: 'Task list',
    description: 'Checklist with to-dos',
    keywords: 'todo task checklist checkbox',
  },
  {
    id: 'blockquote',
    label: 'Quote',
    description: 'Capture a quote',
    keywords: 'quote blockquote citation',
  },
  {
    id: 'codeBlock',
    label: 'Code block',
    description: 'Code snippet with monospace styling',
    keywords: 'code pre snippet block',
  },
  {
    id: 'horizontalRule',
    label: 'Divider',
    description: 'Horizontal rule separator',
    keywords: 'hr divider line separator rule',
  },
  {
    id: 'table',
    label: 'Table',
    description: 'Insert a 3x3 table',
    keywords: 'table grid rows columns',
  },
]

export function filterSlashCommands(query) {
  const q = (query || '').trim().toLowerCase()
  if (!q) return SLASH_COMMANDS
  const terms = q.split(/\s+/).filter(Boolean)
  return SLASH_COMMANDS.filter((command) => {
    const haystack = `${command.label} ${command.keywords}`.toLowerCase()
    return terms.every((term) => haystack.includes(term))
  })
}

/**
 * Returns { query, from, to } when the cursor is at the end of a paragraph
 * whose entire text is a slash query such as "/h1", otherwise null.
 */
export function getSlashState(state) {
  if (!state || !state.selection || !state.selection.empty) return null
  const { $from } = state.selection
  if ($from.parent?.type?.name !== 'paragraph') return null
  const size = $from.parent.content?.size ?? 0
  if ($from.parentOffset !== size) return null
  const match = /^\/([^\s]*)$/.exec($from.parent.textContent || '')
  if (!match) return null
  return {
    query: match[1],
    from: $from.start(),
    to: $from.pos,
  }
}

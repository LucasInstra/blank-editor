export const SLASH_COMMANDS = [
  {
    id: 'heading1',
    label: 'Heading 1',
    description: 'Large section heading',
    keywords: 'h1 title heading big',
    group: 'heading',
    shortcut: '#',
  },
  {
    id: 'heading2',
    label: 'Heading 2',
    description: 'Medium section heading',
    keywords: 'h2 subtitle heading',
    group: 'heading',
    shortcut: '##',
  },
  {
    id: 'heading3',
    label: 'Heading 3',
    description: 'Small section heading',
    keywords: 'h3 heading',
    group: 'heading',
    shortcut: '###',
  },
  {
    id: 'bulletList',
    label: 'Bulleted list',
    description: 'Unordered list with bullets',
    keywords: 'ul unordered list bullets',
    group: 'list',
    shortcut: '-',
  },
  {
    id: 'orderedList',
    label: 'Numbered list',
    description: 'Ordered list with numbers',
    keywords: 'ol ordered numbered list',
    group: 'list',
    shortcut: '1.',
  },
  {
    id: 'taskList',
    label: 'Checklist',
    description: 'To-do list with checkboxes',
    keywords: 'todo task checkbox checklist list',
    group: 'list',
    shortcut: '[]',
  },
  {
    id: 'blockquote',
    label: 'Quote',
    description: 'Capture a quote',
    keywords: 'quote blockquote citation',
    group: 'list',
    shortcut: '>',
  },
  {
    id: 'horizontalRule',
    label: 'Divider',
    description: 'Horizontal rule separator',
    keywords: 'hr divider line separator rule',
    group: 'insert',
    shortcut: '---',
  },
  {
    id: 'codeBlock',
    label: 'Code block',
    description: 'Formatted code snippet',
    keywords: 'code block snippet pre monospace',
    group: 'insert',
    shortcut: '```',
  },
  {
    id: 'table',
    label: 'Table',
    description: 'Insert a 3x3 table',
    keywords: 'table grid rows columns cells',
    group: 'insert',
    shortcut: '|',
  },
]

export const GROUP_LABELS = {
  heading: 'Headings',
  list: 'Lists',
  insert: 'Insert',
}

export function filterSlashCommands(query) {
  const q = (query || '').trim().toLowerCase()
  if (!q) return SLASH_COMMANDS
  const terms = q.split(/\s+/).filter(Boolean)
  return SLASH_COMMANDS.filter((command) => {
    const haystack = `${command.label} ${command.keywords} ${GROUP_LABELS[command.group] || ''}`.toLowerCase()
    return terms.every((term) => haystack.includes(term))
  })
}

/**
 * Returns { query, from, to } when the cursor sits at the end of a slash query
 * such as "/h1" at the start of a paragraph or right after whitespace.
 * `from`/`to` are absolute positions covering the "/" and the typed query.
 */
export function getSlashState(state) {
  if (!state || !state.selection || !state.selection.empty) return null
  const { $from } = state.selection
  if ($from.parent?.type?.name !== 'paragraph') return null
  const size = $from.parent.content?.size ?? 0
  if ($from.parentOffset !== size) return null
  const textBefore = ($from.parent.textContent || '').slice(0, $from.parentOffset)
  const match = /(?:^|\s)\/([^\s]*)$/.exec(textBefore)
  if (!match) return null
  const query = match[1]
  const to = $from.pos
  return {
    query,
    from: to - (query.length + 1),
    to,
  }
}

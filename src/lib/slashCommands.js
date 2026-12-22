export const SLASH_COMMANDS = [
  {
    id: 'heading1',
    label: 'Heading 1',
    labelKey: 'slash.heading1',
    description: 'Large section heading',
    descriptionKey: 'slash.heading1Desc',
    keywords: 'h1 title heading big titulo cabecalho',
    group: 'heading',
    shortcut: '#',
  },
  {
    id: 'heading2',
    label: 'Heading 2',
    labelKey: 'slash.heading2',
    description: 'Medium section heading',
    descriptionKey: 'slash.heading2Desc',
    keywords: 'h2 subtitle heading subtitulo cabecalho',
    group: 'heading',
    shortcut: '##',
  },
  {
    id: 'heading3',
    label: 'Heading 3',
    labelKey: 'slash.heading3',
    description: 'Small section heading',
    descriptionKey: 'slash.heading3Desc',
    keywords: 'h3 heading titulo cabecalho',
    group: 'heading',
    shortcut: '###',
  },
  {
    id: 'bulletList',
    label: 'Bulleted list',
    labelKey: 'slash.bulletList',
    description: 'Unordered list with bullets',
    descriptionKey: 'slash.bulletListDesc',
    keywords: 'ul unordered list bullets lista marcadores',
    group: 'list',
    shortcut: '-',
  },
  {
    id: 'orderedList',
    label: 'Numbered list',
    labelKey: 'slash.orderedList',
    description: 'Ordered list with numbers',
    descriptionKey: 'slash.orderedListDesc',
    keywords: 'ol ordered numbered list lista numerada',
    group: 'list',
    shortcut: '1.',
  },
  {
    id: 'blockquote',
    label: 'Quote',
    labelKey: 'slash.blockquote',
    description: 'Capture a quote',
    descriptionKey: 'slash.blockquoteDesc',
    keywords: 'quote blockquote citation citacao',
    group: 'list',
    shortcut: '>',
  },
  {
    id: 'horizontalRule',
    label: 'Divider',
    labelKey: 'slash.horizontalRule',
    description: 'Horizontal rule separator',
    descriptionKey: 'slash.horizontalRuleDesc',
    keywords: 'hr divider line separator rule divisor linha',
    group: 'insert',
    shortcut: '---',
  },
]

export const GROUP_LABELS = {
  heading: 'Headings',
  list: 'Lists',
  insert: 'Insert',
}

export const GROUP_LABEL_KEYS = {
  heading: 'slash.groupHeadings',
  list: 'slash.groupLists',
  insert: 'slash.groupInsert',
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

function paragraphTextBefore($from) {
  const parent = $from.parent
  if (typeof parent?.textBetween === 'function') {
    // Map hardBreak/inline leaf nodes to 1 character so string offsets match ProseMirror positions.
    return parent.textBetween(0, $from.parentOffset, '\n', (leaf) =>
      leaf?.type?.name === 'hardBreak' ? '\n' : '\ufffc'
    )
  }
  return (parent?.textContent || '').slice(0, $from.parentOffset)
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
  const textBefore = paragraphTextBefore($from)
  const match = /(?:^|\s)\/([^\s\ufffc]*)$/.exec(textBefore)
  if (!match) return null
  const query = match[1]
  const to = $from.pos
  return {
    query,
    from: to - (query.length + 1),
    to,
  }
}

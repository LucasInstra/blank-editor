const keys = (mac, pc) => ({ mac: mac.split(' '), pc: pc.split(' ') })

export const SHORTCUT_GROUPS = [
  {
    title: 'Page',
    items: [
      { id: 'new-page', label: 'New page', keys: keys('⌘ ⇧ O', 'Ctrl Shift O') },
      { id: 'sidebar-toggle', label: 'Toggle sidebar', keys: keys('⌘ S', 'Ctrl S') },
      { id: 'preview', label: 'Preview', keys: keys('⌘ P', 'Ctrl P') },
      { id: 'save-version', label: 'Save version', keys: keys('⌘ ⇧ S', 'Ctrl Shift S') },
      { id: 'history', label: 'Version history', keys: keys('⌘ ⇧ H', 'Ctrl Shift H') },
    ],
  },
  {
    title: 'View',
    items: [
      { id: 'focus-mode', label: 'Focus mode', keys: keys('⌘ .', 'Ctrl .') },
      { id: 'full-screen', label: 'Full screen', keys: keys('⌘ ⇧ F', 'Ctrl Shift F') },
      { id: 'toggle-theme', label: 'Toggle theme', keys: keys('⌘ ⇧ E', 'Ctrl Shift E') },
      { id: 'markdown-mode', label: 'Markdown mode', keys: keys('⌘ ⇧ M', 'Ctrl Shift M') },
      { id: 'counter', label: 'Show counter', keys: keys('⌘ ⇧ Y', 'Ctrl Shift Y') },
      { id: 'formatting-toolbar', label: 'Show formatting toolbar', keys: keys('⌘ ⇧ L', 'Ctrl Shift L') },
    ],
  },
  {
    title: 'Go to',
    items: [
      { id: 'search', label: 'Search', keys: keys('⌘ K', 'Ctrl K') },
      { id: 'settings', label: 'Settings', keys: keys('⌘ ⇧ ,', 'Ctrl Shift ,') },
      { id: 'shortcuts', label: 'Shortcuts', keys: keys('⌘ ⇧ K', 'Ctrl Shift K') },
    ],
  },
  {
    title: 'Format',
    items: [
      { label: 'Bold', keys: keys('⌘ B', 'Ctrl B') },
      { label: 'Italic', keys: keys('⌘ I', 'Ctrl I') },
      { label: 'Underline', keys: keys('⌘ U', 'Ctrl U') },
      { label: 'Strikethrough', keys: keys('⌘ ⇧ X', 'Ctrl Shift X') },
      { label: 'Inline code', keys: keys('⌘ E', 'Ctrl E') },
      { label: 'Link', keys: keys('⌘ ⇧ U', 'Ctrl Shift U') },
      { label: 'Heading 1 / 2 / 3', keys: keys('⌘ ⌥ 1 2 3', 'Ctrl Alt 1 2 3') },
      { label: 'Numbered list', keys: keys('⌘ ⇧ 7', 'Ctrl Shift 7') },
      { label: 'Bulleted list', keys: keys('⌘ ⇧ 8', 'Ctrl Shift 8') },
      { label: 'Quote', keys: keys('⌘ ⇧ 9', 'Ctrl Shift 9') },
      { label: 'Divider', keys: keys('- - -', '- - -') },
      { label: 'Paste without formatting', keys: keys('⌘ ⇧ V', 'Ctrl Shift V') },
      { label: 'Undo / Redo', keys: keys('⌘ Z / ⌘ ⇧ Z', 'Ctrl Z / Ctrl Shift Z') },
      { label: 'Commands', keys: keys('/', '/') },
    ],
  },
]

export function findShortcutById(id) {
  for (const group of SHORTCUT_GROUPS) {
    const found = group.items.find((item) => item.id === id)
    if (found) return found
  }
  return null
}

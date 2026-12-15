const keys = (mac, pc) => ({ mac: mac.split(' '), pc: pc.split(' ') })

export const SHORTCUT_GROUPS = [
  {
    title: 'Edit',
    items: [
      { label: 'Undo', keys: keys('⌘ Z', 'Ctrl Z') },
      { label: 'Redo', keys: keys('⌘ ⇧ Z', 'Ctrl Y') },
    ],
  },
  {
    title: 'Page',
    items: [
      { id: 'new-page', label: 'New page', keys: keys('⌘ ⇧ O', 'Ctrl Shift O') },
      { id: 'preview', label: 'Preview', keys: keys('⌘ P', 'Ctrl P') },
      { id: 'share', label: 'Share', keys: keys('⌘ ⇧ S', 'Ctrl Shift S') },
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
      {
        id: 'formatting-toolbar',
        label: 'Hide formatting',
        keys: keys('⌘ ⇧ L', 'Ctrl Shift L'),
      },
      { id: 'spellcheck', label: 'Show spellcheck', keys: null },
    ],
  },
  {
    title: 'Go to',
    items: [
      { id: 'search', label: 'Search & commands', keys: keys('⌘ K', 'Ctrl K') },
      { id: 'sidebar-toggle', label: 'Pages', keys: keys('⌘ S', 'Ctrl S') },
      { id: 'settings', label: 'Settings', keys: keys('⌘ ⇧ ,', 'Ctrl Shift ,') },
      { id: 'shortcuts', label: 'Shortcuts', keys: keys('⌘ ⇧ K', 'Ctrl Shift K') },
      { id: 'history', label: 'Version history', keys: keys('⌘ ⇧ H', 'Ctrl Shift H') },
      { id: 'delete-pages', label: 'Delete pages', keys: null },
    ],
  },
]

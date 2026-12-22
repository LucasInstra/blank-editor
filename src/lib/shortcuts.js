const keys = (mac, pc) => ({ mac: mac.split(' '), pc: pc.split(' ') })

export const SHORTCUT_GROUPS = [
  {
    title: 'Edit',
    titleKey: 'shortcuts.groupEdit',
    items: [
      { id: 'undo', actionable: false, label: 'Undo', labelKey: 'shortcuts.undo', keys: keys('⌘ Z', 'Ctrl Z') },
      { id: 'redo', actionable: false, label: 'Redo', labelKey: 'shortcuts.redo', keys: keys('⌘ ⇧ Z', 'Ctrl Y') },
    ],
  },
  {
    title: 'Page',
    titleKey: 'shortcuts.groupPage',
    items: [
      { id: 'new-page', label: 'New page', labelKey: 'shortcuts.newPage', keys: keys('⌘ ⇧ O', 'Ctrl Shift O') },
      { id: 'preview', label: 'Preview', labelKey: 'shortcuts.preview', keys: keys('⌘ P', 'Ctrl P') },
      { id: 'share', label: 'Share', labelKey: 'shortcuts.share', keys: keys('⌘ ⇧ S', 'Ctrl Shift S') },
    ],
  },
  {
    title: 'View',
    titleKey: 'shortcuts.groupView',
    items: [
      { id: 'focus-mode', label: 'Focus mode', labelKey: 'shortcuts.focusMode', keys: keys('⌘ .', 'Ctrl .') },
      { id: 'full-screen', label: 'Full screen', labelKey: 'shortcuts.fullScreen', keys: keys('⌘ ⇧ F', 'Ctrl Shift F') },
      { id: 'toggle-theme', label: 'Toggle theme', labelKey: 'shortcuts.toggleTheme', keys: keys('⌘ ⇧ E', 'Ctrl Shift E') },
      { id: 'markdown-mode', label: 'Markdown mode', labelKey: 'shortcuts.markdownMode', keys: keys('⌘ ⇧ M', 'Ctrl Shift M') },
      { id: 'counter', label: 'Show counter', labelKey: 'shortcuts.counter', keys: keys('⌘ ⇧ Y', 'Ctrl Shift Y') },
      {
        id: 'formatting-toolbar',
        label: 'Hide formatting',
        labelKey: 'shortcuts.hideFormatting',
        keys: keys('⌘ ⇧ L', 'Ctrl Shift L'),
      },
      { id: 'spellcheck', label: 'Show spellcheck', labelKey: 'shortcuts.spellcheck', keys: null },
    ],
  },
  {
    title: 'Go to',
    titleKey: 'shortcuts.groupGoTo',
    items: [
      { id: 'search', label: 'Search', labelKey: 'shortcuts.search', keys: keys('⌘ K', 'Ctrl K') },
      { id: 'sidebar-toggle', label: 'Pages', labelKey: 'shortcuts.sidebarToggle', keys: keys('⌘ S', 'Ctrl S') },
      { id: 'settings', label: 'Settings', labelKey: 'shortcuts.settings', keys: keys('⌘ ⇧ ,', 'Ctrl Shift ,') },
      { id: 'shortcuts', label: 'Shortcuts', labelKey: 'shortcuts.shortcuts', keys: keys('⌘ ⇧ K', 'Ctrl Shift K') },
      { id: 'history', label: 'Version history', labelKey: 'shortcuts.history', keys: keys('⌘ ⇧ H', 'Ctrl Shift H') },
      { id: 'delete-pages', label: 'Delete page', labelKey: 'shortcuts.deletePages', keys: null },
    ],
  },
]

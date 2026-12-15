export const COMMAND_ACTIONS = [
  {
    id: 'new-page',
    label: 'New page',
    keywords: 'create add note document blank',
  },
  {
    id: 'duplicate-page',
    label: 'Duplicate current page',
    keywords: 'copy clone current note',
  },
  {
    id: 'toggle-theme',
    label: 'Toggle theme',
    keywords: 'dark light mode appearance',
  },
  {
    id: 'markdown-mode',
    label: 'Toggle Markdown mode',
    keywords: 'source editor markdown',
  },
  {
    id: 'focus-mode',
    label: 'Toggle focus mode',
    keywords: 'zen distraction free',
  },
  {
    id: 'history',
    label: 'Open version history',
    keywords: 'snapshots restore versions backups',
  },
  {
    id: 'sidebar-toggle',
    label: 'Toggle sidebar',
    keywords: 'pages panel list',
  },
  {
    id: 'preview',
    label: 'Toggle preview',
    keywords: 'read markdown rendered view',
  },
  {
    id: 'share',
    label: 'Open Share menu',
    keywords: 'export copy link publish download',
  },
  {
    id: 'export-markdown',
    label: 'Download as Markdown',
    keywords: 'export save md file',
  },
  {
    id: 'full-screen',
    label: 'Toggle full screen',
    keywords: 'presentation expand window',
  },
  {
    id: 'counter',
    label: 'Toggle word counter',
    keywords: 'goal words characters stats',
  },
  {
    id: 'formatting-toolbar',
    label: 'Toggle formatting toolbar',
    keywords: 'format toolbar buttons',
  },
  {
    id: 'spellcheck',
    label: 'Toggle spellcheck',
    keywords: 'spelling dictionary',
  },
  {
    id: 'settings',
    label: 'Open settings',
    keywords: 'preferences appearance typeface text size theme',
  },
  {
    id: 'shortcuts',
    label: 'Open keyboard shortcuts',
    keywords: 'keys help hotkeys',
  },
]

export const QUICK_ACTION_IDS = [
  'new-page',
  'duplicate-page',
  'toggle-theme',
  'markdown-mode',
  'focus-mode',
  'history',
  'settings',
]

export function filterCommandActions(query, { quick = false } = {}) {
  const source = quick
    ? QUICK_ACTION_IDS.map((id) => COMMAND_ACTIONS.find((action) => action.id === id)).filter(Boolean)
    : COMMAND_ACTIONS
  const q = (query || '').trim().toLowerCase()
  if (!q) return source
  const terms = q.split(/\s+/).filter(Boolean)
  return source.filter((action) => {
    const haystack = `${action.label} ${action.keywords} ${action.id}`.toLowerCase()
    return terms.every((term) => haystack.includes(term))
  })
}

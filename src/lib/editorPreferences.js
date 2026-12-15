export const THEME_OPTIONS = [
  { id: 'system', label: 'System' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
]

export const TYPEFACE_OPTIONS = [
  { id: 'sans', label: 'Sans' },
  { id: 'mono', label: 'Mono' },
  { id: 'serif', label: 'Serif' },
]

export const TEXT_SIZE_OPTIONS = [
  { id: 'small', label: 'Small' },
  { id: 'regular', label: 'Regular' },
  { id: 'large', label: 'Large' },
]

export const PAGE_WIDTH_OPTIONS = [
  { id: 'standard', label: 'Standard' },
  { id: 'wide', label: 'Wide' },
  { id: 'full', label: 'Full' },
]

export function optionLabel(options, id) {
  return options.find((option) => option.id === id)?.label || options[0].label
}

export function cycleOption(options, current) {
  const index = options.findIndex((option) => option.id === current)
  return options[(index + 1) % options.length].id
}

export function resolveTheme(theme, prefersDark) {
  if (theme === 'dark') return true
  if (theme === 'light') return false
  return Boolean(prefersDark)
}

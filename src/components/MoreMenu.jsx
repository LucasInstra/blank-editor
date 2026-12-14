import { useState } from 'react'
import {
  ALargeSmall,
  Check,
  ChevronRight,
  Download,
  FileCode,
  FileText,
  Focus,
  Hash,
  History,
  Keyboard,
  Maximize,
  MessageSquare,
  Minimize,
  MoveHorizontal,
  Palette,
  PanelTop,
  Rows3,
  SpellCheck,
  SunMoon,
  Upload,
} from 'lucide-react'
import clsx from 'clsx'
import { useStore } from '../store/useStore'
import {
  TEXT_SIZE_OPTIONS,
  THEME_OPTIONS,
  TYPEFACE_OPTIONS,
  optionLabel,
} from '../lib/editorPreferences'
import { shortcutLabel } from '../lib/platform'

const rowClass =
  'flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'

function Separator() {
  return <div className="my-1 h-px bg-zinc-100 dark:bg-zinc-800/70" aria-hidden />
}

function Switch({ checked }) {
  return (
    <span
      aria-hidden="true"
      className={clsx(
        'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors',
        checked ? 'bg-zinc-900 dark:bg-zinc-100' : 'bg-zinc-200 dark:bg-zinc-700'
      )}
    >
      <span
        className={clsx(
          'inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform dark:bg-zinc-900',
          checked ? 'translate-x-[18px]' : 'translate-x-[3px]'
        )}
      />
    </span>
  )
}

function ToggleRow({ icon, label, checked, onToggle, help }) {
  const Icon = icon
  return (
    <button
      type="button"
      role="menuitemcheckbox"
      aria-checked={checked}
      onClick={onToggle}
      className={clsx(rowClass, help && 'items-start')}
    >
      <Icon size={16} className="mt-0.5 shrink-0" />
      <span className="flex-1 text-left">
        <span className="block">{label}</span>
        {help && (
          <span className="mt-0.5 block text-xs text-zinc-400 dark:text-zinc-500">{help}</span>
        )}
      </span>
      <span className="mt-0.5">
        <Switch checked={checked} />
      </span>
    </button>
  )
}

function ShortcutHint({ keys }) {
  return (
    <span className="shrink-0 text-xs tabular-nums text-zinc-400 dark:text-zinc-500">
      {shortcutLabel(keys)}
    </span>
  )
}

export default function MoreMenu({
  onClose,
  onImport,
  onOpenExport,
  onExportAll,
  onOpenShortcuts,
  onOpenHistory,
  onSaveVersion,
  onToggleFocusMode,
  onToggleFullScreen,
  onCycleWidth,
  isFullScreen,
}) {
  const {
    editorMode,
    toggleEditorMode,
    theme,
    setTheme,
    typeface,
    setTypeface,
    textSize,
    setTextSize,
    spellcheck,
    toggleSpellcheck,
    showCounter,
    toggleCounter,
    showBubbleToolbar,
    toggleBubbleToolbar,
    showFixedToolbar,
    toggleFixedToolbar,
    pageWidth,
    groupPagesBy,
    setGroupPagesBy,
  } = useStore()
  const [submenu, setSubmenu] = useState(null)
  const markdownMode = editorMode === 'markdown'
  const shownTypeface = markdownMode ? 'mono' : typeface

  const submenus = {
    theme: {
      label: 'Theme',
      icon: SunMoon,
      value: optionLabel(THEME_OPTIONS, theme),
      options: THEME_OPTIONS,
      current: theme,
      onSelect: setTheme,
      disabled: false,
    },
    typeface: {
      label: 'Typeface',
      icon: Palette,
      value: optionLabel(TYPEFACE_OPTIONS, shownTypeface),
      options: markdownMode ? TYPEFACE_OPTIONS.filter((o) => o.id === 'mono') : TYPEFACE_OPTIONS,
      current: shownTypeface,
      onSelect: setTypeface,
      disabled: markdownMode,
      note: markdownMode ? 'Turn off Markdown mode for more typefaces' : null,
    },
    textSize: {
      label: 'Text size',
      icon: ALargeSmall,
      value: optionLabel(TEXT_SIZE_OPTIONS, textSize),
      options: TEXT_SIZE_OPTIONS,
      current: textSize,
      onSelect: setTextSize,
      disabled: false,
    },
  }

  const runAndClose = (fn) => {
    onClose()
    fn?.()
  }

  return (
    <div
      role="menu"
      aria-label="Settings"
      className="absolute right-0 top-full z-50 mt-2 max-h-[calc(100vh-5.5rem)] w-[248px] overflow-y-auto rounded-xl border border-zinc-200 bg-white p-1 shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
    >
      <ToggleRow
        icon={markdownMode ? FileText : FileCode}
        label="Markdown mode"
        help="Shows formatting as symbols, like **bold**"
        checked={markdownMode}
        onToggle={toggleEditorMode}
      />

      <Separator />

      {Object.entries(submenus).map(([key, item]) => {
        const Icon = item.icon
        const expanded = submenu === key
        return (
          <div key={key}>
            <button
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={expanded}
              disabled={item.disabled}
              onClick={() => setSubmenu(expanded ? null : key)}
              className={clsx(rowClass, item.disabled && 'pointer-events-none opacity-50')}
            >
              <Icon size={16} className="shrink-0" />
              <span className="flex-1 text-left">{item.label}</span>
              <span className="text-xs text-zinc-400 dark:text-zinc-500">{item.value}</span>
              <ChevronRight
                size={14}
                className={clsx(
                  'shrink-0 text-zinc-400 transition-transform',
                  expanded && 'rotate-90'
                )}
              />
            </button>
            {expanded && (
              <div
                role="group"
                aria-label={item.label}
                className="mb-1 ml-8 mr-1 space-y-0.5 rounded-lg bg-zinc-50 p-1 dark:bg-zinc-800/60"
              >
                {item.options.map((option) => {
                  const selected = item.current === option.id
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={selected}
                      onClick={() => item.onSelect(option.id)}
                      className={clsx(
                        'flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-sm',
                        selected
                          ? 'text-zinc-900 dark:text-zinc-100'
                          : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                      )}
                    >
                      <span>{option.label}</span>
                      {selected && <Check size={14} />}
                    </button>
                  )
                })}
                {item.note && (
                  <p className="px-2.5 pb-1 pt-0.5 text-[11px] text-zinc-400">{item.note}</p>
                )}
              </div>
            )}
          </div>
        )
      })}

      <Separator />

      <ToggleRow
        icon={Hash}
        label="Word counter"
        checked={showCounter}
        onToggle={toggleCounter}
      />
      <ToggleRow
        icon={PanelTop}
        label="Formatting toolbar"
        checked={showFixedToolbar}
        onToggle={toggleFixedToolbar}
      />
      <ToggleRow
        icon={MessageSquare}
        label="Bubble toolbar"
        checked={showBubbleToolbar}
        onToggle={toggleBubbleToolbar}
      />
      <ToggleRow
        icon={SpellCheck}
        label="Spellcheck"
        checked={spellcheck}
        onToggle={toggleSpellcheck}
      />

      <Separator />

      <button
        type="button"
        role="menuitem"
        onClick={() => runAndClose(onOpenShortcuts)}
        className={rowClass}
      >
        <Keyboard size={16} className="shrink-0" />
        <span className="flex-1 text-left">Shortcuts</span>
        <ShortcutHint keys={{ mac: ['⌘', '⇧', 'K'], pc: ['Ctrl', 'Shift', 'K'] }} />
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => runAndClose(onToggleFocusMode)}
        className={rowClass}
      >
        <Focus size={16} className="shrink-0" />
        <span className="flex-1 text-left">Focus mode</span>
        <ShortcutHint keys={{ mac: ['⌘', '.'], pc: ['Ctrl', '.'] }} />
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => runAndClose(onToggleFullScreen)}
        className={rowClass}
      >
        {isFullScreen ? (
          <Minimize size={16} className="shrink-0" />
        ) : (
          <Maximize size={16} className="shrink-0" />
        )}
        <span className="flex-1 text-left">
          {isFullScreen ? 'Exit full screen' : 'Full screen'}
        </span>
        <ShortcutHint keys={{ mac: ['⌘', '⇧', 'F'], pc: ['Ctrl', 'Shift', 'F'] }} />
      </button>
      <button type="button" role="menuitem" onClick={onCycleWidth} className={rowClass}>
        <MoveHorizontal size={16} className="shrink-0" />
        <span className="flex-1 text-left">
          Width: {pageWidth === 'standard' ? 'Default' : pageWidth === 'wide' ? 'Wide' : 'Full'}
        </span>
      </button>

      <div className="flex items-center gap-2.5 px-3 py-2 text-sm text-zinc-600 dark:text-zinc-300">
        <Rows3 size={16} className="shrink-0" />
        <span className="flex-1">Group pages</span>
        <span className="flex items-center gap-1">
          {[
            { id: 'none', label: 'None' },
            { id: 'date', label: 'Date' },
          ].map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={groupPagesBy === option.id}
              onClick={() => setGroupPagesBy(option.id)}
              className={clsx(
                'rounded-md px-2 py-0.5 text-xs transition-colors',
                groupPagesBy === option.id
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800'
              )}
            >
              {option.label}
            </button>
          ))}
        </span>
      </div>

      <Separator />

      <button
        type="button"
        role="menuitem"
        onClick={() => runAndClose(onImport)}
        className={rowClass}
      >
        <Upload size={16} className="shrink-0" />
        <span className="flex-1 text-left">Import…</span>
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => runAndClose(onOpenExport)}
        className={rowClass}
      >
        <Download size={16} className="shrink-0" />
        <span className="flex-1 text-left">Export…</span>
      </button>
      {onExportAll && (
        <button
          type="button"
          role="menuitem"
          onClick={() => runAndClose(onExportAll)}
          className={rowClass}
        >
          <Download size={16} className="shrink-0" />
          <span className="flex-1 text-left">Export all pages (.zip)</span>
        </button>
      )}
      <button
        type="button"
        role="menuitem"
        onClick={() => runAndClose(onSaveVersion)}
        className={rowClass}
      >
        <History size={16} className="shrink-0" />
        <span className="flex-1 text-left">Save version</span>
        <ShortcutHint keys={{ mac: ['⌘', '⇧', 'S'], pc: ['Ctrl', 'Shift', 'S'] }} />
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => runAndClose(onOpenHistory)}
        className={rowClass}
      >
        <History size={16} className="shrink-0" />
        <span className="flex-1 text-left">Version history</span>
        <ShortcutHint keys={{ mac: ['⌘', '⇧', 'H'], pc: ['Ctrl', 'Shift', 'H'] }} />
      </button>
    </div>
  )
}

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
import { formatSnapshotTime } from '../lib/pageHistory'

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

function ToggleRow({ icon, label, checked, onToggle }) {
  const Icon = icon
  return (
    <button
      type="button"
      role="menuitemcheckbox"
      aria-checked={checked}
      onClick={onToggle}
      className={rowClass}
    >
      <Icon size={16} className="shrink-0" />
      <span className="flex-1 text-left">{label}</span>
      <Switch checked={checked} />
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
  onOpenShortcuts,
  onSaveVersion,
  onRestoreSnapshot,
  onToggleFocusMode,
  onToggleFullScreen,
  onCycleWidth,
  isFullScreen,
  activeSnapshots,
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
  } = useStore()
  const [submenu, setSubmenu] = useState(null)

  const submenus = {
    theme: {
      label: 'Theme',
      icon: SunMoon,
      value: optionLabel(THEME_OPTIONS, theme),
      options: THEME_OPTIONS,
      current: theme,
      onSelect: setTheme,
    },
    typeface: {
      label: 'Typeface',
      icon: Palette,
      value: optionLabel(TYPEFACE_OPTIONS, typeface),
      options: TYPEFACE_OPTIONS,
      current: typeface,
      onSelect: setTypeface,
    },
    textSize: {
      label: 'Text size',
      icon: ALargeSmall,
      value: optionLabel(TEXT_SIZE_OPTIONS, textSize),
      options: TEXT_SIZE_OPTIONS,
      current: textSize,
      onSelect: setTextSize,
    },
  }

  return (
    <div
      role="menu"
      aria-label="Settings"
      className="absolute right-0 top-full z-50 mt-2 max-h-[calc(100vh-5.5rem)] w-64 overflow-y-auto rounded-lg border border-zinc-200 bg-white p-1 shadow-lg dark:border-zinc-800 dark:bg-zinc-900"
    >
      <button
        type="button"
        role="menuitemcheckbox"
        aria-checked={editorMode === 'markdown'}
        onClick={toggleEditorMode}
        className={rowClass}
      >
        {editorMode === 'richtext' ? (
          <FileCode size={16} className="shrink-0" />
        ) : (
          <FileText size={16} className="shrink-0" />
        )}
        <span className="flex-1 text-left">Markdown mode</span>
        <Switch checked={editorMode === 'markdown'} />
      </button>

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
              onClick={() => setSubmenu(expanded ? null : key)}
              className={rowClass}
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
        icon={MessageSquare}
        label="Bubble toolbar"
        checked={showBubbleToolbar}
        onToggle={toggleBubbleToolbar}
      />
      <ToggleRow
        icon={PanelTop}
        label="Fixed toolbar"
        checked={showFixedToolbar}
        onToggle={toggleFixedToolbar}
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
        onClick={() => {
          onClose()
          onOpenShortcuts()
        }}
        className={rowClass}
      >
        <Keyboard size={16} className="shrink-0" />
        <span className="flex-1 text-left">Shortcuts</span>
        <ShortcutHint keys={{ mac: ['⌘', '⇧', 'K'], pc: ['Ctrl', 'Shift', 'K'] }} />
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose()
          onToggleFocusMode()
        }}
        className={rowClass}
      >
        <Focus size={16} className="shrink-0" />
        <span className="flex-1 text-left">Focus mode</span>
        <ShortcutHint keys={{ mac: ['⌘', '.'], pc: ['Ctrl', '.'] }} />
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose()
          onToggleFullScreen()
        }}
        className={rowClass}
      >
        {isFullScreen ? (
          <Minimize size={16} className="shrink-0" />
        ) : (
          <Maximize size={16} className="shrink-0" />
        )}
        <span className="flex-1 text-left">{isFullScreen ? 'Exit full screen' : 'Full screen'}</span>
        <ShortcutHint keys={{ mac: ['⌘', '⇧', 'F'], pc: ['Ctrl', 'Shift', 'F'] }} />
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose()
          onCycleWidth()
        }}
        className={rowClass}
      >
        <MoveHorizontal size={16} className="shrink-0" />
        <span className="flex-1 text-left">
          Width: {pageWidth === 'standard' ? 'Default' : pageWidth === 'wide' ? 'Wide' : 'Full'}
        </span>
      </button>

      <Separator />

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose()
          onImport()
        }}
        className={rowClass}
      >
        <Upload size={16} className="shrink-0" />
        <span className="flex-1 text-left">Import.</span>
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose()
          onOpenExport()
        }}
        className={rowClass}
      >
        <Download size={16} className="shrink-0" />
        <span className="flex-1 text-left">Export.</span>
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose()
          onSaveVersion()
        }}
        className={rowClass}
      >
        <History size={16} className="shrink-0" />
        <span className="flex-1 text-left">Save version</span>
        <ShortcutHint keys={{ mac: ['⌘', 'S'], pc: ['Ctrl', 'S'] }} />
      </button>

      {activeSnapshots.length > 0 && (
        <div className="mt-1 max-h-40 overflow-y-auto border-t border-zinc-100 pt-1 dark:border-zinc-800/70">
          <div className="px-3 py-1 text-[10px] font-medium uppercase tracking-wide text-zinc-400">
            Versions
          </div>
          {activeSnapshots.slice(0, 10).map((snap, index) => (
            <button
              key={snap.id}
              type="button"
              role="menuitem"
              onClick={() => {
                onClose()
                onRestoreSnapshot(snap.id)
              }}
              className="flex w-full flex-col items-start rounded-md px-3 py-1.5 text-left text-sm text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              <span className="w-full truncate">
                <span className="tabular-nums text-zinc-400">
                  {activeSnapshots.length - index}.
                </span>{' '}
                {snap.label}
              </span>
              <span className="text-[10px] text-zinc-400">
                {formatSnapshotTime(snap.createdAt)}
                {snap.source === 'manual' ? ' · manual' : ' · auto'}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

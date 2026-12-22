import clsx from 'clsx'
import RightPanel from './RightPanel'
import { SHORTCUT_GROUPS } from '../lib/shortcuts'
import { isApplePlatform } from '../lib/platform'
import { useStore } from '../store/useStore'
import { useT } from '../lib/i18n'

const KEY_ARIA_LABELS = {
  '⌘': 'Command',
  '⇧': 'Shift',
  '⌥': 'Option',
  '⌃': 'Control',
}

function KeyCaps({ keys }) {
  if (!keys) return null
  const list = isApplePlatform() ? keys.mac : keys.pc
  return (
    <span className="flex shrink-0 items-center gap-1">
      {list.map((key, index) => (
        <kbd
          key={`${key}-${index}`}
          aria-label={KEY_ARIA_LABELS[key] || undefined}
          className="flex h-6 min-w-6 items-center justify-center rounded-[5px] border border-zinc-200 bg-zinc-100 px-1.5 text-[11px] font-medium text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
        >
          {key}
        </kbd>
      ))}
    </span>
  )
}

function itemLabel(item, toggles, t) {
  switch (item.id) {
    case 'formatting-toolbar':
      return toggles.showFixedToolbar
        ? t('shortcuts.hideFormatting')
        : t('shortcuts.showFormatting')
    case 'counter':
      return toggles.showCounter ? t('shortcuts.hideCounter') : t('shortcuts.counter')
    case 'spellcheck':
      return toggles.spellcheck
        ? t('shortcuts.hideSpellcheck')
        : t('shortcuts.spellcheck')
    default:
      return item.labelKey ? t(item.labelKey) : item.label
  }
}

export default function ShortcutsPanel({ onClose, onAction }) {
  const t = useT()
  const showFixedToolbar = useStore((s) => s.showFixedToolbar)
  const showCounter = useStore((s) => s.showCounter)
  const spellcheck = useStore((s) => s.spellcheck)
  const toggles = { showFixedToolbar, showCounter, spellcheck }
  return (
    <RightPanel title={t('shortcuts.title')} onClose={onClose} width={330}>
      <div className="space-y-4 px-2 py-1">
        {SHORTCUT_GROUPS.map((group) => (
          <section key={group.title}>
            <h3 className="px-2 pb-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {group.titleKey ? t(group.titleKey) : group.title}
            </h3>
            <ul>
              {group.items.map((item) => {
                const clickable = item.actionable !== false && Boolean(item.id && onAction)
                return (
                  <li key={item.id || item.label}>
                    {clickable ? (
                      <button
                        type="button"
                        onClick={() => {
                          onAction(item.id)
                          // The Shortcuts row toggles the panel itself; let onAction handle it.
                          if (item.id !== 'shortcuts') onClose()
                        }}
                        className={clsx(
                          'flex w-full items-center justify-between gap-4 rounded-md px-2 py-1.5 text-left text-sm font-medium text-zinc-800 hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-zinc-800/60'
                        )}
                      >
                        <span>{itemLabel(item, toggles, t)}</span>
                        <KeyCaps keys={item.keys} />
                      </button>
                    ) : (
                      <div className="flex w-full items-center justify-between gap-4 rounded-md px-2 py-1.5 text-left text-sm font-medium text-zinc-500 dark:text-zinc-400">
                        <span>{itemLabel(item, toggles, t)}</span>
                        <KeyCaps keys={item.keys} />
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
    </RightPanel>
  )
}

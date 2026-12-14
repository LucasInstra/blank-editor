import clsx from 'clsx'
import RightPanel from './RightPanel'
import { SHORTCUT_GROUPS } from '../lib/shortcuts'
import { isApplePlatform } from '../lib/platform'

function KeyCaps({ keys }) {
  const list = isApplePlatform() ? keys.mac : keys.pc
  return (
    <span className="flex shrink-0 items-center gap-1">
      {list.map((key, index) => (
        <kbd
          key={`${key}-${index}`}
          className="min-w-6 rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-center text-[11px] font-medium text-zinc-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400"
        >
          {key}
        </kbd>
      ))}
    </span>
  )
}

export default function ShortcutsPanel({ onClose, onAction }) {
  return (
    <RightPanel title="Shortcuts" onClose={onClose} width={320}>
      <div className="space-y-5 px-2 py-1">
        {SHORTCUT_GROUPS.map((group) => (
          <section key={group.title}>
            <h3 className="px-2 pb-1 text-xs font-medium text-zinc-400 dark:text-zinc-500">
              {group.title}
            </h3>
            <ul>
              {group.items.map((item) => {
                const clickable = Boolean(item.id && onAction)
                return (
                  <li key={item.label}>
                    <button
                      type="button"
                      disabled={!clickable}
                      onClick={() => {
                        if (!clickable) return
                        onAction(item.id)
                        onClose()
                      }}
                      className={clsx(
                        'flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm',
                        clickable
                          ? 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
                          : 'cursor-default text-zinc-600 dark:text-zinc-400'
                      )}
                    >
                      <span>{item.label}</span>
                      <KeyCaps keys={item.keys} />
                    </button>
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

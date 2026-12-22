import { useEffect, useMemo, useRef } from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'
import { getEmojiResults } from '../../lib/emoji'
import { useT } from '../../lib/i18n'

const MENU_WIDTH = 296
const MENU_HEIGHT = 300

function getPosition(editor, emojiState) {
  try {
    const coords = editor.view.coordsAtPos(emojiState.from)
    const left = Math.min(
      Math.max(coords.left, 12),
      Math.max(12, window.innerWidth - MENU_WIDTH - 12)
    )
    const below = coords.bottom + 8
    const top =
      below + MENU_HEIGHT > window.innerHeight - 12
        ? Math.max(12, coords.top - MENU_HEIGHT - 8)
        : below
    return { top, left }
  } catch {
    return { top: 12, left: 12 }
  }
}

export default function EmojiPicker({ editor, emojiState, onHover, onSelect }) {
  const t = useT()
  const activeOptionRef = useRef(null)
  const results = useMemo(() => getEmojiResults(emojiState?.query), [emojiState?.query])
  const index = Math.min(emojiState?.index || 0, Math.max(0, results.length - 1))

  useEffect(() => {
    activeOptionRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [index, results.length])

  if (!editor || !emojiState) return null
  const position = getPosition(editor, emojiState)

  return createPortal(
    <div
      data-export-hide="true"
      data-testid="emoji-popover"
      className="fixed z-[90] overflow-hidden rounded-xl border border-zinc-200 bg-white p-1.5 shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
      style={{ top: position.top, left: position.left, width: MENU_WIDTH }}
    >
      <div role="listbox" aria-label={t('emoji.picker')}>
        {results.length === 0 ? (
          <div className="px-3 py-8 text-center text-sm text-zinc-500">{t('emoji.empty')}</div>
        ) : (
          <div className="grid max-h-[240px] grid-cols-8 gap-0.5 overflow-y-auto">
            {results.map((item, i) => (
              <button
                key={item.emoji}
                ref={i === index ? activeOptionRef : null}
                type="button"
                role="option"
                aria-selected={i === index}
                aria-label={item.name}
                title={item.name}
                data-testid="emoji-option"
                onMouseEnter={() => onHover(i)}
                onMouseDown={(e) => {
                  e.preventDefault()
                  onSelect(item)
                }}
                onClick={() => onSelect(item)}
                className={clsx(
                  'flex h-8 w-8 items-center justify-center rounded-md text-lg transition-colors',
                  i === index && 'bg-zinc-100 dark:bg-zinc-800'
                )}
              >
                {item.emoji}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="mt-1 border-t border-zinc-100 px-2 pb-0.5 pt-1.5 text-[11px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
        {t('slash.hint')}
      </div>
    </div>,
    document.body
  )
}

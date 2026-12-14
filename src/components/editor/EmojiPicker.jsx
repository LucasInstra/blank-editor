import { useMemo } from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'
import { getEmojiResults } from '../../lib/emoji'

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
  const results = useMemo(() => getEmojiResults(emojiState?.query), [emojiState?.query])
  if (!editor || !emojiState) return null
  const position = getPosition(editor, emojiState)
  const index = Math.min(emojiState.index || 0, Math.max(0, results.length - 1))

  return createPortal(
    <div
      data-export-hide="true"
      role="listbox"
      aria-label="Emoji"
      data-testid="emoji-popover"
      className="fixed z-[90] overflow-hidden rounded-xl border border-zinc-200 bg-white p-1.5 shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
      style={{ top: position.top, left: position.left, width: MENU_WIDTH }}
    >
      {results.length === 0 ? (
        <div className="px-3 py-8 text-center text-sm text-zinc-500">No emoji found</div>
      ) : (
        <div className="grid max-h-[240px] grid-cols-8 gap-0.5 overflow-y-auto">
          {results.map((item, i) => (
            <button
              key={item.emoji}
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
      <div className="mt-1 flex items-center gap-3 border-t border-zinc-100 px-2 pt-1.5 pb-0.5 text-[11px] text-zinc-400 dark:border-zinc-800">
        <span>↑↓ navigate</span>
        <span>↵ select</span>
        <span>esc dismiss</span>
      </div>
    </div>,
    document.body
  )
}

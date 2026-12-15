import { useEffect, useMemo, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import clsx from 'clsx'
import { useStore } from '../store/useStore'
import { formatStatLabel, getTextStats } from '../lib/wordStats'
import { registerEscape } from '../lib/escapeStack'

const STAT_TO_GOAL = { wordCount: 'word', characterCount: 'character' }
const GOAL_TO_STAT = { word: 'wordCount', character: 'characterCount' }

function hasPageGoal(page) {
  return Boolean(page?.goalType && page?.goalValue)
}

export default function Counter({ page, sidebarOpen, onToast }) {
  const showCounter = useStore((s) => s.showCounter)
  const stats = useMemo(() => getTextStats(page?.content || ''), [page?.content])

  const hasGoal = hasPageGoal(page)
  const goalStatKey = page?.goalType === 'character' ? 'characterCount' : 'wordCount'
  const goalCurrent = hasGoal ? stats[goalStatKey] : 0
  const goalReached = hasGoal && goalCurrent >= page.goalValue
  const progress = hasGoal ? Math.min(100, (goalCurrent / page.goalValue) * 100) : 0

  // Celebrate only when a goal transitions from unreached to reached in this session.
  const prevGoalRef = useRef({ key: null, reached: false })
  useEffect(() => {
    if (!hasGoal) {
      prevGoalRef.current = { key: null, reached: false }
      return
    }
    const key = `${page.id}:${page.goalType}:${page.goalValue}`
    const prev = prevGoalRef.current
    if (prev.key !== key) {
      prevGoalRef.current = { key, reached: goalReached }
      return
    }
    if (goalReached && !prev.reached) {
      void import('canvas-confetti').then(({ default: confetti }) => {
        confetti({ particleCount: 100, spread: 70, origin: { x: 0.5, y: 0.8 } })
      })
    }
    prevGoalRef.current = { key, reached: goalReached }
  }, [hasGoal, goalReached, page?.id, page?.goalType, page?.goalValue])

  if (!page) return null

  return (
    <>
      {hasGoal && !sidebarOpen && (
        <div
          role="progressbar"
          aria-valuenow={Math.min(goalCurrent, page.goalValue)}
          aria-valuemin={0}
          aria-valuemax={page.goalValue}
          aria-label={`${Math.min(goalCurrent, page.goalValue)} of ${page.goalValue} ${
            page.goalType === 'character' ? 'characters' : 'words'
          }`}
          className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] h-1 bg-zinc-200 transition-opacity duration-300 dark:bg-zinc-800"
        >
          <div
            className={clsx(
              'h-full transition-all duration-1000 ease-in-out',
              goalReached ? 'bg-emerald-500' : 'bg-blue-500'
            )}
            style={{ width: `${progress}%` }}
          />
        </div>
      )}
      {showCounter && <CounterPill page={page} stats={stats} onToast={onToast} />}
    </>
  )
}

function CounterPill({ page, stats, onToast }) {
  const showFixedToolbar = useStore((s) => s.showFixedToolbar)
  const counterMode = useStore((s) => s.counterMode)
  const setCounterMode = useStore((s) => s.setCounterMode)
  const setPageGoal = useStore((s) => s.setPageGoal)
  const clearPageGoal = useStore((s) => s.clearPageGoal)
  const selectedWordCount = useStore((s) => s.selectedWordCount)
  const selectedCharacterCount = useStore((s) => s.selectedCharacterCount)

  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [draftUnit, setDraftUnit] = useState('wordCount')
  const inputRef = useRef(null)

  const statKey = counterMode === 'characters' ? 'characterCount' : 'wordCount'
  const total = stats[statKey]
  const selected = counterMode === 'characters' ? selectedCharacterCount : selectedWordCount
  const label =
    selected > 0 && selected !== total
      ? `${selected} / ${formatStatLabel(statKey, total)}`
      : formatStatLabel(statKey, total)

  const hasGoal = hasPageGoal(page)

  useEffect(() => {
    if (!editing) return
    const frame = requestAnimationFrame(() => {
      inputRef.current?.focus()
      inputRef.current?.select()
    })
    return () => cancelAnimationFrame(frame)
  }, [editing])

  // Escape closes the goal editor, then the menu, before lower layers.
  useEffect(() => {
    if (!open) return undefined
    return registerEscape(() => {
      if (editing) setEditing(false)
      else setOpen(false)
    })
  }, [open, editing])

  const openGoalEditor = () => {
    setDraftUnit(page.goalType ? GOAL_TO_STAT[page.goalType] : statKey)
    setDraft(page.goalValue ? String(page.goalValue) : '')
    setEditing(true)
  }

  const submitGoal = () => {
    const value = parseInt(draft, 10)
    const unit = draftUnit
    const goalUnit = STAT_TO_GOAL[unit]
    if (!Number.isFinite(value) || value <= 0) {
      if (hasGoal) {
        clearPageGoal(page.id)
        onToast?.('Goal cleared')
      }
    } else {
      setPageGoal(page.id, goalUnit, value)
      setCounterMode(unit === 'characterCount' ? 'characters' : 'words')
      onToast?.(`Goal set to ${formatStatLabel(unit, value)}`)
    }
    setEditing(false)
    setOpen(false)
  }

  const changeMode = (unit) => {
    setCounterMode(unit === 'characterCount' ? 'characters' : 'words')
    if (editing) setDraftUnit(unit)
  }

  return (
    <div
      className={clsx(
        'fixed right-3 z-40 select-none',
        showFixedToolbar
          ? 'bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-4'
          : 'bottom-[calc(1rem+env(safe-area-inset-bottom))]'
      )}
    >
      {open && (
        <>
          <button
            type="button"
            aria-label="Close counter menu"
            className="fixed inset-0 z-40 cursor-default"
            onClick={() => {
              setOpen(false)
              setEditing(false)
            }}
          />
          <div
            role="menu"
            aria-label="Word counter"
            className="absolute bottom-full right-0 z-50 mb-2 w-60 rounded-xl border border-zinc-200 bg-white p-1 shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="px-3 py-1.5 text-xs text-zinc-400 dark:text-zinc-500">
              {formatStatLabel('readingTime', stats.readingTime)}
            </div>
            <div className="my-1 h-px bg-zinc-100 dark:bg-zinc-800" aria-hidden />
            {[
              { key: 'wordCount', label: 'Words' },
              { key: 'characterCount', label: 'Characters' },
            ].map((item) => {
              const active = (editing ? draftUnit : statKey) === item.key
              return (
                <button
                  key={item.key}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  onClick={() => changeMode(item.key)}
                  className="flex w-full items-center justify-between rounded-md px-3 py-1.5 text-sm text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  <span>{item.label}</span>
                  {active && <Check size={14} />}
                </button>
              )
            })}
            <div className="my-1 h-px bg-zinc-100 dark:bg-zinc-800" aria-hidden />
            {editing ? (
              <form
                className="flex items-center gap-1.5 px-2 py-1.5"
                onSubmit={(e) => {
                  e.preventDefault()
                  submitGoal()
                }}
              >
                <input
                  ref={inputRef}
                  type="text"
                  inputMode="numeric"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="Set a goal"
                  aria-label="Goal"
                  className="min-w-0 flex-1 rounded-md border border-zinc-200 bg-white px-2 py-1 text-base text-zinc-900 outline-none focus:border-zinc-400 md:text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                />
                <button
                  type="submit"
                  className="shrink-0 rounded-md bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
                >
                  Save
                </button>
              </form>
            ) : (
              <button
                type="button"
                role="menuitem"
                onClick={openGoalEditor}
                className="flex w-full items-center justify-between rounded-md px-3 py-1.5 text-sm text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <span>Goal</span>
                <span className="text-zinc-400 dark:text-zinc-500">
                  {hasGoal
                    ? formatStatLabel(GOAL_TO_STAT[page.goalType], page.goalValue)
                    : 'Set'}
                </span>
              </button>
            )}
          </div>
        </>
      )}
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          setOpen((v) => !v)
          setEditing(false)
        }}
        className="relative z-50 flex h-7 w-max min-w-7 items-center justify-center rounded-md px-2 text-[13px] tabular-nums text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
      >
        {label}
      </button>
    </div>
  )
}

import { useEffect, useMemo, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import clsx from 'clsx'
import { useStore } from '../store/useStore'
import { getTextStats } from '../lib/wordStats'
import { registerEscape } from '../lib/escapeStack'
import { useT } from '../lib/i18n'

const STAT_TO_GOAL = { wordCount: 'word', characterCount: 'character' }
const GOAL_TO_STAT = { word: 'wordCount', character: 'characterCount' }
const MAX_GOAL_DIGITS = 7

function hasPageGoal(page) {
  return Boolean(page?.goalType && page?.goalValue)
}

export default function Counter({ page, sidebarOpen, rightOffset = 0, onToast }) {
  const t = useT()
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
      return undefined
    }
    const key = `${page.id}:${page.goalType}:${page.goalValue}`
    const prev = prevGoalRef.current
    if (prev.key !== key) {
      prevGoalRef.current = { key, reached: goalReached }
      return undefined
    }
    let cancelled = false
    if (goalReached && !prev.reached) {
      void import('canvas-confetti')
        .then(({ default: confetti }) => {
          if (cancelled) return
          confetti({
            particleCount: 100,
            spread: 70,
            origin: { x: 0.5, y: 0.8 },
            disableForReducedMotion: true,
          })
        })
        .catch(() => {})
    }
    prevGoalRef.current = { key, reached: goalReached }
    return () => {
      cancelled = true
    }
  }, [hasGoal, goalReached, page?.id, page?.goalType, page?.goalValue])

  if (!page) return null

  return (
    <>
      {hasGoal && (
        <div
          role="progressbar"
          aria-valuenow={Math.min(goalCurrent, page.goalValue)}
          aria-valuemin={0}
          aria-valuemax={page.goalValue}
          aria-label={t('counter.progressLabel', {
            current: Math.min(goalCurrent, page.goalValue),
            goal: page.goalValue,
            unit:
              page.goalType === 'character'
                ? t('counter.characters')
                : t('counter.words'),
          })}
          className={clsx(
            'pointer-events-none fixed inset-x-0 bottom-0 z-[60] h-1 bg-zinc-200 transition-[left,opacity] duration-300 dark:bg-zinc-800',
            sidebarOpen && 'md:left-[260px]'
          )}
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
      {showCounter && (
        <CounterPill
          page={page}
          stats={stats}
          rightOffset={rightOffset}
          onToast={onToast}
        />
      )}
    </>
  )
}

function CounterPill({ page, stats, rightOffset = 0, onToast }) {
  const t = useT()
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

  const formatStatLabelLocalized = (key, count) => {
    if (key === 'wordCount') {
      return t(count === 1 ? 'counter.wordsOne' : 'counter.wordsMany', { count })
    }
    if (key === 'characterCount') {
      return t(count === 1 ? 'counter.charactersOne' : 'counter.charactersMany', { count })
    }
    return t(count === 1 ? 'counter.readingTimeOne' : 'counter.readingTimeMany', { count })
  }
  const statKey = counterMode === 'characters' ? 'characterCount' : 'wordCount'
  const total = stats[statKey]
  const selected = counterMode === 'characters' ? selectedCharacterCount : selectedWordCount
  const label =
    selected > 0 && selected !== total
      ? `${selected} / ${formatStatLabelLocalized(statKey, total)}`
      : formatStatLabelLocalized(statKey, total)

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
        onToast?.(t('counter.goalCleared'))
      }
    } else {
      setPageGoal(page.id, goalUnit, value)
      setCounterMode(unit === 'characterCount' ? 'characters' : 'words')
      onToast?.(t('counter.goalSet', { value: formatStatLabelLocalized(unit, value) }))
    }
    setEditing(false)
    setOpen(false)
  }

  const handleClearGoal = () => {
    clearPageGoal(page.id)
    onToast?.(t('counter.goalCleared'))
    setEditing(false)
    setOpen(false)
  }

  const changeMode = (unit) => {
    setCounterMode(unit === 'characterCount' ? 'characters' : 'words')
    if (editing) setDraftUnit(unit)
  }

  return (
    <div
      style={rightOffset > 0 ? { '--counter-right-offset': `${rightOffset}px` } : undefined}
      className={clsx(
        'fixed right-3 z-[65] select-none transition-[right] duration-300',
        rightOffset > 0 && 'xl:right-[calc(0.75rem+var(--counter-right-offset,0px))]',
        showFixedToolbar
          ? 'bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-4'
          : 'bottom-[calc(1rem+env(safe-area-inset-bottom))]'
      )}
    >
      {open && (
        <>
          <button
            type="button"
            aria-label={t('counter.closeMenu')}
            className="fixed inset-0 z-[64] cursor-default"
            onClick={() => {
              setOpen(false)
              setEditing(false)
            }}
          />
          <div
            role={editing ? 'dialog' : 'menu'}
            aria-label={t('counter.menu')}
            className="absolute bottom-full right-0 z-[66] mb-2 w-60 rounded-xl border border-zinc-200 bg-white p-1 shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="px-3 py-1.5 text-xs text-zinc-500 dark:text-zinc-400">
              {formatStatLabelLocalized('readingTime', stats.readingTime)}
            </div>
            <div className="my-1 h-px bg-zinc-100 dark:bg-zinc-800" aria-hidden />
            {[
              { key: 'wordCount', label: t('counter.words') },
              { key: 'characterCount', label: t('counter.characters') },
            ].map((item) => {
              const active = (editing ? draftUnit : statKey) === item.key
              return (
                <button
                  key={item.key}
                  type="button"
                  role={editing ? undefined : 'menuitemradio'}
                  aria-checked={editing ? undefined : active}
                  aria-pressed={editing ? active : undefined}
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
              <div className="space-y-1.5 px-2 py-1.5">
                <form
                  className="flex items-center gap-1.5"
                  onSubmit={(e) => {
                    e.preventDefault()
                    submitGoal()
                  }}
                >
                  <input
                    ref={inputRef}
                    type="text"
                    inputMode="numeric"
                    maxLength={MAX_GOAL_DIGITS}
                    value={draft}
                    onChange={(e) =>
                      setDraft(e.target.value.replace(/[^0-9]/g, '').slice(0, MAX_GOAL_DIGITS))
                    }
                    placeholder={t('counter.setGoal')}
                    aria-label={t('counter.goal')}
                    className="min-w-0 flex-1 rounded-md border border-zinc-200 bg-white px-2 py-1 text-base text-zinc-900 outline-none focus:border-zinc-400 md:text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                  />
                  <button
                    type="submit"
                    className="shrink-0 rounded-md bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
                  >
                    {t('common.save')}
                  </button>
                </form>
                {hasGoal && (
                  <button
                    type="button"
                    onClick={handleClearGoal}
                    className="w-full rounded-md px-2 py-1 text-left text-xs text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
                  >
                    {t('counter.clearGoal')}
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                role="menuitem"
                onClick={openGoalEditor}
                className="flex w-full items-center justify-between rounded-md px-3 py-1.5 text-sm text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <span>{t('counter.goal')}</span>
                <span className="text-zinc-500 dark:text-zinc-400">
                  {hasGoal
                    ? formatStatLabelLocalized(GOAL_TO_STAT[page.goalType], page.goalValue)
                    : t('counter.set')}
                </span>
              </button>
            )}
          </div>
        </>
      )}
      <button
        type="button"
        aria-label={`${t('counter.menu')}: ${label}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          setOpen((v) => !v)
          setEditing(false)
        }}
        className="relative z-[65] flex h-7 w-max min-w-7 items-center justify-center rounded-md px-2 text-[13px] tabular-nums text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
      >
        {label}
      </button>
    </div>
  )
}

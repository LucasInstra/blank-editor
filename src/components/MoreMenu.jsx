import { useEffect, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import clsx from 'clsx'
import { useStore } from '../store/useStore'
import {
  TEXT_SIZE_OPTIONS,
  THEME_OPTIONS,
  TYPEFACE_OPTIONS,
  optionLabel,
} from '../lib/editorPreferences'
import { LANGUAGES, useT } from '../lib/i18n'

const rowClass =
  'flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 focus:bg-zinc-100 focus:outline-none dark:text-zinc-100 dark:hover:bg-zinc-800/60 dark:focus:bg-zinc-800/60'

function Separator() {
  return <div className="my-1 h-px bg-zinc-100 dark:bg-zinc-800" aria-hidden />
}

function Switch({ checked }) {
  return (
    <span
      aria-hidden="true"
      className={clsx(
        'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors',
        checked ? 'bg-blue-500' : 'bg-zinc-200 dark:bg-zinc-700'
      )}
    >
      <span
        className={clsx(
          'inline-block h-4 w-4 rounded-full bg-white shadow transition-transform',
          checked ? 'translate-x-[18px]' : 'translate-x-[3px]'
        )}
      />
    </span>
  )
}

function CheckRow({ label, checked, onToggle }) {
  return (
    <button
      type="button"
      role="menuitemcheckbox"
      aria-checked={checked}
      onClick={onToggle}
      className={rowClass}
    >
      <span className="flex-1 text-left">{label}</span>
      {checked && <Check size={16} className="shrink-0 text-zinc-700 dark:text-zinc-200" />}
    </button>
  )
}

export default function MoreMenu({ onClose, onOpenShortcuts }) {
  const t = useT()
  const editorMode = useStore((s) => s.editorMode)
  const toggleEditorMode = useStore((s) => s.toggleEditorMode)
  const theme = useStore((s) => s.theme)
  const setTheme = useStore((s) => s.setTheme)
  const typeface = useStore((s) => s.typeface)
  const setTypeface = useStore((s) => s.setTypeface)
  const textSize = useStore((s) => s.textSize)
  const setTextSize = useStore((s) => s.setTextSize)
  const spellcheck = useStore((s) => s.spellcheck)
  const toggleSpellcheck = useStore((s) => s.toggleSpellcheck)
  const showCounter = useStore((s) => s.showCounter)
  const toggleCounter = useStore((s) => s.toggleCounter)
  const showFixedToolbar = useStore((s) => s.showFixedToolbar)
  const toggleFixedToolbar = useStore((s) => s.toggleFixedToolbar)
  const language = useStore((s) => s.language)
  const setLanguage = useStore((s) => s.setLanguage)
  const [submenu, setSubmenu] = useState(null)
  const menuRef = useRef(null)

  useEffect(() => {
    const first = menuRef.current?.querySelector('[role^="menuitem"]:not([disabled])')
    if (first instanceof HTMLElement) first.focus()
  }, [])

  const handleMenuKeyDown = (e) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
    const items = Array.from(
      menuRef.current?.querySelectorAll('[role^="menuitem"]:not([disabled])') || []
    )
    if (items.length === 0) return
    e.preventDefault()
    const current = items.indexOf(document.activeElement)
    let next = 0
    if (e.key === 'ArrowDown') next = current < 0 ? 0 : (current + 1) % items.length
    else if (e.key === 'ArrowUp') next = current <= 0 ? items.length - 1 : current - 1
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = items.length - 1
    items[next]?.focus()
  }

  const markdownMode = editorMode === 'markdown'
  const shownTypeface = markdownMode ? 'mono' : typeface
  const localizeOptions = (options) =>
    options.map((option) => ({ ...option, label: t(`option.${option.id}`) }))
  const themeOptions = localizeOptions(THEME_OPTIONS)
  const typefaceOptions = localizeOptions(TYPEFACE_OPTIONS)
  const textSizeOptions = localizeOptions(TEXT_SIZE_OPTIONS)

  const submenus = {
    theme: {
      label: t('settings.theme'),
      value: optionLabel(themeOptions, theme),
      options: themeOptions,
      current: theme,
      onSelect: setTheme,
    },
    typeface: {
      label: t('settings.typeface'),
      value: optionLabel(typefaceOptions, shownTypeface),
      options: markdownMode
        ? typefaceOptions.filter((o) => o.id === 'mono')
        : typefaceOptions,
      current: shownTypeface,
      onSelect: setTypeface,
      disabled: markdownMode,
    },
    textSize: {
      label: t('settings.textSize'),
      value: optionLabel(textSizeOptions, textSize),
      options: textSizeOptions,
      current: textSize,
      onSelect: setTextSize,
    },
    language: {
      label: t('settings.language'),
      value: LANGUAGES.find((o) => o.id === language)?.label || LANGUAGES[0].label,
      options: LANGUAGES,
      current: language,
      onSelect: setLanguage,
    },
  }

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={t('settings.title')}
      onKeyDown={handleMenuKeyDown}
      className="absolute right-0 top-full z-50 mt-2 max-h-[calc(100dvh-4rem)] w-[230px] overflow-y-auto overscroll-contain rounded-xl border border-zinc-200 bg-white p-1 shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
    >
      <button
        type="button"
        role="menuitemcheckbox"
        aria-checked={markdownMode}
        onClick={() => {
          if (!markdownMode && submenu === 'typeface') setSubmenu(null)
          toggleEditorMode()
        }}
        className={rowClass}
      >
        <span className="flex-1 text-left">{t('settings.markdownMode')}</span>
        <Switch checked={markdownMode} />
      </button>

      <Separator />

      {Object.entries(submenus).map(([key, item]) => {
        const expanded = submenu === key && !item.disabled
        return (
          <div key={key}>
            <button
              type="button"
              role="menuitem"
              aria-expanded={expanded}
              disabled={item.disabled}
              onClick={() => setSubmenu(expanded ? null : key)}
              className={clsx(rowClass, item.disabled && 'pointer-events-none opacity-50')}
            >
              <span className="flex-1 text-left">{item.label}</span>
              <span className="text-sm font-normal text-zinc-500 dark:text-zinc-400">
                {item.value}
              </span>
            </button>
            {expanded && (
              <div
                role="group"
                aria-label={item.label}
                className="mb-1 ml-2 mr-1 space-y-0.5 rounded-lg bg-zinc-50 p-1 dark:bg-zinc-800/50"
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
                        'flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-sm focus:bg-zinc-200/60 focus:outline-none dark:focus:bg-zinc-700/60',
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

      <CheckRow
        label={t('settings.wordCounter')}
        checked={showCounter}
        onToggle={toggleCounter}
      />
      <CheckRow
        label={t('settings.formattingToolbar')}
        checked={showFixedToolbar}
        onToggle={toggleFixedToolbar}
      />
      <CheckRow
        label={t('settings.spellcheck')}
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
        <span className="flex-1 text-left">{t('settings.shortcuts')}</span>
      </button>
    </div>
  )
}

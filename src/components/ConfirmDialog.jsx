import { useEffect, useId, useRef, useState } from 'react'
import clsx from 'clsx'
import { useModalFocus } from '../lib/useModalFocus'
import { useT } from '../lib/i18n'

export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  cancelLabel,
  tone = 'danger',
  onConfirm,
  onCancel,
}) {
  const t = useT()
  const titleId = useId()
  const descId = useId()
  const dialogRef = useModalFocus(onCancel)
  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-4"
      role={tone === 'danger' ? 'alertdialog' : 'dialog'}
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={message ? descId : undefined}
    >
      <button
        type="button"
        aria-label={t('confirm.closeDialog')}
        className="absolute inset-0 bg-zinc-950/40 backdrop-blur-[2px]"
        onClick={onCancel}
      />
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="relative max-h-[calc(100dvh-2rem)] w-full max-w-sm overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl outline-none dark:border-zinc-800 dark:bg-zinc-900"
      >
        <h2 id={titleId} className="break-words text-base font-semibold text-zinc-900 dark:text-zinc-50">
          {title}
        </h2>
        {message && (
          <p id={descId} className="mt-2 break-words text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
            {message}
          </p>
        )}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-zinc-200 px-3.5 py-2 text-sm text-zinc-600 transition-colors hover:bg-zinc-100 sm:px-3 sm:py-1.5 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            {cancelLabel ?? t('common.cancel')}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={clsx(
              'rounded-md px-3.5 py-2 text-sm font-medium text-white transition-colors sm:px-3 sm:py-1.5',
              tone === 'danger'
                ? 'bg-red-600 hover:bg-red-500'
                : 'bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200'
            )}
          >
            {confirmLabel ?? t('confirm.confirmDelete')}
          </button>
        </div>
      </div>
    </div>
  )
}

export function PromptDialog({
  title,
  label,
  initialValue = '',
  placeholder = '',
  confirmLabel,
  allowEmpty = true,
  onConfirm,
  onCancel,
}) {
  const t = useT()
  const titleId = useId()
  const [value, setValue] = useState(initialValue)
  const inputRef = useRef(null)
  const dialogRef = useModalFocus(onCancel)

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      inputRef.current?.focus()
      inputRef.current?.select()
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  const submit = (e) => {
    e?.preventDefault()
    const trimmed = value.trim()
    if (!allowEmpty && !trimmed) return
    onConfirm(trimmed)
  }

  const inputEl = (
    <input
      ref={inputRef}
      type="text"
      value={value}
      aria-label={label ? undefined : title}
      onChange={(e) => setValue(e.target.value)}
      placeholder={placeholder}
      className="mt-1 w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-base text-zinc-900 outline-none focus:border-zinc-400 sm:py-1.5 sm:text-sm dark:border-zinc-700 dark:bg-zinc-800/50 dark:text-zinc-100"
    />
  )

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <button
        type="button"
        aria-label={t('confirm.closeDialog')}
        className="absolute inset-0 bg-zinc-950/40 backdrop-blur-[2px]"
        onClick={onCancel}
      />
      <form
        ref={dialogRef}
        tabIndex={-1}
        onSubmit={submit}
        className="relative max-h-[calc(100dvh-2rem)] w-full max-w-sm overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl outline-none dark:border-zinc-800 dark:bg-zinc-900"
      >
        <h2 id={titleId} className="break-words text-base font-semibold text-zinc-900 dark:text-zinc-50">
          {title}
        </h2>
        {label ? (
          <label className="mt-3 block text-xs text-zinc-500 dark:text-zinc-400">
            {label}
            {inputEl}
          </label>
        ) : (
          <div className="mt-3">{inputEl}</div>
        )}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-zinc-200 px-3.5 py-2 text-sm text-zinc-600 transition-colors hover:bg-zinc-100 sm:px-3 sm:py-1.5 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            disabled={!allowEmpty && !value.trim()}
            className="rounded-md bg-zinc-900 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-50 sm:px-3 sm:py-1.5 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            {confirmLabel ?? t('confirm.save')}
          </button>
        </div>
      </form>
    </div>
  )
}

export default ConfirmDialog

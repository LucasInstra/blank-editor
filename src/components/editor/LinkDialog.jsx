import { useEffect, useRef, useState } from 'react'
import { useModalFocus } from '../../lib/useModalFocus'
import { normalizeLinkUrl } from '../../lib/markdownEditing'
import { useT } from '../../lib/i18n'

/**
 * Mounted fresh each time the dialog opens, so the initial selection and link
 * values are captured once from the editor state. Also supports Markdown mode
 * through the `markdown` prop (text/selection callbacks instead of TipTap).
 */
export default function LinkDialog({ editor, markdown, onClose }) {
  const t = useT()
  const [initial] = useState(() => {
    if (markdown) {
      return {
        from: 0,
        to: 0,
        selected: markdown.selected || '',
        href: markdown.href || '',
        existing: Boolean(markdown.existing),
      }
    }
    const { from, to, empty } = editor.state.selection
    const attrs = editor.getAttributes('link')
    const selected = empty ? '' : editor.state.doc.textBetween(from, to, ' ')
    return {
      from,
      to,
      selected,
      href: attrs.href || '',
      existing: Boolean(attrs.href) || editor.isActive('link'),
    }
  })
  const selectionRef = useRef({ from: initial.from, to: initial.to })
  const [text, setText] = useState(initial.selected)
  const [url, setUrl] = useState(initial.href)
  const [urlError, setUrlError] = useState('')
  const existing = initial.existing
  const textRef = useRef(null)
  const urlRef = useRef(null)
  const dialogRef = useModalFocus(onClose)

  const collapsedExisting = !markdown && existing && initial.from === initial.to

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (initial.selected || collapsedExisting) urlRef.current?.focus()
      else textRef.current?.focus()
    })
    return () => cancelAnimationFrame(frame)
  }, [initial.selected, collapsedExisting])

  const apply = (e) => {
    e?.preventDefault()
    const rawTrimmed = url.trim()
    const href = normalizeLinkUrl(rawTrimmed)
    if (rawTrimmed && !href) {
      setUrlError(t('link.invalidUrl'))
      urlRef.current?.focus()
      return
    }
    setUrlError('')
    if (markdown) {
      if (!href) {
        if (markdown.existing) markdown.onRemove?.()
        onClose()
        return
      }
      markdown.onApply?.({
        text: text.trim(),
        href,
        selected: markdown.selected || '',
        selectedStart: markdown.start,
        selectedEnd: markdown.end,
      })
      onClose()
      return
    }
    if (!editor || editor.isDestroyed) {
      onClose()
      return
    }
    const range = selectionRef.current || editor.state.selection
    const isCollapsed = range.from === range.to
    if (!href) {
      if (existing) editor.chain().focus().extendMarkRange('link').unsetLink().run()
      onClose()
      return
    }
    const selectedNow = isCollapsed
      ? ''
      : editor.state.doc.textBetween(range.from, range.to, ' ')
    if (collapsedExisting) {
      editor.chain().focus().extendMarkRange('link').setLink({ href }).run()
      onClose()
      return
    }
    const linkText = text.trim() || (isCollapsed ? href : selectedNow)
    if (isCollapsed) {
      editor
        .chain()
        .focus()
        .insertContentAt(range.from, {
          type: 'text',
          text: linkText,
          marks: [{ type: 'link', attrs: { href } }],
        })
        .run()
    } else if (!text.trim() || text === selectedNow) {
      editor.chain().focus().setTextSelection(range).setLink({ href }).run()
    } else {
      // Preserve existing inline marks (bold, italic, underline, etc.) at range.from.
      const resolved = editor.state.doc.resolve(Math.min(range.from + 1, editor.state.doc.content.size))
      const preservedMarks = resolved
        .marks()
        .filter((mark) => mark.type.name !== 'link')
        .map((mark) => ({ type: mark.type.name, attrs: mark.attrs }))
      editor
        .chain()
        .focus()
        .insertContentAt(range, {
          type: 'text',
          text: linkText,
          marks: [...preservedMarks, { type: 'link', attrs: { href } }],
        })
        .run()
    }
    onClose()
  }

  const remove = () => {
    if (markdown) {
      markdown.onRemove?.()
      onClose()
      return
    }
    editor?.chain().focus().extendMarkRange('link').unsetLink().run()
    onClose()
  }

  const openLink = () => {
    const href = normalizeLinkUrl(url)
    if (href) window.open(href, '_blank', 'noopener,noreferrer')
  }

  const title = existing ? t('link.editTitle') : t('link.addTitle')

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <button
        type="button"
        aria-label={t('confirm.closeDialog')}
        className="absolute inset-0 bg-zinc-950/35 backdrop-blur-[1px]"
        onClick={onClose}
      />
      <form
        ref={dialogRef}
        tabIndex={-1}
        onSubmit={apply}
        className="relative max-h-[calc(100dvh-2rem)] w-full max-w-sm overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl outline-none dark:border-zinc-800 dark:bg-zinc-900"
      >
        <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">{title}</h2>
        {!collapsedExisting && (
          <label className="mt-4 block text-xs text-zinc-500 dark:text-zinc-400">
            {t('link.textLabel')}{' '}
            <span className="text-zinc-400 dark:text-zinc-500">{t('link.textOptional')}</span>
            <input
              ref={textRef}
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={t('link.textPlaceholder')}
              className="mt-1 w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-base text-zinc-900 outline-none focus:border-zinc-400 sm:py-1.5 sm:text-sm dark:border-zinc-700 dark:bg-zinc-800/50 dark:text-zinc-100"
            />
          </label>
        )}
        <label className="mt-3 block text-xs text-zinc-500 dark:text-zinc-400">
          {t('link.urlLabel')}
          <input
            ref={urlRef}
            type="text"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value)
              if (urlError) setUrlError('')
            }}
            placeholder="https://"
            aria-invalid={Boolean(urlError)}
            className="mt-1 w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-base text-zinc-900 outline-none focus:border-zinc-400 sm:py-1.5 sm:text-sm dark:border-zinc-700 dark:bg-zinc-800/50 dark:text-zinc-100"
          />
        </label>
        {urlError && (
          <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">{urlError}</p>
        )}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {existing && (
              <>
                <button
                  type="button"
                  onClick={remove}
                  className="rounded-md px-2 py-2 text-sm text-red-600 hover:bg-red-50 sm:py-1.5 dark:text-red-400 dark:hover:bg-red-950/30"
                >
                  {t('link.remove')}
                </button>
                <button
                  type="button"
                  onClick={openLink}
                  className="rounded-md px-2 py-2 text-sm text-zinc-600 hover:bg-zinc-100 sm:py-1.5 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  {t('share.open').split(' ')[0]}
                </button>
              </>
            )}
          </div>
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-zinc-200 px-3 py-2 text-sm text-zinc-600 hover:bg-zinc-100 sm:py-1.5 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              className="rounded-md bg-zinc-900 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-800 sm:py-1.5 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              {existing ? t('common.save') : t('link.apply')}
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}

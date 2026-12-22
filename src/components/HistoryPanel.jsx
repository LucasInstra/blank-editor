import { useMemo } from 'react'
import clsx from 'clsx'
import RightPanel from './RightPanel'
import {
  buildHistoryGroups,
  formatRelativeUpdated,
  formatSnapshotClock,
  formatWordChange,
} from '../lib/pageHistory'
import { useStore } from '../store/useStore'
import { useT } from '../lib/i18n'

export default function HistoryPanel({
  page,
  snapshots,
  activePreviewId,
  onClose,
  onSelectSnapshot,
  onSaveVersion,
}) {
  const t = useT()
  const language = useStore((s) => s.language)
  const groups = useMemo(
    () => buildHistoryGroups(snapshots, language),
    [snapshots, language]
  )

  return (
    <RightPanel
      title={t('history.title')}
      onClose={onClose}
      width={340}
      footer={
        <div className="border-t border-zinc-100 px-4 py-3 dark:border-zinc-800">
          <button
            type="button"
            onClick={onSaveVersion}
            disabled={Boolean(activePreviewId)}
            title={activePreviewId ? t('history.saveHint') : undefined}
            className="w-full rounded-md border border-zinc-200 px-3 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:cursor-default disabled:opacity-50 disabled:hover:bg-transparent dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800 dark:disabled:hover:bg-transparent"
          >
            {t('history.saveCurrent')}
          </button>
        </div>
      }
    >
      <div className="space-y-1 pb-2">
        <button
          type="button"
          aria-current={activePreviewId === null ? 'true' : undefined}
          onClick={() => onSelectSnapshot(null)}
          className={clsx(
            'flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm',
            activePreviewId === null
              ? 'bg-zinc-100 font-medium text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100'
              : 'text-zinc-600 hover:bg-zinc-50 dark:text-zinc-300 dark:hover:bg-zinc-800/60'
          )}
        >
          <span>{t('history.current')}</span>
          {page?.updatedAt && (
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
              {formatRelativeUpdated(page.updatedAt, undefined, language)}
            </span>
          )}
        </button>

        {groups.length === 0 && (
          <p className="px-3 py-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
            {t('history.empty')}
          </p>
        )}

        {groups.map((group) => (
          <div key={group.key} className="pt-2">
            <div className="px-3 pb-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {group.label}
            </div>
            <div className="space-y-0.5">
              {group.rows.map((row) => {
                const selected = activePreviewId === row.id
                return (
                  <button
                    key={row.id}
                    type="button"
                    aria-current={selected ? 'true' : undefined}
                    onClick={() => onSelectSnapshot(row)}
                    className={clsx(
                      'flex w-full flex-col items-start rounded-md px-3 py-2 text-left transition-colors',
                      selected
                        ? 'bg-zinc-100 dark:bg-zinc-800'
                        : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                    )}
                  >
                    <span className="flex w-full items-center justify-between gap-2 text-sm text-zinc-800 dark:text-zinc-100">
                      <span className="truncate">{row.label}</span>
                      <span className="shrink-0 text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                        {formatSnapshotClock(row.createdAt, language)}
                      </span>
                    </span>
                    <span className="mt-0.5 flex w-full items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                      <span>{row.source === 'manual' ? t('history.manual') : t('history.auto')}</span>
                      <span className="tabular-nums">{formatWordChange(row.wordChange, language)}</span>
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </RightPanel>
  )
}

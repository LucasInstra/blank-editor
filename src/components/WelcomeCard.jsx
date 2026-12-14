const LOGO_PATHS = [
  'M4.50391 0.900391L12.5537 0.958008L12.751 0.969727C13.7276 1.07414 14.515 1.88867 14.5244 2.89648L14.6201 12.0547C14.6256 12.582 14.4168 13.0759 14.042 13.4414L14.043 13.4424C13.6798 13.7974 13.1987 13.9929 12.6914 13.998C12.6218 14.2376 12.4926 14.4566 12.3135 14.6367C12.0251 14.9267 11.6376 15.084 11.2324 15.084H11.2207L3.02637 15.0254H3.02539C2.19993 15.0189 1.50689 14.3557 1.49805 13.5195L1.40039 4.2041C1.3964 3.80142 1.55224 3.41827 1.83691 3.13281C2.03404 2.93517 2.27743 2.80079 2.54102 2.73438C2.56372 2.25029 2.76513 1.79842 3.11426 1.45703V1.45605C3.50319 1.07657 4.00506 0.923809 4.46973 0.900391L4.48633 0.899414L4.50391 0.900391Z',
]

export default function WelcomeCard({ onDismiss }) {
  return (
    <div
      className="fixed right-4 top-4 bottom-4 z-[80] flex w-[min(520px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white p-8 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
      role="dialog"
      aria-label="Welcome to Blank Page"
    >
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900">
          <svg
            viewBox="0 0 16 16"
            className="h-7 w-7"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.3"
            aria-hidden="true"
          >
            <rect x="3.2" y="1.6" width="9.6" height="12.8" rx="1.4" transform="rotate(4 8 8)" />
            {LOGO_PATHS.map((d) => (
              <path key={d} d={d} fill="currentColor" stroke="none" opacity="0.2" />
            ))}
          </svg>
        </span>
      </div>
      <h1 className="mt-6 text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
        The simplest way to write
      </h1>
      <p className="mt-2 text-base text-zinc-500 dark:text-zinc-400">
        No setup or fuss, just open a tab and start writing.
      </p>
      <div className="mt-7 space-y-4 text-[15px] leading-relaxed text-zinc-700 dark:text-zinc-300">
        <p>
          Most text editors are bloated with features you'll never use. They get in the way and
          make writing harder than it needs to be.
        </p>
        <p>
          Blank Page keeps it simple. No setup, no complex file systems, no clutter. Just the
          essentials to think and write clearly.
        </p>
        <p>
          Whether you're drafting a blog post, a difficult email, or a quick note for yourself,
          writing here feels easier.
        </p>
      </div>
      <div className="mt-auto pt-8">
        <div className="flex items-center justify-between gap-4 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-950/50">
          <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
            Get focused and write with clarity.
          </p>
          <button
            type="button"
            onClick={onDismiss}
            className="shrink-0 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            Start writing
          </button>
        </div>
        <p className="mt-4 text-xs text-zinc-400 dark:text-zinc-500">
          No account needed. Everything is saved in this browser.
        </p>
      </div>
    </div>
  )
}

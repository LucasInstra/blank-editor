import { useMemo } from 'react'
import { markdownToSafeHtml } from '../lib/markdown'
import { usePlainImageOffsets } from '../lib/useImageOffsets'

/** Keep wide tables inside a local horizontal scroller instead of widening the page. */
function wrapTables(html) {
  if (!html) return ''
  return html
    .replace(/<table(\s[^>]*)?>/gi, '<div class="w-full max-w-full overflow-x-auto">$&')
    .replace(/<\/table>/gi, '$&</div>')
}

/** Read-only rendered view of stored Markdown, used for preview and snapshot previews. */
export default function ReadOnlyPreview({ content, className = '' }) {
  const html = useMemo(() => wrapTables(markdownToSafeHtml(content || '')), [content])
  const ref = usePlainImageOffsets(content || '')
  return (
    <div
      ref={ref}
      className={`prose-editor preview-content w-full min-w-0 break-words ${className}`}
      // Content is generated locally from the user's own Markdown by TipTap.
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}

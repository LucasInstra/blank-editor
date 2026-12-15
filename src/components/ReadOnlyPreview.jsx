import { useMemo } from 'react'
import { markdownToSafeHtml } from '../lib/markdown'
import { usePlainImageOffsets } from '../lib/useImageOffsets'

/** Read-only rendered view of stored Markdown, used for preview and snapshot previews. */
export default function ReadOnlyPreview({ content, className = '' }) {
  const html = useMemo(() => markdownToSafeHtml(content || ''), [content])
  const ref = usePlainImageOffsets(content || '')
  return (
    <div
      ref={ref}
      className={`prose-editor preview-content w-full ${className}`}
      // Content is generated locally from the user's own Markdown by TipTap.
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}

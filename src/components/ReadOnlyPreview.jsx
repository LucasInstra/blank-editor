import { useMemo } from 'react'
import { markdownToPreviewHtml } from '../lib/markdown'
import { usePlainImageOffsets } from '../lib/useImageOffsets'

/** Read-only rendered view of stored Markdown, used for preview and snapshot previews. */
export default function ReadOnlyPreview({ content, className = '' }) {
  const html = useMemo(() => markdownToPreviewHtml(content || ''), [content])
  const ref = usePlainImageOffsets(content || '')
  return (
    <div
      ref={ref}
      className={`prose-editor preview-content w-full min-w-0 break-words ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}

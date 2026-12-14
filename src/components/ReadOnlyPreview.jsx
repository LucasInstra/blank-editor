import { useMemo } from 'react'
import { markdownToHtml } from '../lib/fileTransfer'

/** Read-only rendered view of stored Markdown, used for preview and snapshot previews. */
export default function ReadOnlyPreview({ content, className = '' }) {
  const html = useMemo(() => markdownToHtml(content || ''), [content])
  return (
    <div
      className={`prose-editor preview-content w-full ${className}`}
      // Content is generated locally from the user's own Markdown by TipTap.
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}

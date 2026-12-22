import FormattingToolbarBase from './FormattingToolbarBase'

export default function MarkdownToolbar({ state, onCommand }) {
  return <FormattingToolbarBase state={state} onCommand={onCommand} />
}

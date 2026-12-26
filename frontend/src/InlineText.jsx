export default function InlineText({ value, label, onSave }) {
  return <input className="inlineText" aria-label={label} defaultValue={value ?? ''}
    onBlur={event => {
      const next = event.currentTarget.value.trim()
      if (next && next !== value) onSave(next)
      else event.currentTarget.value = value ?? ''
    }}
    onKeyDown={event => {
      if (event.nativeEvent.isComposing) return
      if (event.key === 'Escape') event.currentTarget.value = value ?? ''
      if (event.key === 'Enter' || event.key === 'Escape') {
        event.preventDefault()
        event.currentTarget.blur()
      }
    }}/>
}

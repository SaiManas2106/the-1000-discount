import type { ClipboardEvent, DragEvent } from 'react'

type FieldProps = {
  name: string
  label: string
  text: string
  error?: string
  hintId?: string
  origin?: string
  onChange: (text: string) => void
}

export function AmountField({ name, label, text, error, onChange, hintId = 'format', origin }: FieldProps) {
  // Single-line inputs silently strip line breaks. Keep them visible and invalid.
  function preserveBreaks(event: ClipboardEvent<HTMLInputElement> | DragEvent<HTMLInputElement>) {
    const data = 'clipboardData' in event ? event.clipboardData : event.dataTransfer
    const incoming = data.getData('text/plain')
    if (!/[\r\n]/.test(incoming)) return
    event.preventDefault()
    const { selectionStart, selectionEnd } = event.currentTarget
    const marked = incoming.replace(/\r\n?|\n/g, '↵')
    onChange(text.slice(0, selectionStart ?? 0) + marked + text.slice(selectionEnd ?? text.length))
  }

  return (
    <div>
      <label htmlFor={name}>{label}</label>
      {origin && <span className="origin" id={name + '-origin'}>{origin}</span>}
      {/* React's onChange skips replacing a selection with identical digits. That still counts as a manual edit. */}
      <input id={name} type="text" inputMode="decimal" autoComplete="off" spellCheck={false}
        onPaste={preserveBreaks} onDrop={preserveBreaks}
        value={text} onInput={event => onChange(event.currentTarget.value)} aria-invalid={!!error}
        aria-describedby={[error && name + '-error', origin && name + '-origin', hintId].filter(Boolean).join(' ')} />
      {error && <span className="error" id={name + '-error'}>{error}</span>}
    </div>
  )
}

import { ArrowLeftRight, Minus, Plus } from 'lucide-react'
import { AmountField } from './AmountField'
import {
  allocationAt, allocationIds, editedAmount, lineIds, replaceEdit,
  type AllocationId, type AllocationList, type Edit, type EditError, type LineId,
} from './allocationEdits'
import { allocationNames, dollars, lineNames } from './allocationExplanation'
import { parseDecimal, type Version } from './money'

type Props = {
  original: Record<Version, AllocationList>
  version: Version
  line: LineId
  edits: Edit[]
  errors: EditError[]
  onChange: (edits: Edit[]) => void
  onSelect: (version: Version, line: LineId) => void
}

export function AllocationEditor({ original, version, line, edits, errors, onChange, onSelect }: Props) {
  const expected = original['2027-04']
  const amount = (id: AllocationId) => editedAmount(original[version], edits, line, id)
  function change(allocationId: AllocationId, value: string | null) {
    onChange(replaceEdit(edits, { lineId: line, allocationId, amount: value }))
  }

  function focusAmount(id: AllocationId) {
    // The amount field may only exist after adding a slot or switching lines.
    requestAnimationFrame(() => document.getElementById('allocation-' + id)?.focus())
  }

  function swap() {
    const next = replaceEdit(edits, { lineId: 'bundle', allocationId: 'component-a', amount: amount('component-b') })
    onChange(replaceEdit(next, { lineId: 'bundle', allocationId: 'component-b', amount: amount('component-a') }))
  }

  function repair() {
    const changes: Edit[] = []
    for (const lineId of lineIds) {
      for (const allocationId of allocationIds) {
        const target = allocationAt(expected, lineId, allocationId)
        if (target !== allocationAt(original[version], lineId, allocationId)) {
          changes.push({ lineId, allocationId, amount: target })
        }
      }
    }
    onChange(changes)
  }

  const otherErrors = errors.filter(e => e.version !== version || e.lineId !== line)
  const a = parseDecimal(amount('component-a'))
  const b = parseDecimal(amount('component-b'))
  const canSwap = 'units' in a && 'units' in b && a.units !== b.units

  return (
    <div className="allocation-editor">
      <h3>Edit the observed amounts</h3>
      <p>Edit what the Function sees. The ID check compares each allocation with its expected line and amount.</p>
      <div className="editor-selectors">
        <label>API version
          <select id="allocation-version" value={version} onChange={event => onSelect(event.target.value as Version, line)}>
            <option>2027-01</option><option>2027-04</option>
          </select>
        </label>
        <label>Cart line
          <select id="allocation-line" value={line} onChange={event => onSelect(version, event.target.value as LineId)}>
            {lineIds.map(id => <option key={id} value={id}>{lineNames[id]}</option>)}
          </select>
        </label>
      </div>
      <div className="editor-slots">
        {allocationIds.map(id => {
          const value = amount(id)
          const target = allocationAt(expected, line, id)
          const label = allocationNames[id]
          const name = 'allocation-' + id
          const hint = target === null ? 'No allocation expected' : 'Expected ' + dollars(target)
          const error = errors.find(e => e.version === version && e.lineId === line && e.allocationId === id)
          return (
            <div className="editor-slot" key={id}>
              {value === null
                ? <div><strong>{label}</strong><span id={name + '-absent'}>{target === null ? 'Absent as expected' : 'Missing · ' + hint}</span></div>
                : <div className="fields">
                    <AmountField name={name} text={value} label={label} origin={hint}
                      hintId="edit-format" error={error?.message} onChange={next => change(id, next)} />
                  </div>}
              <button type="button" className="slot-action" aria-label={(value === null ? 'Add ' : 'Remove ') + label}
                aria-describedby={value === null ? name + '-absent' : undefined}
                onClick={() => {
                  change(id, value === null ? '' : null)
                  if (value === null) focusAmount(id)
                }}>
                {value === null ? <><Plus size={14} aria-hidden />Add</> : <><Minus size={14} aria-hidden />Remove</>}
              </button>
            </div>
          )
        })}
      </div>
      <p id="edit-format">Use 1–12 digits and up to 6 decimals. Zero keeps an allocation present. Remove marks it absent.</p>
      {otherErrors.map(error => (
        <button type="button" key={error.version + error.lineId + error.allocationId} className="edit-alert"
          onClick={() => {
            onSelect(error.version, error.lineId)
            focusAmount(error.allocationId)
          }}>
          Fix {error.version} · {lineNames[error.lineId]} · {allocationNames[error.allocationId]}
        </button>
      ))}
      <div className="editor-actions">
        {line === 'bundle' && <button type="button" disabled={!canSwap} onClick={swap}>
          <ArrowLeftRight size={15} aria-hidden /> Swap A and B
        </button>}
        <button type="button" onClick={repair}>Use expected</button>
        <button type="button" onClick={() => onChange([])} disabled={!edits.length}>Restore API</button>
      </div>
      <p className="editor-help"><strong>Use expected</strong> repairs all three lines for {version}. <strong>Restore API</strong> brings back its generated values.</p>
    </div>
  )
}

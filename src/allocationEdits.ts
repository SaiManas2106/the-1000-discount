import { formatDecimal, parseDecimal, type Version } from './money'

export const lineIds = ['bundle', 'split-a', 'split-b'] as const
export const allocationIds = ['component-a', 'component-b', 'offer'] as const
export type LineId = typeof lineIds[number]
export type AllocationId = typeof allocationIds[number]
export type AllocationList = Record<LineId, { id: AllocationId; amount: string }[]>

// null explicitly removes an allocation. An empty string is an incomplete reading.
export type Edit = { lineId: LineId; allocationId: AllocationId; amount: string | null }
export type Edits = Record<Version, Edit[]>
export type EditError = Omit<Edit, 'amount'> & { version: Version; message: string }
export type Issue = Omit<Edit, 'amount'> & {
  kind: 'missing' | 'unexpected' | 'amount'
  expected: string | null
  actual: string | null
}

export function allocationAt(list: AllocationList, line: LineId, id: AllocationId) {
  return list[line].find(item => item.id === id)?.amount ?? null
}

export function editedAmount(list: AllocationList, edits: Edit[], line: LineId, id: AllocationId) {
  const edit = edits.find(e => e.lineId === line && e.allocationId === id)
  return edit ? edit.amount : allocationAt(list, line, id)
}

export function replaceEdit(edits: Edit[], edit: Edit) {
  return [...edits.filter(e => e.lineId !== edit.lineId || e.allocationId !== edit.allocationId), edit]
}

// The same ID can occur on different lines. Never collapse occurrences across the cart.
export function applyEdits(original: AllocationList, edits: Edit[], version: Version) {
  const values: AllocationList = { bundle: [], 'split-a': [], 'split-b': [] }
  const errors: EditError[] = []
  const ordered: Edit[] = []
  if (!Array.isArray(edits) || edits.length > lineIds.length * allocationIds.length) {
    throw new TypeError('Expected at most nine allocation edits per version.')
  }
  for (const edit of edits) {
    if (!edit || !lineIds.includes(edit.lineId) || !allocationIds.includes(edit.allocationId)) {
      throw new TypeError('Unknown line or allocation ID.')
    }
  }
  for (const lineId of lineIds) {
    for (const allocationId of allocationIds) {
      const changes = edits.filter(e => e.lineId === lineId && e.allocationId === allocationId)
      if (changes.length > 1) throw new Error('Duplicate edit on ' + lineId)
      const edit = changes[0]
      if (edit) ordered.push({ lineId, allocationId, amount: edit.amount })
      const amount = edit ? edit.amount : allocationAt(original, lineId, allocationId)
      if (amount === null) continue
      const parsed = parseDecimal(amount)
      if ('error' in parsed) errors.push({ version, lineId, allocationId, message: parsed.error })
      else values[lineId].push({ id: allocationId, amount: formatDecimal(parsed.units, 'USD') })
    }
  }
  return { values, edits: ordered, errors }
}

// Both lists use canonical decimal strings. Presence and value are separate checks.
export function allocationIssues(expected: AllocationList, actual: AllocationList): Issue[] {
  const issues: Issue[] = []
  for (const lineId of lineIds) {
    for (const allocationId of allocationIds) {
      const target = allocationAt(expected, lineId, allocationId)
      const amount = allocationAt(actual, lineId, allocationId)
      if (target === amount) continue
      const kind = amount === null ? 'missing' : target === null ? 'unexpected' : 'amount'
      issues.push({ lineId, allocationId, kind, expected: target, actual: amount })
    }
  }
  return issues
}

import { expect, it } from 'vitest'
import { allocationCheck } from './allocationCheck'
import { replaceEdit, type Edit } from './allocationEdits'
import sample from './examples/synthetic-allocation-check.json'

function read(old: Edit[], corrected: Edit[]) {
  const { report } = allocationCheck('3.00', '2.00', false, { '2027-01': old, '2027-04': corrected })
  if (!report) throw new Error('Expected valid edits')
  expect(report.expectedAllocations).toEqual(sample.expectedAllocations)
  expect(report.expectedTotal).toBe('10.00')
  return report
}

const swap: Edit[] = [
  { lineId: 'bundle', allocationId: 'component-a', amount: '2.0000' },
  { lineId: 'bundle', allocationId: 'component-b', amount: '3' },
]

it('finds two swapped component amounts even when every line and the total match', () => {
  const result = read([], swap)
  expect(result['2027-01']).toEqual(sample['2027-01'])
  const after = result['2027-04']
  expect(after).toMatchObject({
    total: '10.00', totalMatches: true, linesMatch: true, allocationsMatch: false, edits: swap,
    issues: [
      { lineId: 'bundle', allocationId: 'component-a', kind: 'amount', expected: '3.00', actual: '2.00' },
      { lineId: 'bundle', allocationId: 'component-b', kind: 'amount', expected: '2.00', actual: '3.00' },
    ],
  })
  expect(after.explanation).toContain('Component A shows $2.00 instead of $3.00')
  expect(after.explanation).toContain('Component B shows $3.00 instead of $2.00')
  expect(read([], [...swap].reverse())).toEqual(result)
})

it('preserves both APIs independently and stops describing a defect once repaired', () => {
  const repaired = read([
    { lineId: 'bundle', allocationId: 'component-a', amount: '3' },
    { lineId: 'bundle', allocationId: 'component-b', amount: '2.00' },
    { lineId: 'split-b', allocationId: 'offer', amount: null },
  ], [{ lineId: 'split-a', allocationId: 'offer', amount: '5.000001' }])
  expect(repaired['2027-01']).toMatchObject({
    totalMatches: true, linesMatch: true, allocationsMatch: true, issues: [],
    explanation: 'The total, all three lines and every allocation match.',
  })
  expect(repaired['2027-04']).toMatchObject({
    difference: '+0.000001', linesMatch: false, allocationsMatch: false,
    explanation: 'Split A is $0.000001 over. The total is $0.000001 over.',
  })
})

it('detects an offer moved to a different split even if the total passes', () => {
  const result = read([], [
    { lineId: 'split-a', allocationId: 'offer', amount: null },
    { lineId: 'split-b', allocationId: 'offer', amount: '5' },
  ])['2027-04']
  expect(result.totalMatches).toBe(true)
  expect(result.linesMatch).toBe(false)
  expect(result.issues).toEqual([
    { lineId: 'split-a', allocationId: 'offer', kind: 'missing', expected: '5.00', actual: null },
    { lineId: 'split-b', allocationId: 'offer', kind: 'unexpected', expected: null, actual: '5.00' },
  ])
  expect(result.explanation).toBe('Split A is $5.00 short. Split B is $5.00 over. The line errors cancel, so a total-only test passes.')
})

it('distinguishes absence, explicit zero, incorrect ownership and equivalent decimals', () => {
  const zero: Edit = { lineId: 'split-b', allocationId: 'offer', amount: '0' }
  const after = read([], [zero])['2027-04']
  expect(after.linesMatch).toBe(true)
  expect(after.allocationsMatch).toBe(false)
  expect(after.explanation).toContain('Split B · Offer has an unexpected $0.00.')
  expect(read([], [{ ...zero, amount: null }])['2027-04'].allocationsMatch).toBe(true)
  const { report } = allocationCheck('0', '2', false, {
    '2027-01': [], '2027-04': [{ lineId: 'bundle', allocationId: 'component-a', amount: null }],
  })
  expect(report?.['2027-04'].explanation).toContain('Component A is missing. Expected $0.00.')
  const changed = read([], [
    { lineId: 'split-a', allocationId: 'offer', amount: null },
    { lineId: 'split-a', allocationId: 'component-b', amount: '5.00' },
  ])['2027-04']
  expect(changed.linesMatch).toBe(true)
  expect(changed.allocationsMatch).toBe(false)
  const same = read([], [{ lineId: 'split-a', allocationId: 'offer', amount: '5.00000' }])['2027-04']
  expect(same.allocationsMatch).toBe(true)
  expect(same.edits[0]?.amount).toBe('5.00000')
})

it('keeps nine large allocations exact and only changes a single slot per edit', () => {
  const edits: Edit[] = []
  for (const lineId of ['bundle', 'split-a', 'split-b'] as const) {
    for (const allocationId of ['component-a', 'component-b', 'offer'] as const) {
      edits.push({ lineId, allocationId, amount: '999999999999.999999' })
    }
  }
  const after = read([], edits)['2027-04']
  expect(after.total).toBe('8999999999999.999991')
  expect(after.difference).toBe('+8999999999989.999991')
  expect(after.explanation).toContain('The total is $8,999,999,999,989.999991 over.')
  const next = replaceEdit(edits, { lineId: 'bundle', allocationId: 'component-a', amount: null })
  expect(next).toHaveLength(9)
  expect(read([], next)['2027-04'].total).toBe('7999999999999.999992')
  expect(read([], edits)['2027-04'].total).toBe(after.total)
})

it('refuses malformed observations on either version without silently removing allocations', () => {
  const edit: Edit = { lineId: 'bundle', allocationId: 'offer', amount: '' }
  for (const amount of ['', '00', '1e-2', '1\n2', '0.0000001', '1'.repeat(100_000), 0, false, undefined]) {
    const bad = { ...edit, amount } as Edit
    const result = allocationCheck('3', '2', false, { '2027-01': [bad], '2027-04': [bad] })
    expect(result.report).toBeNull()
    expect(result.errors.edits?.map(e => e.version)).toEqual(['2027-01', '2027-04'])
  }
  expect(() => read([edit, edit], [])).toThrow(/Duplicate/)
  expect(() => read([], [{ ...edit, lineId: 'other' } as unknown as Edit])).toThrow(/Unknown/)
  expect(() => read([], [{ ...edit, allocationId: 'unknown' } as unknown as Edit])).toThrow(/Unknown/)
})

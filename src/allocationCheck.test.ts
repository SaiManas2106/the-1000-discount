import { expect, it } from 'vitest'
import { allocationCheck, checkLines } from './allocationCheck'
import sample from './examples/synthetic-allocation-check.json'

function generate(a: string, b: string, breakTie = false) {
  const { report } = allocationCheck(a, b, breakTie)
  if (!report) throw new Error('Expected valid components')
  return report
}

it('hides two opposite $5 errors behind the correct $10 total', () => {
  const report = generate('3.00', '2.00')
  expect(report).toEqual(sample)
  expect(report.expectedByLine).toEqual({ bundle: '5.00', 'split-a': '5.00', 'split-b': '0.00' })
  expect(report['2027-01']).toMatchObject({
    total: '10.00', difference: '0.00', totalMatches: true, linesMatch: false,
    lines: [
      { id: 'bundle', amount: '0.00', difference: '-5.00' },
      { id: 'split-a', amount: '5.00', difference: '0.00' },
      { id: 'split-b', amount: '5.00', difference: '+5.00' },
    ],
  })
  expect(report['2027-04']).toMatchObject({ total: '10.00', totalMatches: true, linesMatch: true })
})

it.each([
  ['7.5000', '2.50', '10.00', '20.00', '20.000001'],
  ['15.25', '4.75', '20.00', '40.00', '40.000001'],
  ['0.000001', '0.000001', '0.000002', '0.000004', '0.000005'],
  ['0.000001', '0', '0.000001', '0.000002', '0.000003'],
  ['999999999999.999998', '0.000001', '999999999999.999999', '1999999999999.999998', '1999999999999.999999'],
])('freezes the split and adds just one millionth for %s plus %s', (a, b, split, total, changed) => {
  const tied = generate(a, b)
  const broken = generate(a, b, true)
  expect(tied.generator).toEqual({ componentA: a, componentB: b, splitAmount: split, increasedComponent: null })
  expect(tied['2027-01']).toMatchObject({ total, totalMatches: true, linesMatch: false })
  expect(tied['2027-04']).toMatchObject({ total, totalMatches: true, linesMatch: true })
  expect(broken.generator).toEqual({ ...tied.generator, increasedComponent: 'component-b' })
  expect(broken.expectedTotal).toBe(changed)
  expect(broken['2027-01']).toMatchObject({ total, difference: '-0.000001', totalMatches: false, linesMatch: false })
  expect(broken['2027-04']).toMatchObject({ total: changed, difference: '0.00', totalMatches: true, linesMatch: true })
  expect(broken['2027-01'].lines.map(line => line.amount)).toEqual(['0.00', split, split])
})

it('increments A when B has no space left and preserves the 13-digit result', () => {
  const report = generate('0', '999999999999.999999', true)
  expect(report.generator.increasedComponent).toBe('component-a')
  expect(report['2027-04'].lines[0]?.discountAllocations).toEqual([
    { id: 'component-a', amount: '0.000001' }, { id: 'component-b', amount: '999999999999.999999' },
  ])
  expect(report.expectedByLine.bundle).toBe('1000000000000.00')
  expect(report['2027-01'].lines[0]?.difference).toBe('-1000000000000.00')
  expect(report['2027-04'].total).toBe('1999999999999.999999')
})

it('never presents zero, invalid inputs or an out-of-range generated split as a hidden failure', () => {
  for (const mode of [true, false]) {
    for (const bad of [undefined, null, false, 0, '01', '-1', '', '1e2', '1\n', '0.0000001', '9'.repeat(100_000)]) {
      expect(allocationCheck(bad, bad, mode)).toEqual({
        report: null, errors: { a: expect.any(String), b: expect.any(String) },
      })
    }
    expect(allocationCheck('0.00', '0', mode)).toEqual({ report: null, errors: { sum: expect.any(String) } })
    expect(allocationCheck('999999999999.999999', '0.000001', mode))
      .toEqual({ report: null, errors: { sum: expect.any(String) } })
  }
  // @ts-expect-error Direct JavaScript callers cannot request a perturbation with a string.
  expect(() => allocationCheck('3', '2', 'false')).toThrow(TypeError)
})

it('joins by line ID, rejecting missing or ambiguous identities before summing', () => {
  const targets = { bundle: 5_000_000n, 'split-a': 5_000_000n, 'split-b': 0n }
  const lines = sample['2027-01'].lines
  const [bundle, first, last] = lines
  if (!bundle || !first || !last) throw new Error('Missing fixture')
  expect(sample['2027-01']).toMatchObject(checkLines([last, bundle, first], targets))
  for (const invalid of [[bundle, first], [bundle, first, first], [bundle, first, { ...last, id: 'other' }]]) {
    expect(() => checkLines(invalid, targets)).toThrow()
  }
  const doubled = { ...first, discountAllocations: first.discountAllocations.concat(first.discountAllocations) }
  expect(() => checkLines([bundle, doubled, last], targets)).toThrow()
})

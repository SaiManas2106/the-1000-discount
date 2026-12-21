import { visibleSum, type Line } from './allocations'
import { formatDecimal, parseDecimal } from './money'
import {
  allocationIssues, applyEdits, lineIds,
  type AllocationList, type Edits, type EditError, type LineId,
} from './allocationEdits'
import { explainAllocations } from './allocationExplanation'

type Targets = Record<LineId, bigint>
const usd = (units: bigint) => formatDecimal(units, 'USD')

function signed(delta: bigint) {
  if (delta < 0n) return '-' + usd(-delta)
  return (delta > 0n ? '+' : '') + usd(delta)
}

// A missing line is different from a present line with an empty list.
// The same offer on two different lines is meaningful in this old input.
export function checkLines(input: Line[], targets: Targets) {
  if (input.length !== lineIds.length) throw new Error('Expected three cart lines.')
  let total = 0n
  let linesMatch = true
  const lines = lineIds.map(id => {
    const matches = input.filter(line => line.id === id)
    const line = matches[0]
    if (!line || matches.length !== 1) throw new Error('Expected exactly one line for ' + id)
    const allocations = line.discountAllocations
    if (new Set(allocations.map(item => item.id)).size !== allocations.length) {
      throw new Error('Duplicate allocation on ' + id)
    }
    const amount = visibleSum([line])
    total += amount
    if (amount !== targets[id]) linesMatch = false
    return { id, discountAllocations: allocations, amount: usd(amount), difference: signed(amount - targets[id]) }
  })
  const expected = targets.bundle + targets['split-a'] + targets['split-b']
  return {
    lines, total: usd(total), difference: signed(total - expected),
    totalMatches: total === expected, linesMatch,
  }
}

const limit = 999_999_999_999_999_999n
type Errors = { a?: string; b?: string; sum?: string; edits?: EditError[] }

function snapshot(input: ReturnType<typeof applyEdits>, expected: AllocationList, targets: Targets) {
  const comparison = checkLines(lineIds.map(id => ({ id, discountAllocations: input.values[id] })), targets)
  const issues = allocationIssues(expected, input.values)
  return {
    ...comparison, edits: input.edits, allocationsMatch: issues.length === 0, issues,
    explanation: explainAllocations(comparison, issues),
  }
}

export function allocationCheck(
  componentA: unknown, componentB: unknown, breakTie: boolean,
  edits: Edits = { '2027-01': [], '2027-04': [] },
) {
  if (typeof breakTie !== 'boolean') throw new TypeError('Expected a boolean for breakTie.')
  const a = parseDecimal(componentA)
  const b = parseDecimal(componentB)
  const errors: Errors = {}
  if ('error' in a || 'error' in b) {
    if ('error' in a) errors.a = a.error
    if ('error' in b) errors.b = b.error
    return { report: null, errors }
  }

  // Old total = 2S. Corrected total = A + B + S. They coincide exactly when S = A + B.
  const split = a.units + b.units
  if (split === 0n || split > limit) {
    errors.sum = split === 0n
      ? 'Zero cannot hide a line error. Make at least one component positive.'
      : 'The split would exceed $999,999,999,999.999999. Reduce a component.'
    return { report: null, errors }
  }

  // Freeze S before perturbing the bundle. If B is at the limit, A must be zero.
  const increasedComponent = breakTie ? (b.units === limit ? 'component-a' : 'component-b') : null
  const bundleA = a.units + (increasedComponent === 'component-a' ? 1n : 0n)
  const bundleB = b.units + (increasedComponent === 'component-b' ? 1n : 0n)
  const targets = { bundle: bundleA + bundleB, 'split-a': split, 'split-b': 0n }
  const offer = { id: 'offer', amount: usd(split) } as const
  const expectedAllocations: AllocationList = {
    bundle: [
      { id: 'component-a', amount: usd(bundleA) },
      { id: 'component-b', amount: usd(bundleB) },
    ],
    'split-a': [offer], 'split-b': [],
  }

  // Preserve the generated snapshots and targets. Only the observations accept edits.
  const original: Record<'2027-01' | '2027-04', AllocationList> = {
    '2027-01': { bundle: [], 'split-a': [offer], 'split-b': [offer] },
    '2027-04': expectedAllocations,
  }
  const before = applyEdits(original['2027-01'], edits['2027-01'], '2027-01')
  const after = applyEdits(original['2027-04'], edits['2027-04'], '2027-04')
  if (before.errors.length || after.errors.length) {
    errors.edits = [...before.errors, ...after.errors]
    return { report: null, errors, original }
  }

  const report = {
    schemaVersion: 2, synthetic: true, example: 'allocation-cancellation', currency: 'USD',
    description: 'Synthetic allocations visible to a Function. No customer is charged. Differences are visible minus expected.',
    generator: { componentA: a.text, componentB: b.text, splitAmount: usd(split), increasedComponent },
    expectedAllocations,
    expectedByLine: { bundle: usd(targets.bundle), 'split-a': usd(split), 'split-b': usd(0n) },
    expectedTotal: usd(targets.bundle + split),
    '2027-01': snapshot(before, expectedAllocations, targets),
    '2027-04': snapshot(after, expectedAllocations, targets),
  }
  return { report, errors, original }
}

export type AllocationReport = NonNullable<ReturnType<typeof allocationCheck>['report']>

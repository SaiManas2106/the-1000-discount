import { chai, expect, it } from 'vitest'
import report from './synthetic-allocation-check.json'

declare module 'vitest' {
  interface TaskMeta {
    allocationIssue?: '2027-01' | '2027-04'
  }
}

// Keep this test and its JSON together. All amounts are synthetic internal readings.
const limit = 999_999_999_999_999_999n
const lineIds = ['bundle', 'split-a', 'split-b'] as const
const allocationIds = ['component-a', 'component-b', 'offer'] as const
type LineId = typeof lineIds[number]
type Slots = Partial<Record<typeof allocationIds[number], bigint>>
type Cart = Record<LineId, Slots>
type Edit = { lineId: string; allocationId: string; amount: string | null }

function millionths(value: unknown) {
  if (typeof value !== 'string') throw new TypeError('Expected a decimal string')
  const parts = /^(0|[1-9][0-9]{0,11})(?:\.([0-9]{1,6}))?$/.exec(value)
  if (!parts?.[1]) throw new RangeError('Invalid component or allocation')
  return BigInt(parts[1] + (parts[2] ?? '').padEnd(6, '0'))
}

// Only deltas carry a positive sign. Totals can have 13 whole digits.
function usd(units: bigint, signed = false) {
  const sign = units < 0n ? '-' : signed && units > 0n ? '+' : ''
  const digits = (units < 0n ? -units : units).toString().padStart(7, '0')
  return sign + digits.slice(0, -6) + '.' + digits.slice(-6).replace(/0{1,4}$/, '')
}

function byId<T extends { id: string }>(rows: T[], required: readonly string[]) {
  // Check before building a map, since a duplicate would silently replace the first row.
  expect(rows.map(row => row.id).sort()).toEqual([...required].sort())
  return new Map(rows.map(row => [row.id, row]))
}

type Allocation = { id: string; amount: string }

function readLine(entries: Allocation[], required: Slots) {
  // The repeated offer belongs to different old splits. IDs are local to each line.
  const allocations = byId(entries, Object.keys(required))
  let visible = 0n
  for (const [id, units] of Object.entries(required)) {
    const amount = allocations.get(id)!.amount
    expect(amount).toBe(usd(units))
    visible += millionths(amount)
  }
  return visible
}

// A null removes the allocation. An explicit zero keeps its identity.
function applyEdits(original: Cart, edits: Edit[]) {
  if (!Array.isArray(edits)) throw new TypeError('Expected an edit list')
  const cart = structuredClone(original)
  const seen = new Set<string>()
  for (const edit of edits) {
    const line = lineIds.find(id => id === edit.lineId)
    const allocation = allocationIds.find(id => id === edit.allocationId)
    if (!line || !allocation) throw new RangeError('Unknown line or allocation')
    const slot = line + '/' + allocation
    if (seen.has(slot)) throw new RangeError('Duplicate edit on ' + slot)
    seen.add(slot)
    if (edit.amount === null) delete cart[line][allocation]
    else cart[line][allocation] = millionths(edit.amount)
  }
  return cart
}

function findIssues(expected: Cart, actual: Cart) {
  const issues = []
  for (const lineId of lineIds) {
    for (const allocationId of allocationIds) {
      const want = expected[lineId][allocationId]
      const got = actual[lineId][allocationId]
      if (want === got) continue
      issues.push({
        lineId, allocationId,
        kind: got === undefined ? 'missing' : want === undefined ? 'unexpected' : 'amount',
        expected: want === undefined ? null : usd(want),
        actual: got === undefined ? null : usd(got),
      })
    }
  }
  return issues
}

it('checks every allocation even when totals and line amounts match', ({ task }) => {
  expect(report).toMatchObject({
    schemaVersion: 2, synthetic: true, example: 'allocation-cancellation', currency: 'USD',
  })

  // Derive the target from the two original inputs before inspecting either API result.
  const { componentA, componentB, splitAmount, increasedComponent } = report.generator
  let a = millionths(componentA)
  let b = millionths(componentB)
  const split = a + b
  expect(split).toBeGreaterThan(0n)
  expect(split).toBeLessThanOrEqual(limit)
  expect(splitAmount).toBe(usd(split))
  if (increasedComponent !== null) {
    expect(increasedComponent).toBe(b === limit ? 'component-a' : 'component-b')
    if (b === limit) a += 1n
    else b += 1n
  }
  const target = { bundle: a + b, 'split-a': split, 'split-b': 0n }
  const expectedTotal = target.bundle + split
  expect(report.expectedByLine).toEqual({ bundle: usd(a + b), 'split-a': usd(split), 'split-b': '0.00' })
  expect(report.expectedTotal).toBe(usd(expectedTotal))

  const expected: Cart = {
    bundle: { 'component-a': a, 'component-b': b },
    'split-a': { offer: split },
    'split-b': {},
  }
  expect(Object.keys(report.expectedAllocations).sort()).toEqual([...lineIds].sort())
  for (const id of lineIds) expect(readLine(report.expectedAllocations[id], expected[id])).toBe(target[id])

  // The old input hides the bundle and exposes the same offer on both splits.
  const legacy: Cart = { bundle: {}, 'split-a': { offer: split }, 'split-b': { offer: split } }
  for (const api of ['2027-01', '2027-04'] as const) {
    const snapshot = report[api]
    const lines = byId(snapshot.lines, lineIds)
    const required = applyEdits(api === '2027-01' ? legacy : expected, snapshot.edits)
    const issues = findIssues(expected, required)
    expect(Array.isArray(snapshot.issues)).toBe(true)
    // Identify this disagreement for callers without relying on assertion wording.
    try {
      expect(snapshot.issues).toHaveLength(issues.length)
      for (const issue of issues) expect(snapshot.issues).toContainEqual(issue)
    } catch (error) {
      if (error instanceof chai.AssertionError) task.meta.allocationIssue = api
      throw error
    }
    expect(snapshot.allocationsMatch).toBe(issues.length === 0)
    expect(snapshot.explanation).toEqual(expect.stringMatching(/\S/))

    let total = 0n
    let linesMatch = true
    for (const id of lineIds) {
      const line = lines.get(id)!
      const amount = readLine(line.discountAllocations, required[id])
      const delta = amount - target[id]
      expect(line.amount).toBe(usd(amount))
      expect(line.difference).toBe(usd(delta, true))
      total += amount
      if (delta !== 0n) linesMatch = false
    }
    expect(snapshot.total).toBe(usd(total))
    expect(snapshot.difference).toBe(usd(total - expectedTotal, true))
    expect(snapshot.totalMatches).toBe(total === expectedTotal)
    expect(snapshot.linesMatch).toBe(linesMatch)
  }
})

it('accepts reordering but rejects missing, duplicate and unexpected lines', () => {
  const ids = ['bundle', 'split-a', 'split-b']
  const lines = (names: string[]) => byId(names.map(id => ({ id })), ids)
  expect(lines([...ids].reverse()).size).toBe(3)
  for (const bad of [ids.slice(1), [...ids, 'extra'], ['bundle', 'split-a', 'split-a'], ['bundle', 'split-a', 'other']]) {
    expect(() => lines(bad)).toThrow(chai.AssertionError)
  }
})

it('keeps equal components distinct and detects a swap even if the sum stays the same', () => {
  const left = { id: 'component-a', amount: '2.00' }
  const right = { id: 'component-b', amount: '2.00' }
  const equal = { 'component-a': 2_000_000n, 'component-b': 2_000_000n }
  expect(readLine([right, left], equal)).toBe(4_000_000n)
  expect(() => readLine([left, left], equal)).toThrow(chai.AssertionError)
  const distinct = { ...equal, 'component-a': 3_000_000n }
  expect(() => readLine([left, { ...right, amount: '3.00' }], distinct)).toThrow(chai.AssertionError)
})

it('distinguishes removing an allocation from adding a zero in a different slot', () => {
  const cart: Cart = { bundle: { 'component-a': 0n }, 'split-a': {}, 'split-b': {} }
  const remove = { lineId: 'bundle', allocationId: 'component-a', amount: null }
  const insert = { lineId: 'bundle', allocationId: 'component-b', amount: '0.000000' }
  expect(findIssues(cart, applyEdits(cart, [insert, remove]))).toEqual([
    { lineId: 'bundle', allocationId: 'component-a', kind: 'missing', expected: '0.00', actual: null },
    { lineId: 'bundle', allocationId: 'component-b', kind: 'unexpected', expected: null, actual: '0.00' },
  ])
  expect(() => applyEdits(cart, [remove, { ...remove, amount: '1' }])).toThrow(RangeError)
  expect(() => applyEdits(cart, [{ ...insert, lineId: 'other' }])).toThrow(RangeError)
  expect(() => applyEdits(cart, [{ ...insert, allocationId: 'other' }])).toThrow(RangeError)
})

it('rejects malformed, negative and non-string money', () => {
  for (const value of ['', '00', '-1', '+1', '1e2', '1\n', '0.0000001', '1000000000000']) {
    expect(() => millionths(value)).toThrow(RangeError)
  }
  for (const value of [0, false, null, undefined, {}, ['1']]) expect(() => millionths(value)).toThrow(TypeError)
})

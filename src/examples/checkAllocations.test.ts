import { chai, expect, it } from 'vitest'
import report from './synthetic-allocation-check.json'

// Keep this test and its JSON together. All amounts are synthetic internal readings.
const limit = 999_999_999_999_999_999n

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

function readLine(entries: Allocation[], required: Record<string, bigint>) {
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

it('checks each line against the cart even when a total-only test would pass', () => {
  expect(report).toMatchObject({
    schemaVersion: 1, synthetic: true, example: 'allocation-cancellation', currency: 'USD',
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

  const ids = ['bundle', 'split-a', 'split-b'] as const
  for (const api of ['2027-01', '2027-04'] as const) {
    const snapshot = report[api]
    const lines = byId(snapshot.lines, ids)
    const old = api === '2027-01'
    const required: Record<typeof ids[number], Record<string, bigint>> = {
      bundle: old ? {} : { 'component-a': a, 'component-b': b },
      'split-a': { offer: split },
      'split-b': old ? { offer: split } : {},
    }

    let total = 0n
    let linesMatch = true
    for (const id of ids) {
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

it('rejects malformed, negative and non-string money', () => {
  for (const value of ['', '00', '-1', '+1', '1e2', '1\n', '0.0000001', '1000000000000']) {
    expect(() => millionths(value)).toThrow(RangeError)
  }
  for (const value of [0, false, null, undefined, {}, ['1']]) expect(() => millionths(value)).toThrow(TypeError)
})

import { expect, it } from 'vitest'
import report from './synthetic-migration-USD.json'

// This example needs only Vitest and the downloaded file. A calculated
// amount can have two more whole digits than the input after scaling.
function millionths(decimal: string) {
  const parts = /^(0|[1-9][0-9]{0,13})(?:\.([0-9]{1,6}))?$/.exec(decimal)
  if (!parts) throw new Error(`Invalid report amount ${decimal}`)
  return BigInt(parts[1] + (parts[2] ?? '').padEnd(6, '0'))
}

// Replace these two sample readers with adapters to your own discount logic.
const legacyReader = (raw: string) => millionths(raw) * 100n
const correctedReader = (raw: string) => millionths(raw)

it('requires each named API and workaround combination exactly once', () => {
  // A replay of only the supplied rows would silently skip a missing case.
  const required = [
    ['Before upgrade', '2027-01', true],
    ['Upgrade API only', '2027-04', true],
    ['Remove ×100 only', '2027-01', false],
    ['Complete migration', '2027-04', false],
  ] as const
  const actual = report.scenarios.map(row => [row.scenario, row.apiVersion, row.workaroundX100])
  expect(actual).toHaveLength(required.length)
  for (const scenario of required) expect(actual).toContainEqual(scenario)
})

it.each(report.scenarios)(`$scenario ($apiVersion) reads $interpretedAmount ${report.currency}`, row => {
  const read = row.workaroundX100 ? legacyReader : correctedReader
  const actual = read(row.rawAmount)
  const expected = millionths(report.expectedAmount)
  const gap = actual >= expected ? actual - expected : expected - actual

  // An intentional mismatch, such as the stale multiplier, must reproduce the exact error.
  expect(actual).toBe(millionths(row.interpretedAmount))
  expect(actual === expected).toBe(row.match)
  expect(gap).toBe(millionths(row.absoluteDifference))
})

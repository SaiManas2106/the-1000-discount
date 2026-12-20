import { chai, expect, it } from 'vitest'
import report from './synthetic-migration-USD.json'

// RegExp.exec would silently turn a JSON number or a single-item array into text.
// Only computed amounts can have two extra whole digits after scaling.
function millionths(decimal: unknown, kind: 'input' | 'result' = 'input') {
  if (typeof decimal !== 'string') throw new Error('Expected a decimal string')
  const parts = /^(0|[1-9][0-9]{0,13})(?:\.([0-9]{1,6}))?$/.exec(decimal)
  if (!parts?.[1] || (kind === 'input' && parts[1].length > 12)) throw new Error('Invalid report amount')
  return BigInt(parts[1] + (parts[2] ?? '').padEnd(6, '0'))
}

// Changing the workaround must leave the captured input, including trailing zeros, intact.
function checkRawInputs(rows: { apiVersion: string; rawAmount: string }[]) {
  const inputs = new Map<string, string>()
  for (const { apiVersion, rawAmount } of rows) {
    millionths(rawAmount)
    if (inputs.has(apiVersion) && inputs.get(apiVersion) !== rawAmount) {
      throw new Error(`Inconsistent raw amount for ${apiVersion}`)
    }
    inputs.set(apiVersion, rawAmount)
  }
}

// Replace these two sample readers with adapters to your own discount logic.
const legacyReader = (raw: string) => millionths(raw) * 100n
const correctedReader = (raw: string) => millionths(raw)

it('replays a synthetic v2 report with one captured input per API', () => {
  expect(report.schemaVersion).toBe(2)
  expect(report.synthetic).toBe(true)
  expect(['USD', 'JPY']).toContain(report.currency)
  checkRawInputs(report.scenarios)
})

type Scenario = { scenario: string; apiVersion: string; workaroundX100: boolean }

function checkScenarios(rows: Scenario[]) {
  // A replay of only the supplied rows would silently skip a missing case.
  const required = [
    ['Before upgrade', '2027-01', true],
    ['Upgrade API only', '2027-04', true],
    ['Remove ×100 only', '2027-01', false],
    ['Complete migration', '2027-04', false],
  ] as const
  const actual = rows.map(row => [row.scenario, row.apiVersion, row.workaroundX100])
  expect(actual).toHaveLength(required.length)
  for (const scenario of required) expect(actual).toContainEqual(scenario)
}

it('requires each named API and workaround combination exactly once', () => {
  checkScenarios(report.scenarios)
})

it.each(report.scenarios)(`$scenario ($apiVersion) reads $interpretedAmount ${report.currency}`, row => {
  const read = row.workaroundX100 ? legacyReader : correctedReader
  const actual = read(row.rawAmount)
  const expected = millionths(report.expectedAmount)
  const gap = actual >= expected ? actual - expected : expected - actual

  // An intentional mismatch, such as the stale multiplier, must reproduce the exact error.
  expect(actual).toBe(millionths(row.interpretedAmount, 'result'))
  expect(actual === expected).toBe(row.match)
  expect(gap).toBe(millionths(row.absoluteDifference, 'result'))
})

// Exercise the guard independently of whichever USD or JPY report is imported.
const before = { scenario: 'Before upgrade', apiVersion: '2027-01', workaroundX100: true }
const upgrade = { scenario: 'Upgrade API only', apiVersion: '2027-04', workaroundX100: true }
const remove = { scenario: 'Remove ×100 only', apiVersion: '2027-01', workaroundX100: false }
const complete = { scenario: 'Complete migration', apiVersion: '2027-04', workaroundX100: false }

it('accepts a complete report in a different order', () => {
  checkScenarios([complete, remove, before, upgrade])
})

it.each([
  ['a missing row', [before, upgrade, remove]],
  ['an extra row', [before, upgrade, remove, complete, before]],
  ['a duplicate replacing the final row', [before, upgrade, remove, before]],
  ['a wrong name', [before, upgrade, remove, { ...complete, scenario: remove.scenario }]],
  ['a wrong API', [before, upgrade, remove, { ...complete, apiVersion: '2027-01' }]],
  ['a wrong switch', [before, upgrade, remove, { ...complete, workaroundX100: true }]],
] satisfies [string, Scenario[]][])('rejects %s in the scenario list', (_, rows) => {
  expect(() => checkScenarios(rows)).toThrow(chai.AssertionError)
})

it('rejects non-string money before any conversion', () => {
  for (const value of [0, 0.1, ['0.1'], null, undefined, true, {}]) {
    expect(() => millionths(value)).toThrow('Expected a decimal string')
    expect(() => millionths(value, 'result')).toThrow('Expected a decimal string')
  }
})

it('limits inputs to 12 whole digits while allowing exact 14-digit products', () => {
  expect(millionths('999999999999.999999') * 100n).toBe(millionths('99999999999999.9999', 'result'))
  expect(() => millionths('1000000000000')).toThrow('Invalid report amount')
  for (const value of ['100000000000000', '0.0000001', '00', '1e2', '1\n', '']) {
    expect(() => millionths(value, 'result')).toThrow('Invalid report amount')
  }
})

it.each(['2027-01', '2027-04'])('rejects conflicting captures for %s in either order', apiVersion => {
  const rows = ['0.1', '0.2'].map(rawAmount => ({ apiVersion, rawAmount }))
  expect(() => checkRawInputs(rows)).toThrow(`Inconsistent raw amount for ${apiVersion}`)
  expect(() => checkRawInputs(rows.reverse())).toThrow(`Inconsistent raw amount for ${apiVersion}`)
})

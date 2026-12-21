import { expect, it } from 'vitest'
import { checkCart } from '../verification/shopify/adapter'
import evidence from '../verification/shopify/expected.json'
import { createModuleCache } from '../verification/shopify/moduleCache'
import changedTarget from '../verification/shopify/reports/changed-target.json'
import jpy from '../verification/shopify/reports/jpy.json'
import fractional from '../verification/shopify/reports/one-millionth.json'
import usd from './examples/synthetic-migration-USD.json'
import { compareMigration } from './migration'
import { migrationReport } from './report'

// The captured WebAssembly outputs are read offline. Regeneration is a separate lab experiment.
const sample = { source: 'sample' } as const
const manual = { source: 'manual' } as const
const cases = [
  ['usd', usd, 'USD', '0.1', '10.0', '10.00', sample, sample],
  ['jpy', jpy, 'JPY', '10.0', '1000', '1000', sample, sample],
  ['one-millionth', fractional, 'USD', '0.1', '10.000001', '10.00', manual, sample],
  ['changed-target', changedTarget, 'USD', '0.1', '10.000001', '10.000001', manual, manual],
] as const

it('reuses a module only for identical currency, target text and workaround', async () => {
  // Substitute a recorder for esbuild and Javy. Exercise the same cache as the optional runner.
  const builds = new Map<string, Record<string, string>>()
  const modules = createModuleCache(async (name, define) => {
    builds.set(name, define)
    return name
  })
  const original = await modules.get('USD', '10.00', false)
  const changed = await modules.get('USD', '10.000001', false)
  await modules.get('USD', '10', false)
  await modules.get('JPY', '10.00', false)
  await modules.get('USD', '10.00', true)
  expect(await modules.get('USD', '10.00', false)).toBe(original)
  expect(builds.size).toBe(5)
  expect(builds.get(original)?.CART_TARGET).toBe('"10.00"')
  expect(builds.get(changed)?.CART_TARGET).toBe('"10.000001"')
})

it.each(cases)('checks the %s report and adapter against all four recorded runner outputs',
  (name, report, currency, before, after, expected, rawOrigin, targetOrigin) => {
    const comparison = compareMigration(currency, { '2027-01': before, '2027-04': after, expected })
    if (!comparison.ok) throw new Error('Expected valid synthetic inputs')
    const current = migrationReport(comparison, { '2027-01': sample, '2027-04': rawOrigin, expected: targetOrigin })
    expect(current).toEqual(report)

    for (const row of current.scenarios) {
      const label = [name, row.apiVersion, row.workaroundX100 ? 'on' : 'off'].join('-')
      const value = { __typename: 'MoneyV2', currencyCode: currency, amount: row.rawAmount }
      const input = { cart: { discountApplications: [{ value }] } }
      const { reading, output } = checkCart(input, currency, expected, row.workaroundX100)
      expect(reading).toEqual({ amount: row.interpretedAmount, gap: row.absoluteDifference, match: row.match })
      expect(evidence.filter(item => item.label === label))
        .toEqual([{ label, currency, raw: row.rawAmount, ...reading, output }])
    }
  })

it.each([
  ['empty-list', []],
  ['percentage', [{ value: { __typename: 'PricingPercentageValue' } }]],
  ['wrong-currency', [{ value: { __typename: 'MoneyV2', currencyCode: 'JPY', amount: '10.0' } }]],
] satisfies [string, { value: unknown }[]][])('reproduces the recorded %s rejection without a reading',
  (label, discountApplications) => {
    const { reading, output } = checkCart({ cart: { discountApplications } }, 'USD', '10.00', false)
    expect(reading).toBeNull()
    expect(output.operations).toHaveLength(1)
    expect(evidence.filter(item => item.label === label)).toEqual([{ label, output }])
  })

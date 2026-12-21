import { describe, expect, it } from 'vitest'
import { compareMigration, type Amounts } from './migration'
import { migrationReport } from './report'

const original = { source: 'sample' } as const
const manual = { source: 'manual' } as const
const supplied = { '2027-01': manual, '2027-04': manual, expected: manual }
const sample: Amounts = { '2027-01': '0.1', '2027-04': '10.0', expected: '10.00' }

describe('synthetic migration comparison', () => {
  it('pins the two independent changes, both failure directions and their exact gaps', () => {
    const result = compareMigration('USD', sample)
    if (!result.ok) throw new Error('Expected all four readings')
    const origins = { '2027-01': original, '2027-04': original, expected: original }
    expect(migrationReport(result, origins)).toEqual({
      schemaVersion: 2, synthetic: true, description: expect.stringContaining('No customer is charged'),
      currency: 'USD', expectedAmount: '10.00', inputOrigins: origins,
      pattern: 'migrate-together',
      explanation: 'Both changes must happen together to keep this amount correct. Remove ×100 when moving to 2027-04.',
      scenarios: [
        { scenario: 'Before upgrade', apiVersion: '2027-01', workaroundX100: true,
          rawAmount: '0.1', interpretedAmount: '10.00', absoluteDifference: '0.00', match: true },
        { scenario: 'Upgrade API only', apiVersion: '2027-04', workaroundX100: true,
          rawAmount: '10.0', interpretedAmount: '1000.00', absoluteDifference: '990.00', match: false },
        { scenario: 'Remove ×100 only', apiVersion: '2027-01', workaroundX100: false,
          rawAmount: '0.1', interpretedAmount: '0.10', absoluteDifference: '9.90', match: false },
        { scenario: 'Complete migration', apiVersion: '2027-04', workaroundX100: false,
          rawAmount: '10.0', interpretedAmount: '10.00', absoluteDifference: '0.00', match: true },
      ],
    })
  })

  it('uses the supplied JPY inputs even when the upgraded reading is one millionth low', () => {
    const result = compareMigration('JPY', { '2027-01': '0.1200', '2027-04': '11.999999', expected: '12.00' })
    if (!result.ok) throw new Error('Expected valid JPY inputs')
    const report = migrationReport(result, supplied)
    expect(report.expectedAmount).toBe('12.00')
    expect(report.scenarios.map(row => [row.rawAmount, row.interpretedAmount, row.absoluteDifference, row.match]))
      .toEqual([
        ['0.1200', '12', '0', true],
        ['11.999999', '1199.9999', '1187.9999', false],
        ['0.1200', '0.12', '11.88', false],
        ['11.999999', '11.999999', '0.000001', false],
      ])
  })

  it.each(['USD', 'JPY'] as const)('shows the gap between adjacent ×100 readings in %s', currency => {
    const amounts = { '2027-01': '0.120000', '2027-04': '12.000001', expected: '12.000001' }
    // The closest allowed raw values straddle the target. Scaling never rounds either one.
    for (const [raw, interpreted, difference] of [
      ['0.120000', 12_000_000n, 1n],
      ['0.120001', 12_000_100n, 99n],
    ] as const) {
      const result = compareMigration(currency, { ...amounts, '2027-01': raw })
      if (!result.ok) throw new Error('Expected valid captures')
      expect(result.pattern).toBe('complete-only')
      expect(result.rows[0]?.reading).toMatchObject({ raw, interpreted, difference, match: false })
      expect(result.rows[3]?.reading).toMatchObject({ interpreted: 12_000_001n, difference: 0n, match: true })
    }
    expect(compareMigration(currency, { ...amounts, '2027-01': '0.12000001' }))
      .toEqual({ ok: false, errors: { '2027-01': expect.any(String) } })
  })

  it('keeps every digit at the upper bound without clipping the product', () => {
    const result = compareMigration('USD', {
      '2027-01': '0', '2027-04': '999999999999.999999', expected: '999999999999.999998',
    })
    if (!result.ok) throw new Error('Expected valid boundary inputs')
    const rows = migrationReport(result, supplied).scenarios
    expect(rows[1]).toMatchObject({ interpretedAmount: '99999999999999.9999', absoluteDifference: '98999999999999.999902' })
    expect(rows[3]).toMatchObject({ absoluteDifference: '0.000001', match: false })
  })

  it.each(['2027-01', '2027-04', 'expected'] as const)('rejects invalid %s without partial results', key => {
    for (const invalid of ['', '00', '10%', '1e2', '1\n2', '0.0000001', '1000000000000', '9'.repeat(100_000)]) {
      const result = compareMigration('USD', { ...sample, [key]: invalid })
      expect(result).toEqual({ ok: false, errors: { [key]: expect.any(String) } })
    }
  })

  it('reports all invalid fields at once', () => {
    expect(compareMigration('JPY', { '2027-01': '', '2027-04': '-1', expected: '1,000' })).toEqual({
      ok: false, errors: { '2027-01': expect.any(String), '2027-04': expect.any(String), expected: expect.any(String) },
    })
  })
})

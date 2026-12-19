import { describe, expect, it } from 'vitest'
import { compareMigration } from './migration'
import { explainMigration } from './migrationAdvice'
import { migrationReport } from './report'

// In order: before upgrade, API change only, workaround removal only, both changes.
// For positive 10, each API can match with ×100 on, off or neither (3 × 3).
// Zero adds three patterns. No match is reachable for both kinds of expectation.
const cases = [
  ['migrate-together', '0.1', '10', '10', [true, false, false, true], /Remove ×100 when moving to 2027-04/],
  ['partial-changes-only', '10', '0.1', '10', [false, true, true, false], /Check whether the raw inputs are reversed/],
  ['both-on', '0.1', '0.1', '10', [true, true, false, false], /Both APIs match only with ×100 on/],
  ['both-off', '10', '10', '10', [false, false, true, true], /Both APIs match only with ×100 off/],
  ['before-only', '0.1', '3.14', '10', [true, false, false, false], /Only the “Before upgrade” scenario matches/],
  ['upgrade-only', '3.14', '0.1', '10', [false, true, false, false], /Only 2027-04 with ×100 on matches/],
  ['remove-only', '10', '3.14', '10', [false, false, true, false], /Only 2027-01 with ×100 off matches/],
  ['complete-only', '3.14', '10', '10', [false, false, false, true], /Only the complete migration matches/],
  ['no-match', '3.14', '3.14', '10', [false, false, false, false], /No scenario matches/],
  ['all-zero', '0', '0.00', '0', [true, true, true, true], /Zero gives the same reading with ×100 on or off/],
  ['old-zero-only', '0', '1', '0', [true, false, true, false], /Only 2027-01 reads the expected zero/],
  ['new-zero-only', '1', '0', '0', [false, true, false, true], /Only 2027-04 reads the expected zero/],
] as const

describe.each(['USD', 'JPY'] as const)('%s migration explanations', currency => {
  it.each(cases)('explains %s regardless of row order', (pattern, old, updated, expected, matches, wording) => {
    const result = compareMigration(currency, { '2027-01': old, '2027-04': updated, expected })
    if (!result.ok) throw new Error('Expected four valid readings')
    expect(result.rows.map(row => row.reading.match)).toEqual(matches)
    expect(result.pattern).toBe(pattern)
    expect(result.explanation).toMatch(wording)
    const manual = { source: 'manual' } as const
    const report = migrationReport(result, { '2027-01': manual, '2027-04': manual, expected: manual })
    expect(report.pattern).toBe(pattern)
    expect(report.explanation).toBe(result.explanation)
    expect(report.scenarios.map(row => row.match)).toEqual(matches)
    // Rotate all the rows so no scenario is still at its original index.
    const rotated = result.rows.slice(1).concat(result.rows.slice(0, 1))
    expect(explainMigration(rotated)).toEqual({ pattern, explanation: result.explanation })
  })

  it('distinguishes no matches from all matches when zero is expected', () => {
    const result = compareMigration(currency, { '2027-01': '0.000001', '2027-04': '1', expected: '0' })
    expect(result).toMatchObject({ ok: true, pattern: 'no-match', explanation: expect.stringMatching(/No scenario matches/) })
  })
})

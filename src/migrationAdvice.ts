import type { Version } from './money'

const explanations = {
  'migrate-together': 'Both changes must happen together to keep this amount correct. Remove ×100 when moving to 2027-04.',
  'partial-changes-only': 'Only the two partial changes match. Check whether the raw inputs are reversed.',
  'both-on': 'Both APIs match only with ×100 on. Check why the 2027-04 input still needs scaling in this case.',
  'both-off': 'Both APIs match only with ×100 off. Check whether the 2027-01 input was already corrected.',
  'before-only': 'Only the “Before upgrade” scenario matches. Check the 2027-04 input against the expected amount.',
  'upgrade-only': 'Only 2027-04 with ×100 on matches. Verify the input versions and the expected amount.',
  'remove-only': 'Only 2027-01 with ×100 off matches. Check the original input and verify the 2027-04 value.',
  'complete-only': 'Only the complete migration matches. Check why neither setting worked on 2027-01.',
  'no-match': 'No scenario matches. Check both raw inputs and the expected amount.',
  'all-zero': 'All four scenarios match. Zero gives the same reading with ×100 on or off. Try a nonzero example.',
  'old-zero-only': 'Only 2027-01 reads the expected zero, with either setting. Check the nonzero 2027-04 input.',
  'new-zero-only': 'Only 2027-04 reads the expected zero, with either setting. Check the nonzero 2027-01 input.',
} as const

type Outcome = { apiVersion: Version; reading: { workaround: boolean; match: boolean } }

// A positive expectation can match at most one setting per API. With zero,
// each version matches both settings or neither. Classify by meaning, not row order.
function patternFor(rows: readonly Outcome[]): keyof typeof explanations {
  const matches = rows.filter(row => row.reading.match)
  if (matches.length === 0) return 'no-match'
  if (matches.length === 4) return 'all-zero'

  const matched = (version: Version, workaround: boolean) =>
    matches.some(row => row.apiVersion === version && row.reading.workaround === workaround)
  const before = matched('2027-01', true)
  const upgradeOnly = matched('2027-04', true)
  const removeOnly = matched('2027-01', false)
  const complete = matched('2027-04', false)

  if (matches.length === 2) {
    if (before && complete) return 'migrate-together'
    if (upgradeOnly && removeOnly) return 'partial-changes-only'
    if (before && upgradeOnly) return 'both-on'
    if (removeOnly && complete) return 'both-off'
    if (before && removeOnly) return 'old-zero-only'
    if (upgradeOnly && complete) return 'new-zero-only'
  }
  if (matches.length === 1) {
    if (before) return 'before-only'
    if (upgradeOnly) return 'upgrade-only'
    if (removeOnly) return 'remove-only'
    if (complete) return 'complete-only'
  }
  throw new Error('Inconsistent migration outcomes.')
}

export function explainMigration(rows: readonly Outcome[]) {
  const pattern = patternFor(rows)
  return { pattern, explanation: explanations[pattern] }
}
